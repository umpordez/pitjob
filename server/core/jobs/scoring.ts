import type { Hirer } from '#shared/posting/facts.js';
import type { Eligible, Job, Verdict } from '#shared/jobs.js';
import type { Locale } from '#shared/locales.js';
import type { Profile } from '#shared/profile.js';
import type { Ai } from '../ai/index.js';
import type { JobModel } from '../models/jobs.js';
import { scorePrompt } from '../prompts/index.js';

export const SCORE_BATCH = 3;

const WEIGHTS = { stack: 35, role: 30, level: 15, terms: 20 };
const MAX_RATING = 4;
const GO_SCORE = 78;
const MAYBE_SCORE = 55;
const NOT_ELIGIBLE_CAP = 25;
const AGENCY_PENALTY = 4;
const BULK_PENALTY = 18;
const NO_PAY_PENALTY = 3;
const HISTORY_JOBS = 6;

type Ratings = Record<keyof typeof WEIGHTS, number>;

export function grade(
    ratings: Ratings,
    { eligible, elsewhere, salary, hirer }: {
        eligible: Eligible; elsewhere: boolean; salary: string; hirer: Hirer;
    }
): { score: number; verdict: Verdict } {
    const fit = Math.round(Object.entries(WEIGHTS).reduce(
        (sum, [part, weight]) => {
            const rating = ratings[part as keyof Ratings];
            return sum + Math.max(0, Math.min(MAX_RATING, rating)) * weight;
        }, 0
    ) / MAX_RATING);
    if (eligible === 'no') {
        return { score: Math.min(fit, NOT_ELIGIBLE_CAP), verdict: 'no' };
    }
    if (fit < MAYBE_SCORE) {
        return { score: fit, verdict: 'no' };
    }
    const agency = hirer === 'agency' ? AGENCY_PENALTY : 0;
    const less = (/\d/.test(salary) ? 0 : NO_PAY_PENALTY) + agency;
    const isGo = fit - agency >= GO_SCORE;
    if (elsewhere && eligible === 'unclear') {
        return {
            score: Math.max(MAYBE_SCORE, Math.min(GO_SCORE - 1, fit - less)),
            verdict: 'maybe'
        };
    }
    return {
        score: Math.max(isGo ? GO_SCORE : MAYBE_SCORE, fit - less),
        verdict: isGo ? 'go' : 'maybe'
    };
}

const BULK_CUT = { less: BULK_PENALTY, go: GO_SCORE, maybe: MAYBE_SCORE };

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
