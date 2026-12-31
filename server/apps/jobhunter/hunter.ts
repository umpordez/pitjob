import type { Knex } from 'knex';
import { boardOfLink } from '#shared/boards.js';
import type { Hunt, HuntInput } from '#shared/hunts.js';
import type { Profile } from '#shared/profile.js';
import { aiFor, type Ai } from '#core/ai/index.js';
import { Companies } from '#core/company/companies.js';
import { HttpError } from '#core/errors.js';
import { HuntModel } from '#core/models/hunts.js';
import { JobModel, type PaidJob } from '#core/models/jobs.js';
import { isFilled, ProfileModel } from '#core/models/profile.js';
import { SettingsModel } from '#core/models/settings.js';
import {
    fixedAngles, planPrompt, searchPrompt
} from '#core/prompts/index.js';
import { SCORE_BATCH, scoreJobs } from '#core/jobs/scoring.js';
import { isPublic } from '#core/web/page.js';
import {
    boardSources, fits, ownBoard, SOURCES, type FoundJob, type Source
} from '#core/job-sources/index.js';
import { Work } from '#core/jobs/work.js';
import { chunks, errorText, inParallel, toDay } from '#core/util.js';
import { logStep } from '#core/log.js';
import { askingAs } from '#core/web/request.js';
import { findOriginals } from './originals.js';
import { boardOf, cleanUrl, verify } from './verify.js';

const SITES_AT_ONCE = 4;
const MAX_ANGLES = 6;
const MAX_NEW_BOARDS = 20;
const AI_AT_ONCE = 3;
const SCORE_LIMIT = 400;
const MIN_MATCH = 60;
const SKILLS_TO_MATCH = 3;
const MAX_BOARD_LOOKUPS = 12;
const LOOKUPS_AT_ONCE = 2;
const KNOWN_LIMIT = 300;
const MAX_RESEARCHES = 12;
const MAX_LINK_CHECKS = 150;
const CHECK_EVERY = 10 * 60 * 1000;
const MORNING_HOUR = 6;

export function morningOf(now: Date): Date | null {
    const start = new Date(now);
    start.setHours(MORNING_HOUR, 0, 0, 0);
    return now >= start ? start : null;
}

export class Hunter {
    private readonly hunts: HuntModel;
    private readonly jobs: JobModel;
    private readonly profiles: ProfileModel;
    private readonly settings: SettingsModel;
    private readonly companies: Companies;
    private readonly work: Work;
    private current: {
        id: string; abort: AbortController; done: Promise<void>;
    } | null = null;
    private readonly closing = new AbortController();
    private timer: NodeJS.Timeout | undefined;

    constructor(db: Knex) {
        this.hunts = new HuntModel(db);
        this.jobs = new JobModel(db);
        this.profiles = new ProfileModel(db);
        this.settings = new SettingsModel(db);
        this.companies = new Companies(db);
        this.work = new Work(db);
    }

    get running(): boolean {
        return !!this.current;
    }

    async start(
        input: HuntInput
    ): Promise<{ hunt: Hunt; done: Promise<void> }> {
        if (this.current) {
            throw new HttpError('busy', 409, 'A search is already running');
        }
        const abort = new AbortController();
        const current = { id: '', abort, done: Promise.resolve() };
        this.current = current;
        let profile: Profile;
        let hunt: Hunt;
        try {
            profile = await this.profiles.get();
            if (!isFilled(profile)) {
                throw new HttpError('noProfile', 409, 'The profile is empty');
            }
            hunt = await this.hunts.create(input.web);
        } catch (err) {
            this.current = null;
            throw err;
        }
        current.id = hunt.id;

        const say = async (text: string, isError = false) => {
            logStep('jobhunter', isError ? `failed: ${text}` : text);
            await this.hunts.say(hunt.id, isError ? 'error' : 'info', text);
        };
        logStep('jobhunter', 'The search started');
        const done = this.run(hunt.id, input, profile, say, abort.signal)
            .then(
                () => this.hunts.finish(
                    hunt.id, abort.signal.aborted ? 'stopped' : 'done'
                ),
                async err => {
                    if (abort.signal.aborted) {
                        return this.hunts.finish(hunt.id, 'stopped');
                    }
                    console.error('[hunt] failed', err);
                    await say(errorText(err), true);
                    return this.hunts.finish(
                        hunt.id, 'failed', errorText(err)
                    );
                }
            )
            .catch(err => console.error('[hunt] could not be closed', err))
            .finally(() => {
                logStep('jobhunter', 'The search ended');
                this.current = null;
            });
        current.done = done;
        return { hunt, done };
    }

    stop(id: string): void {
        if (this.current?.id === id) {
            this.current.abort.abort();
        }
    }

    async close(): Promise<void> {
        clearInterval(this.timer);
        this.closing.abort();
        this.current?.abort.abort();
        await this.current?.done;
    }

    watch(): void {
        const check = async () => {
            const { auto_hours, morning_search } = await this.settings.get();
            const [last] = await this.hunts.list(1);
            const since = last
                ? Date.now() - new Date(last.utc_created_on).getTime()
                : Infinity;
            const morning = morning_search && morningOf(new Date());
            if (
                morning && !this.current
                && !await this.hunts.wentToWeb(morning)
            ) {
                await this.start({ sources: true, web: true, score: true });
            } else if (
                auto_hours > 0
                && !this.current
                && since > auto_hours * 60 * 60 * 1000
            ) {
                await this.start({ sources: true, web: false, score: true });
            }
            if (!this.current) {
                await this.checkLinks(
                    async text => logStep('jobhunter', text),
                    this.closing.signal
                );
            }
        };
        let isChecking = false;
        const run = async () => {
            if (isChecking) {
                return;
            }
            isChecking = true;
            try {
                await check();
            } catch (err) {
                if (!this.closing.signal.aborted) {
                    console.error('[hunt] automatic check failed', err);
                }
            } finally {
                isChecking = false;
            }
        };
        this.timer = setInterval(() => void run(), CHECK_EVERY);
        void run();
    }

    private async run(
        id: string,
        input: HuntInput,
        profile: Profile,
        say: (text: string, isError?: boolean) => Promise<void>,
        signal: AbortSignal
    ): Promise<void> {
        const settings = await this.settings.get();

        if (input.sources) {
            const picked = SOURCES.filter(({ id: site }) =>
                !settings.sources.length || settings.sources.includes(site));
            await this.readSites(id, profile, [
                ...picked, ...boardSources(settings.boards)
            ], say, signal);
            const boards = await this.discover(say, signal);
            if (boards.length) {
                await this.readSites(
                    id, profile, boardSources(boards.join('\n')), say, signal
                );
            }
        }
        if (input.web) {
            const ai = aiFor(settings);
            if (ai.canSearch) {
                const boards = await this.searchWeb(
                    id, ai, profile, say, signal
                );
                if (boards.length) {
                    await this.readSites(
                        id, profile, boardSources(boards.join('\n')), say,
                        signal
                    );
                }
            } else {
                await say(
                    `${ai.name} has no search key in Settings: `
                    + 'web search skipped', true
                );
            }
        }
        const old = await this.jobs.archiveOld();
        if (old) {
            await say(`Archived ${old} jobs posted over a year ago`);
        }
        const versions = await this.work.dropVersions();
        if (versions.length) {
            await say(
                `Archived ${versions.length} versions of jobs you applied to`
            );
        }
        await this.jobs.fillFacts(profile.known);
        if (input.score) {
            await this.score(
                id, aiFor(settings, 'score'), profile, say, signal
            );
        }
        await this.companies.find(signal);
        await this.checkLinks(say, signal);
        if (input.web && aiFor(settings).canSearch) {
            await this.lookUp(say, signal);
        }
    }

    private async checkLinks(
        say: (text: string, isError?: boolean) => Promise<void>,
        signal: AbortSignal
    ): Promise<void> {
        const jobs = await this.jobs.withLinkToCheck(MAX_LINK_CHECKS);
        if (!jobs.length) {
            return;
        }
        await say(`Checking the links of ${jobs.length} jobs worth a look`);
        const gone = await this.work.checkLinks(jobs, signal);
        await say(`${gone} of them closed`);
    }

    private async lookUp(
        say: (text: string, isError?: boolean) => Promise<void>,
        signal: AbortSignal
    ): Promise<void> {
        const jobs = await this.companies.unknown(MAX_RESEARCHES);
        if (!jobs.length) {
            return;
        }
        await say(`Looking up ${jobs.length} companies with a good job`);
        await inParallel(jobs, AI_AT_ONCE, async job => {
            signal.throwIfAborted();
            try {
                await this.companies.research(job, signal);
            } catch (err) {
                signal.throwIfAborted();
                console.error('[hunt] company failed', err);
                await say(`${job.company}: ${errorText(err)}`, true);
            }
        });
    }

    private async discover(
        say: (text: string, isError?: boolean) => Promise<void>,
        signal: AbortSignal
    ): Promise<string[]> {
        const companies = await this.jobs.withoutBoard(MAX_BOARD_LOOKUPS);
        if (!companies.length) {
            return [];
        }
        await say(`Looking for the job pages of ${companies.length} companies`
            + ' with a good job');
        const boards = new Set<string>();
        await inParallel(companies, LOOKUPS_AT_ONCE, async one => {
            signal.throwIfAborted();
            const { company, urls, titles } = one;
            const known = one.board
                || urls.find(url => boardOfLink(url)) || '';
            const board = await ownBoard(company, known, titles, signal);
            signal.throwIfAborted();
            if (board) {
                boards.add(board);
            }
            await this.jobs.boardChecked(company);
        });
        return this.follow([...boards], say);
    }

    private async readSites(
        id: string,
        profile: Profile,
        sites: Source[],
        say: (text: string, isError?: boolean) => Promise<void>,
        signal: AbortSignal
    ): Promise<void> {
        await say(`Reading ${sites.length} job sites`);

        await inParallel(sites, SITES_AT_ONCE, async site => {
            signal.throwIfAborted();
            try {
                const found = await this.companies.sign(
                    site.id, await askingAs(
                        { source: site.id, event: 'JobSiteRequest' },
                        () => site.find(profile, signal)
                    ), signal
                );
                await this.jobs.markSeen(site.id, found, !!site.complete);
                const kept = await this.jobs.addFound(
                    site.id,
                    found.filter(job => fits(job, profile, site.complete))
                );
                await this.hunts.addSource(id, {
                    id: site.id, read: found.length, kept, error: ''
                });
                await say(`${site.label}: read ${found.length}, ${kept} new`);
            } catch (err) {
                signal.throwIfAborted();
                console.error(`[hunt] ${site.id} failed`, err);
                await this.hunts.addSource(id, {
                    id: site.id, read: 0, kept: 0, error: errorText(err)
                });
                await say(`${site.label}: ${errorText(err)}`, true);
            }
        });
    }

    private async searchWeb(
        id: string,
        ai: Ai,
        profile: Profile,
        say: (text: string, isError?: boolean) => Promise<void>,
        signal: AbortSignal
    ): Promise<string[]> {
        await say(`${ai.name} is planning the web search`);
        const fixed = fixedAngles(profile);
        const planned = await ai.ask({
            ...planPrompt(profile, MAX_ANGLES, fixed), signal
        });
        const angles = [...fixed, ...planned.angles.slice(0, MAX_ANGLES)];
        const known = await this.jobs.known(KNOWN_LIMIT);
        const boards = new Set<string>();
        let read = 0;
        let kept = 0;
        let failed = 0;

        await inParallel(angles, AI_AT_ONCE, async angle => {
            signal.throwIfAborted();
            const [line = ''] = angle.split('\n');
            const goal = line.replace(/^Goal:\s*/i, '');
            await say(`Searching: ${goal}`);
            try {
                const answer = await ai.ask({
                    ...searchPrompt(profile, angle, known), signal
                });
                const leads = answer.jobs
                    .filter(job => isPublic(job.url))
                    .map(job => ({
                        ...job,
                        url: cleanUrl(job.url),
                        external_id: cleanUrl(job.url),
                        posted_on: toDay(job.posted_on)
                    }));
                const checked = await verify(leads, profile, signal);
                const added = await this.jobs.addFound('web', checked.jobs);
                for (const board of [
                    ...checked.boards,
                    ...answer.boards.flatMap(board => boardOf(board) ?? [])
                ]) {
                    boards.add(board);
                }
                read += leads.length;
                kept += added;
                await say(
                    `${answer.queries.length} searches, ${leads.length} leads,`
                    + ` ${checked.dropped} closed or old, ${added} new: ${goal}`
                );
            } catch (err) {
                signal.throwIfAborted();
                failed++;
                console.error('[hunt] web search failed', err);
                await say(`A web search failed: ${errorText(err)}`, true);
            }
        });
        await this.hunts.addSource(id, {
            id: 'web', read, kept,
            error: failed ? `${failed} of ${angles.length} searches failed` : ''
        });
        for (const board of await this.leavePaid(ai, profile, say, signal)) {
            boards.add(board);
        }
        return this.follow([...boards], say);
    }

    private async leavePaid(
        ai: Ai,
        profile: Profile,
        say: (text: string, isError?: boolean) => Promise<void>,
        signal: AbortSignal
    ): Promise<Set<string>> {
        const boards = new Set<string>();
        const jobs = await this.jobs.paid();
        if (!jobs.length) {
            return boards;
        }
        await say(`Looking for the original of ${jobs.length} jobs on sites`
            + ' that charge to apply');
        let found = 0;
        try {
            await findOriginals(jobs, ai, profile, signal, async one => {
                if (one.found) {
                    found++;
                    await this.replacePaid(one.job, one.found);
                } else if (one.job.status === 'new') {
                    await this.work.change(one.job.id, { status: 'archived' });
                }
                if (one.board) {
                    boards.add(one.board);
                }
            });
        } catch (err) {
            signal.throwIfAborted();
            console.error('[hunt] originals failed', err);
            await say(`The originals: ${errorText(err)}`, true);
        }
        await say(`${found} of them found`);
        return boards;
    }

    private async replacePaid(
        job: PaidJob, found: FoundJob
    ): Promise<void> {
        const listed = await this.jobs.atUrl(found.url);
        if (!listed) {
            await this.jobs.moveTo(job, found);
            return;
        }
        if (job.favorite && !listed.favorite) {
            await this.work.change(listed.id, { favorite: true });
        }
        await this.work.setDuplicate(job.id, listed.id);
    }

    private async follow(
        found: string[],
        say: (text: string, isError?: boolean) => Promise<void>
    ): Promise<string[]> {
        const settings = await this.settings.get();
        const following = new Set(
            boardSources(settings.boards).map(board =>
                board.id.toLowerCase())
        );
        const fresh = found.filter(board =>
            !following.has(board.toLowerCase())).slice(0, MAX_NEW_BOARDS);
        if (!fresh.length) {
            return [];
        }
        await this.settings.update({
            boards: [settings.boards.trim(), ...fresh].filter(Boolean)
                .join('\n')
        });
        await say(`Now following ${fresh.length} company boards: `
            + fresh.join(', '));
        return fresh;
    }

    private async score(
        id: string,
        ai: Ai,
        profile: Profile,
        say: (text: string, isError?: boolean) => Promise<void>,
        signal: AbortSignal
    ): Promise<void> {
        const waiting = await this.jobs.unscored(
            SCORE_LIMIT,
            profile.known.skills.length < SKILLS_TO_MATCH ? 0 : MIN_MATCH
        );
        if (!waiting.length) {
            await say('Nothing new to score');
            return;
        }
        const { locale } = await this.settings.get();
        await say(`${ai.name} is scoring ${waiting.length} jobs`);
        let scored = 0;
        let lastError: unknown;

        await inParallel(
            chunks(waiting, SCORE_BATCH), AI_AT_ONCE, async batch => {
                signal.throwIfAborted();
                try {
                    const saved = await scoreJobs(
                        ai, this.jobs, profile, batch, locale, signal
                    );
                    scored += saved.length;
                    await this.hunts.addScored(id, saved.length);
                    await say(`Scored ${scored} of ${waiting.length}`);
                } catch (err) {
                    signal.throwIfAborted();
                    lastError = err;
                    console.error('[hunt] scoring failed', err);
                    await say(`Scoring failed: ${errorText(err)}`, true);
                }
            }
        );
        if (!scored && lastError) {
            throw lastError;
        }
    }
}
