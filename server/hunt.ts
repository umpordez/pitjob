import type { Knex } from 'knex';
import type { Hunt, HuntInput } from '../shared/hunts.js';
import type { Profile } from '../shared/profile.js';
import { aiFor, type Ai } from './ai/index.js';
import { HttpError } from './errors.js';
import { HuntModel } from './models/hunts.js';
import { JobModel } from './models/jobs.js';
import { isFilled, ProfileModel } from './models/profile.js';
import { SettingsModel, type StoredSettings } from './models/settings.js';
import {
    fixedAngles,
    planAnswer,
    planPrompt,
    searchAnswer,
    searchPrompt
} from './prompts.js';
import { SCORE_BATCH, scoreJobs } from './scoring.js';
import { boardSources, fits, SOURCES } from './sources/index.js';
import type { Source } from './sources/types.js';
import { chunks, errorText, inParallel, toDay } from './util.js';
import { boardOf, cleanUrl, verify } from './verify.js';

const SITES_AT_ONCE = 4;
// On top of the fixed ones, that sweep the applicant systems.
const ANGLES = 6;
// Boards the search came across, followed from then on.
const NEW_BOARDS = 15;
// Each one is an AI opening pages for minutes: more at once gets
// rate limited.
const AI_AT_ONCE = 3;
// A first run finds hundreds; the rest is scored on the next one.
const SCORE_LIMIT = 240;
const KNOWN_LIMIT = 150;
const CHECK_EVERY = 10 * 60 * 1000;

/** Runs the searches, one at a time. */
export class Hunter {
    private readonly hunts: HuntModel;
    private readonly jobs: JobModel;
    private readonly profiles: ProfileModel;
    private readonly settings: SettingsModel;
    private current: { id: string; abort: AbortController } | null = null;

    constructor(db: Knex) {
        this.hunts = new HuntModel(db);
        this.jobs = new JobModel(db);
        this.profiles = new ProfileModel(db);
        this.settings = new SettingsModel(db);
    }

    get running(): boolean {
        return !!this.current;
    }

    /** Starts in the background and answers right away. */
    async start(
        input: HuntInput, onLine?: (text: string) => void
    ): Promise<{ hunt: Hunt; done: Promise<void> }> {
        if (this.current) {
            throw new HttpError('busy', 409, 'A search is already running');
        }
        const profile = await this.profiles.get();
        if (!isFilled(profile)) {
            throw new HttpError('noProfile', 409, 'The profile is empty');
        }
        const hunt = await this.hunts.create();
        const abort = new AbortController();
        this.current = { id: hunt.id, abort };

        const say = async (text: string, isError = false) => {
            onLine?.(text);
            await this.hunts.say(hunt.id, isError ? 'error' : 'info', text);
        };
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
                this.current = null;
            });
        return { hunt, done };
    }

    stop(id: string): void {
        if (this.current?.id === id) {
            this.current.abort.abort();
        }
    }

    /** While the app is open, searches again every `auto_hours`. */
    watch(): void {
        const check = async () => {
            const { auto_hours } = await this.settings.get();
            const [last] = await this.hunts.list(1);
            const since = last
                ? Date.now() - new Date(last.utc_created_on).getTime()
                : Infinity;
            if (
                auto_hours > 0
                && !this.current
                && since > auto_hours * 60 * 60 * 1000
            ) {
                // The web search is left for when someone asks: it is
                // the slow and expensive part.
                await this.start({ sources: true, web: false, score: true });
            }
        };
        const run = () => check().catch(err => {
            console.error('[hunt] automatic search failed', err);
        });
        setInterval(run, CHECK_EVERY).unref();
        void this.hunts.closeStale().then(run);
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
            await this.readSites(id, profile, settings, say, signal);
        }
        if (input.web) {
            const ai = aiFor(settings);
            if (ai.canSearch) {
                await this.searchWeb(id, ai, profile, say, signal);
            } else {
                await say(`${ai.name} cannot search the web: skipped`, true);
            }
        }
        // What came in is read by its words before the AI sees it.
        await this.jobs.fillFacts(profile.known);
        if (input.score) {
            await this.score(id, aiFor(settings, 'score'), profile, say, signal);
        }
    }

    private async readSites(
        id: string,
        profile: Profile,
        settings: StoredSettings,
        say: (text: string, isError?: boolean) => Promise<void>,
        signal: AbortSignal
    ): Promise<void> {
        const picked = SOURCES.filter(({ id: site }) =>
            !settings.sources.length || settings.sources.includes(site));
        const sites: Source[] = [...picked, ...boardSources(settings.boards)];
        await say(`Reading ${sites.length} job sites`);

        await inParallel(sites, SITES_AT_ONCE, async site => {
            signal.throwIfAborted();
            try {
                const found = await site.find(profile, signal);
                await this.jobs.seen(site.id, found, !!site.complete);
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
    ): Promise<void> {
        await say(`${ai.name} is planning the web search`);
        const fixed = fixedAngles(profile);
        const planned = await ai.ask({
            prompt: planPrompt(profile, ANGLES, fixed),
            schema: planAnswer,
            signal
        });
        const angles = [...fixed, ...planned.angles.slice(0, ANGLES)];
        const known = await this.jobs.known(KNOWN_LIMIT);
        const boards = new Set<string>();
        let read = 0;
        let kept = 0;
        let failed = 0;

        await inParallel(angles, AI_AT_ONCE, async angle => {
            signal.throwIfAborted();
            const goal = angle.split('\n')[0].replace(/^Goal:\s*/i, '');
            await say(`Searching: ${goal}`);
            try {
                const answer = await ai.ask({
                    prompt: searchPrompt(profile, angle, known),
                    schema: searchAnswer,
                    web: true,
                    effort: 'high',
                    signal
                });
                const leads = answer.jobs
                    .filter(job => URL.canParse(job.url))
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
                    + ` ${checked.dropped} closed, ${added} new: ${goal}`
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
        await this.follow([...boards], say);
    }

    /**
     * A company seen hiring is worth reading whole from now on: its
     * board goes to Settings, where it can be taken out.
     */
    private async follow(
        found: string[],
        say: (text: string, isError?: boolean) => Promise<void>
    ): Promise<void> {
        const settings = await this.settings.get();
        const following = new Set(
            boardSources(settings.boards).map(board => board.id)
        );
        const fresh = found.filter(board => !following.has(board))
            .slice(0, NEW_BOARDS);
        if (!fresh.length) {
            return;
        }
        await this.settings.update({
            boards: [settings.boards.trim(), ...fresh].filter(Boolean)
                .join('\n')
        });
        await say(`Now following ${fresh.length} company boards: `
            + fresh.join(', '));
    }

    private async score(
        id: string,
        ai: Ai,
        profile: Profile,
        say: (text: string, isError?: boolean) => Promise<void>,
        signal: AbortSignal
    ): Promise<void> {
        const waiting = await this.jobs.unscored(profile, SCORE_LIMIT);
        if (!waiting.length) {
            await say('Nothing new to score');
            return;
        }
        await say(`${ai.name} is scoring ${waiting.length} jobs`);
        let scored = 0;
        let lastError: unknown;

        await inParallel(
            chunks(waiting, SCORE_BATCH), AI_AT_ONCE, async batch => {
                signal.throwIfAborted();
                try {
                    const saved = await scoreJobs(
                        ai, this.jobs, profile, batch, signal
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
        // Every batch failed: a wrong key, no credit. Not a quiet "done".
        if (!scored && lastError) {
            throw lastError;
        }
    }
}
