import type { Job } from '#shared/jobs.js';
import type { Locale } from '#shared/locales.js';
import type { Profile } from '#shared/profile.js';
import type { Ai } from '../ai/index.js';
import type { JobModel } from '../models/jobs.js';
import { scorePrompt } from '../prompts/index.js';
import { grade } from '#shared/scoring/grade.js';
import {
    GO_SCORE, MAYBE_SCORE, SCORE_PENALTIES
} from '#shared/scoring/points.js';

export const SCORE_BATCH = 3;

const HISTORY_JOBS = 6;

const BULK_CUT = {
    less: SCORE_PENALTIES.byBulkAgency, go: GO_SCORE, maybe: MAYBE_SCORE
};

export const cutBulk = (jobs: JobModel): Promise<Job[]> =>
    jobs.cutBulk(BULK_CUT);

export async function applyKept(jobs: JobModel): Promise<void> {
    await jobs.restoreKept(BULK_CUT);
    await cutBulk(jobs);
}

export async function scoreJobs(
    ai: Ai,
    jobs: JobModel,
    profile: Profile,
    batch: Job[],
    locale: Locale,
    signal?: AbortSignal
): Promise<Job[]> {
    const answer = await ai.ask({
        ...scorePrompt(
            profile, batch, await jobs.likedAndDismissed(HISTORY_JOBS), locale
        ),
        signal
    });
    const saved: Job[] = [];
    for (const read of answer.jobs) {
        const job = batch[read.n - 1];
        if (job) {
            saved.push(await jobs.saveScore(job, {
                ...read,
                ...grade(read, {
                    ...read, salary: job.salary || read.salary
                }),
                contract: read.contract === 'unclear' ? '' : read.contract,
                seniority: read.seniority === 'unclear'
                    ? ''
                    : read.seniority,
                blockers: read.eligible === 'no'
                    ? [read.eligible_quote || read.cons[0] || read.summary]
                    : [],
                tags: read.tags.slice(0, 3)
                    .map(tag => tag.trim().toLowerCase()).filter(Boolean)
            }));
        }
    }
    const cut = new Map((await cutBulk(jobs)).map(job => [job.id, job]));
    return saved.map(job => cut.get(job.id) ?? job);
}
