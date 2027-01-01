import type { Profile } from '#shared/profile.js';
import type { Ai } from '#core/ai/index.js';
import { isPublic } from '#core/crawler/page.js';
import type { HuntModel } from '#core/models/hunts.js';
import type { JobModel } from '#core/models/jobs.js';
import {
    groupSites, planPrompt, searchPrompt, searchSitesPrompt
} from '#core/prompts/index.js';
import { errorText, inParallel, toDay } from '#core/util.js';
import { cleanUrl, verify } from './verify.js';

type Say = (text: string, isError?: boolean) => Promise<void>;

const MAX_ANGLES = 3;
const MAX_KNOWN_TITLES = 300;
const MAX_GOOD_SITES = 15;
const MAX_LAST_RESULTS = 30;
const SEARCHES_AT_ONCE = 4;

interface WebSearch {
    goal: string;
    question: ReturnType<typeof searchPrompt>;
}

const goalOf = (angle: string): string =>
    (angle.split('\n')[0] ?? '').replace(/^Goal:\s*/i, '');

export class WebHunt {
    readonly boards = new Set<string>();
    private leads = 0;
    private added = 0;
    private failed = 0;

    constructor(
        private readonly ai: Ai,
        private readonly profile: Profile,
        private readonly hunts: HuntModel,
        private readonly jobs: JobModel,
        private readonly say: Say,
        private readonly signal: AbortSignal
    ) {}

    async run(id: string): Promise<void> {
        await this.say(`${this.ai.name} is planning the web search`);
        const searches = await this.plan();
        await inParallel(searches, SEARCHES_AT_ONCE, one => this.search(one));
        await this.hunts.addSource(id, {
            id: 'web', read: this.leads, kept: this.added,
            error: this.failed
                ? `${this.failed} of ${searches.length} searches failed`
                : ''
        });
    }

    private async plan(): Promise<WebSearch[]> {
        const results = await this.hunts.listSearchResults(MAX_LAST_RESULTS);
        const { queries, sites, angles } = await this.ai.ask({
            ...planPrompt(this.profile, MAX_ANGLES, results),
            signal: this.signal
        });
        const good = await this.jobs.listGoodSites(MAX_GOOD_SITES);
        const known = await this.jobs.listTitles(MAX_KNOWN_TITLES);
        return [
            ...groupSites(good, sites).map(group => ({
                goal: `jobs on ${group.join(', ')}`,
                question: searchSitesPrompt(this.profile, group, queries)
            })),
            ...angles.slice(0, MAX_ANGLES).map(angle => ({
                goal: goalOf(angle),
                question: searchPrompt(this.profile, angle, known)
            }))
        ];
    }

    private async search({ goal, question }: WebSearch): Promise<void> {
        this.signal.throwIfAborted();
        await this.say(`Searching: ${goal}`);
        try {
            const answer = await this.ai.ask({
                ...question, signal: this.signal
            });
            const leads = answer.jobs
                .filter(job => isPublic(job.url))
                .map(job => ({
                    ...job,
                    url: cleanUrl(job.url),
                    external_id: cleanUrl(job.url),
                    posted_on: toDay(job.posted_on)
                }));
            const fresh = await this.jobs.withoutKnown(leads);
            const checked = await verify(fresh, this.signal);
            const added = await this.jobs.addFound('web', checked.jobs);
            checked.boards.forEach(board => this.boards.add(board));
            this.leads += leads.length;
            this.added += added;
            await this.say(
                `${leads.length} leads, ${leads.length - fresh.length} already`
                + ` here, ${checked.dropped} closed or old, ${added} new: ${goal}`
            );
        } catch (err) {
            this.signal.throwIfAborted();
            this.failed++;
            console.error('[hunt] web search failed', err);
            await this.say(`A web search failed: ${errorText(err)}`, true);
        }
    }
}
