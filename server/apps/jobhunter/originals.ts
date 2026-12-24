import { isPaid } from '../../../shared/facts.js';
import type { Profile } from '../../../shared/profile.js';
import type { Ai } from '../../core/ai/index.js';
import type { PaidJob } from '../../core/models/jobs.js';
import { isPublic } from '../../core/page.js';
import { originalsAnswer, originalsPrompt } from '../../core/prompts.js';
import { postingOf, type FoundJob } from '../../core/sources/index.js';
import { chunks, inParallel } from '../../core/util.js';
import { boardOf, cleanUrl, verify } from './verify.js';

const LOOKUPS_AT_ONCE = 2;
const ASKED = 6;
const ASKS_AT_ONCE = 3;

export interface Original {
    job: PaidJob;
    found: FoundJob | null;
    board: string | null;
}

export function namesOf({ company, url }: PaidJob): string[] {
    const slug = /\/company\/([\w.-]+)/.exec(url)?.[1] ?? '';
    return [slug, company.replace(/\([^)]*\)/g, '').trim()].filter(Boolean);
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

    await inParallel(chunks(left, ASKED), ASKS_AT_ONCE, async some => {
        signal.throwIfAborted();
        const { found } = await ai.ask({
            prompt: originalsPrompt(some), schema: originalsAnswer,
            web: true, signal
        });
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
