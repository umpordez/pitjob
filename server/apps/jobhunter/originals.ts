import { isPaid, isWebUrl, pathOf } from '#shared/parser/links.js';
import { withoutParentheses } from '#shared/parser/clean.js';
import type { Profile } from '#shared/profile.js';
import type { Ai } from '#core/ai/index.js';
import type { PaidJob } from '#core/models/jobs.js';
import { isPublic } from '#core/web/page.js';
import { originalsPrompt } from '#core/prompts/index.js';
import { postingOf, type FoundJob } from '#core/job-sources/index.js';
import { chunks, inParallel } from '#core/util.js';
import { boardOf, cleanUrl, verify } from './verify.js';

const LOOKUPS_AT_ONCE = 2;
const JOBS_PER_QUESTION = 6;
const ASKS_AT_ONCE = 3;

export interface Original {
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

export async function findOriginals(
    jobs: PaidJob[], ai: Ai, profile: Profile, signal: AbortSignal,
    save: (original: Original) => Promise<void>
): Promise<void> {
    const left: PaidJob[] = [];
    await inParallel(jobs, LOOKUPS_AT_ONCE, async job => {
        signal.throwIfAborted();
        const found = await postingOf(namesOf(job), job.title, signal);
        signal.throwIfAborted();
        if (found) {
            await save({ job, found, board: boardOf(found.url) });
        } else {
            left.push(job);
        }
    });

    const groups = chunks(left, JOBS_PER_QUESTION);
    await inParallel(groups, ASKS_AT_ONCE, async some => {
        signal.throwIfAborted();
        const { found } = await ai.ask({ ...originalsPrompt(some), signal });
        for (const [index, job] of some.entries()) {
            const url = found.find(({ number }) => number === index + 1)?.url;
            if (!url || !isPublic(url) || isPaid(url)) {
                await save({ job, found: null, board: null });
                continue;
            }
            const link = cleanUrl(url);
            const { jobs: [open], boards: [board] } = await verify([{
                external_id: link, url: link, title: job.title,
                company: job.company, location: '', salary: '',
                description: '', posted_on: null
            }], profile, signal);
            await save({ job, found: open ?? null, board: board ?? null });
        }
    });
}
