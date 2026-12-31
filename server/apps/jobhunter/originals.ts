import { isPaid, isWebUrl, pathOf } from '#shared/parser/links.js';
import { withoutParentheses } from '#shared/parser/clean.js';
import type { Profile } from '#shared/profile.js';
import type { Ai } from '#core/ai/index.js';
import type { PaidJob } from '#core/models/jobs.js';
import { isPublic } from '#core/crawler/page.js';
import { originalsPrompt } from '#core/prompts/index.js';
import { postingOf, type FoundJob } from '#core/crawler/job-sources/index.js';
import { chunks, inParallel } from '#core/util.js';
import { boardOf, cleanUrl, verify } from './verify.js';

const LOOKUPS_AT_ONCE = 2;
const JOBS_PER_QUESTION = 6;
const ASKS_AT_ONCE = 3;

interface Original {
    job: PaidJob;
    found: FoundJob | null;
    board: string | null;
}

export function namesOf({ company, url }: PaidJob): string[] {
    const path = isWebUrl(url) ? pathOf(url) : [];
    const slug = path.includes('company')
        ? path[path.indexOf('company') + 1] ?? ''
        : '';
    return [slug, withoutParentheses(company).trim()].filter(Boolean);
}

async function tryEach<T>(
    items: T[], atOnce: number, signal: AbortSignal,
    work: (item: T) => Promise<void>
): Promise<unknown[]> {
    const failures: unknown[] = [];
    await inParallel(items, atOnce, async item => {
        signal.throwIfAborted();
        try {
            await work(item);
        } catch (err) {
            signal.throwIfAborted();
            console.error('[hunt] original not found', err);
            failures.push(err);
        }
    });
    return failures;
}

async function openOriginal(
    job: PaidJob, url: string | undefined, profile: Profile,
    signal: AbortSignal
): Promise<Original> {
    if (!url || !isPublic(url) || isPaid(url)) {
        return { job, found: null, board: null };
    }
    const link = cleanUrl(url);
    const { jobs: [open], boards: [board] } = await verify([{
        external_id: link, url: link, title: job.title,
        company: job.company, location: '', salary: '',
        description: '', posted_on: null
    }], profile, signal);
    return { job, found: open ?? null, board: board ?? null };
}

export async function findOriginals(
    jobs: PaidJob[], ai: Ai, profile: Profile, signal: AbortSignal,
    save: (original: Original) => Promise<void>
): Promise<unknown[]> {
    const left: PaidJob[] = [];
    const failures = await tryEach(jobs, LOOKUPS_AT_ONCE, signal, async job => {
        const found = await postingOf(namesOf(job), job.title, signal);
        signal.throwIfAborted();
        if (!found) {
            left.push(job);
            return;
        }
        await save({ job, found, board: boardOf(found.url) });
    });

    const groups = chunks(left, JOBS_PER_QUESTION);
    failures.push(...await tryEach(groups, ASKS_AT_ONCE, signal, async some => {
        const { found } = await ai.ask({ ...originalsPrompt(some), signal });
        const urls = new Map(found.map(({ number, url }) =>
            [some[number - 1], url]));
        failures.push(...await tryEach(some, 1, signal, async job =>
            save(await openOriginal(job, urls.get(job), profile, signal))));
    }));
    return failures;
}
