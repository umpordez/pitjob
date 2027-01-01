import type { Knex } from 'knex';
import {
    boardOfLink, boardSources, fits, findOwnBoard, SOURCES, type FoundJob,
    type Source
} from '#core/crawler/job-sources/index.js';
import { withoutBoard } from '#shared/boards.js';
import type { HuntInput } from '#shared/hunts.js';
import type { Profile } from '#shared/profile.js';
import { aiFor, type Ai } from '#core/ai/index.js';
import { Companies } from '#core/crawler/companies.js';
import { HuntModel } from '#core/models/hunts.js';
import { JobModel, type PaidJob } from '#core/models/jobs.js';
import { SettingsModel } from '#core/models/settings.js';
import { SCORE_BATCH, scoreJobs } from '#core/scoring/score-jobs.js';
import { BadAnswer } from '#core/crawler/http.js';
import { Work } from '#core/jobs/work.js';
import { chunks, errorText, inParallel } from '#core/util.js';
import { logStep } from '#core/log.js';
import { askingAs } from '#core/crawler/request.js';
import { checkOldLinks } from './link-check.js';
import { findOriginals } from './originals.js';
import { WebHunt } from './web-hunt.js';

const SITES_AT_ONCE = 4;
const MAX_NEW_BOARDS = 20;
const AI_AT_ONCE = 3;
const SCORE_LIMIT = 400;
const MIN_MATCH = 60;
const SKILLS_TO_MATCH = 3;
const MAX_BOARD_LOOKUPS = 12;
const LOOKUPS_AT_ONCE = 2;
const MAX_RESEARCHES = 12;

export class HuntRun {
    private readonly hunts: HuntModel;
    private readonly jobs: JobModel;
    private readonly settings: SettingsModel;
    private readonly companies: Companies;
    private readonly work: Work;
    private readonly abort = new AbortController();
    private readonly signal = this.abort.signal;

    constructor(
        db: Knex,
        readonly id: string,
        private readonly input: HuntInput,
        private readonly profile: Profile
    ) {
        this.hunts = new HuntModel(db);
        this.jobs = new JobModel(db);
        this.settings = new SettingsModel(db);
        this.companies = new Companies(db);
        this.work = new Work(db);
    }

    stop(): void {
        this.abort.abort();
    }

    async run(): Promise<void> {
        try {
            await this.search();
        } catch (err) {
            await this.fail(err);
            return;
        }
        await this.hunts.finish(
            this.id, this.signal.aborted ? 'stopped' : 'done'
        );
    }

    private async fail(err: unknown): Promise<void> {
        if (this.signal.aborted) {
            await this.hunts.finish(this.id, 'stopped');
            return;
        }
        console.error('[hunt] failed', err);
        await this.say(errorText(err), true);
        await this.hunts.finish(this.id, 'failed', errorText(err));
    }

    private async say(text: string, isError = false): Promise<void> {
        logStep('jobhunter', isError ? `failed: ${text}` : text);
        await this.hunts.addLine(this.id, isError ? 'error' : 'info', text);
    }

    private async search(): Promise<void> {
        const settings = await this.settings.get();

        if (this.input.sources) {
            const picked = SOURCES.filter(({ id }) =>
                !settings.sources.length || settings.sources.includes(id));
            await this.readSites([
                ...picked, ...boardSources(settings.boards)
            ]);
            await this.readBoards(await this.discover());
        }
        if (this.input.web) {
            await this.readBoards(await this.searchWeb(aiFor(settings)));
        }
        const old = await this.jobs.archiveOld();
        if (old) {
            await this.say(`Archived ${old} jobs posted over a year ago`);
        }
        const versions = await this.work.dropVersions();
        if (versions.length) {
            await this.say(
                `Archived ${versions.length} versions of jobs you applied to`
            );
        }
        await this.jobs.fillFacts(this.profile.known);
        if (this.input.score) {
            await this.score(aiFor(settings, 'score'));
        }
        await this.companies.fillCompanies(this.signal);
        await checkOldLinks(
            this.jobs, this.work, text => this.say(text), this.signal
        );
        if (this.input.web && aiFor(settings).canSearch) {
            await this.lookUp();
        }
    }

    private async lookUp(): Promise<void> {
        const jobs = await this.companies.findUnresearched(MAX_RESEARCHES);
        if (!jobs.length) {
            return;
        }
        await this.say(`Looking up ${jobs.length} companies with a good job`);
        await inParallel(jobs, AI_AT_ONCE, async job => {
            this.signal.throwIfAborted();
            try {
                await this.companies.research(job, this.signal);
            } catch (err) {
                this.signal.throwIfAborted();
                console.error('[hunt] company failed', err);
                await this.say(`${job.company}: ${errorText(err)}`, true);
            }
        });
    }

    private async discover(): Promise<string[]> {
        const companies = await this.jobs.withoutBoard(MAX_BOARD_LOOKUPS);
        if (!companies.length) {
            return [];
        }
        await this.say('Looking for the job pages of '
            + `${companies.length} companies with a good job`);
        const boards = new Set<string>();
        await inParallel(companies, LOOKUPS_AT_ONCE, async one => {
            this.signal.throwIfAborted();
            const { company, urls, titles } = one;
            const known = one.board
                || urls.find(url => boardOfLink(url)) || '';
            const board = await findOwnBoard(
                company, known, titles, this.signal
            );
            this.signal.throwIfAborted();
            if (board) {
                boards.add(board);
            }
            await this.jobs.saveBoardCheck(company);
        });
        return this.follow([...boards]);
    }

    private async readBoards(boards: string[]): Promise<void> {
        if (boards.length) {
            await this.readSites(boardSources(boards.join('\n')));
        }
    }

    private async readSites(sites: Source[]): Promise<void> {
        await this.say(`Reading ${sites.length} job sites`);
        const missing: string[] = [];

        await inParallel(sites, SITES_AT_ONCE, async site => {
            this.signal.throwIfAborted();
            try {
                const found = await this.companies.addCompany(
                    site.id, await askingAs(
                        { source: site.id, event: 'JobSiteRequest' },
                        () => site.find(this.profile, this.signal)
                    ), this.signal
                );
                await this.jobs.markSeen(site.id, found, !!site.complete);
                const kept = await this.jobs.addFound(
                    site.id,
                    found.filter(job => fits(job, this.profile, site.complete))
                );
                await this.hunts.addSource(this.id, {
                    id: site.id, read: found.length, kept, error: ''
                });
                await this.say(`${site.label}: read ${found.length}, ${kept} new`);
            } catch (err) {
                this.signal.throwIfAborted();
                if (err instanceof BadAnswer && err.status === 404) {
                    missing.push(site.id);
                }
                console.error(`[hunt] ${site.id} failed`, err);
                await this.hunts.addSource(this.id, {
                    id: site.id, read: 0, kept: 0, error: errorText(err)
                });
                await this.say(`${site.label}: ${errorText(err)}`, true);
            }
        });
        await this.unfollow(missing);
    }

    private async unfollow(missing: string[]): Promise<void> {
        const { boards } = await this.settings.get();
        const left = missing.reduce(withoutBoard, boards);
        if (left === boards) {
            return;
        }
        await this.settings.update({ boards: left });
        await this.say('No longer following pages that are gone: '
            + missing.join(', '));
    }

    private async searchWeb(ai: Ai): Promise<string[]> {
        if (!ai.canSearch) {
            await this.say(
                `${ai.name} has no search key in Settings: web search skipped`,
                true
            );
            return [];
        }
        const web = new WebHunt(
            ai, this.profile, this.hunts, this.jobs,
            (text, isError) => this.say(text, isError), this.signal
        );
        await web.run(this.id);
        const { boards } = web;
        for (const board of await this.findPaidOriginals(ai)) {
            boards.add(board);
        }
        return this.follow([...boards]);
    }

    private async findPaidOriginals(ai: Ai): Promise<Set<string>> {
        const boards = new Set<string>();
        const jobs = await this.jobs.paid();
        if (!jobs.length) {
            return boards;
        }
        await this.say(`Looking for the original of ${jobs.length} jobs on sites`
            + ' that charge to apply');
        let found = 0;
        const [failure] = await findOriginals(
            jobs, ai, this.signal, async one => {
                if (one.found) {
                    found++;
                    await this.replacePaid(one.job, one.found);
                } else if (one.job.status === 'new') {
                    await this.work.change(one.job.id, { status: 'archived' });
                }
                if (one.board) {
                    boards.add(one.board);
                }
            }
        );
        if (failure) {
            await this.say(`The originals: ${errorText(failure)}`, true);
        }
        await this.say(`${found} of them found`);
        return boards;
    }

    private async replacePaid(
        job: PaidJob, found: FoundJob
    ): Promise<void> {
        const listed = await this.jobs.findByUrl(found.url);
        if (!listed) {
            await this.jobs.moveTo(job, found);
            return;
        }
        if (job.favorite && !listed.favorite) {
            await this.work.change(listed.id, { favorite: true });
        }
        await this.work.setDuplicate(job.id, listed.id);
    }

    private async follow(found: string[]): Promise<string[]> {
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
        await this.say(`Now following ${fresh.length} company boards: `
            + fresh.join(', '));
        return fresh;
    }

    private async score(ai: Ai): Promise<void> {
        const waiting = await this.jobs.unscored(
            SCORE_LIMIT,
            this.profile.known.skills.length < SKILLS_TO_MATCH ? 0 : MIN_MATCH
        );
        if (!waiting.length) {
            await this.say('Nothing new to score');
            return;
        }
        const { locale } = await this.settings.get();
        await this.say(`${ai.name} is scoring ${waiting.length} jobs`);
        let scored = 0;
        let lastError: unknown;

        await inParallel(
            chunks(waiting, SCORE_BATCH), AI_AT_ONCE, async batch => {
                this.signal.throwIfAborted();
                try {
                    const saved = await scoreJobs(
                        ai, this.jobs, this.profile, batch, locale, this.signal
                    );
                    scored += saved.length;
                    await this.hunts.addScored(this.id, saved.length);
                    await this.say(`Scored ${scored} of ${waiting.length}`);
                } catch (err) {
                    this.signal.throwIfAborted();
                    lastError = err;
                    console.error('[hunt] scoring failed', err);
                    await this.say(`Scoring failed: ${errorText(err)}`, true);
                }
            }
        );
        if (!scored && lastError) {
            throw lastError;
        }
    }
}
