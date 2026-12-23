import type { Hirer } from '../../shared/facts.js';
import type { Eligible, Job, Verdict } from '../../shared/jobs.js';
import type { Locale } from '../../shared/locales.js';
import type { Profile } from '../../shared/profile.js';
import type { Ai } from './ai/index.js';
import type { JobModel } from './models/jobs.js';
import { scoreAnswer, scorePrompt } from './prompts.js';

export const SCORE_BATCH = 3;

const WEIGHTS = { stack: 35, role: 30, level: 15, terms: 20 };
const MAX_RATING = 4;
const GO = 78;
const MAYBE = 55;
const NOT_ELIGIBLE_CAP = 25;
const AGENCY = 4;
const NO_PAY = 3;
const HISTORY = 6;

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
    if (fit < MAYBE) {
        return { score: fit, verdict: 'no' };
    }
    const less = (/\d/.test(salary) ? 0 : NO_PAY)
        + (hirer === 'agency' ? AGENCY : 0);
    if (elsewhere && eligible === 'unclear') {
        return {
            score: Math.max(MAYBE, Math.min(GO - 1, fit - less)),
            verdict: 'maybe'
        };
    }
    return {
        score: Math.max(fit >= GO ? GO : MAYBE, fit - less),
        verdict: fit >= GO ? 'go' : 'maybe'
    };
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
        prompt: scorePrompt(
            profile, batch, await jobs.taste(HISTORY), locale
        ),
        schema: scoreAnswer,
        effort: 'low',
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
    return saved;
}
