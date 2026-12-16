import type { Hirer } from '../../shared/facts.js';
import type { Eligible, Job, Verdict } from '../../shared/jobs.js';
import type { Locale } from '../../shared/locales.js';
import type { Profile } from '../../shared/profile.js';
import type { Ai } from './ai/index.js';
import type { JobModel } from './models/jobs.js';
import { scoreAnswer, scorePrompt } from './prompts.js';

/** Few per question: a posting read next to five others gets less. */
export const SCORE_BATCH = 3;

// How much each rating weighs in the score. They add up to 100.
const WEIGHTS = { stack: 35, role: 30, level: 15, terms: 20 };
const MAX_RATING = 4;
const GO = 78;
const MAYBE = 55;
// A job they cannot be hired for stays at the bottom however well it
// fits, but in order among its kind.
const NOT_ELIGIBLE_CAP = 25;
// Among equals, the company itself goes before a staffing firm, and who
// says what it pays before who does not. It only orders: it never takes
// a job to another pile.
const AGENCY = 4;
const NO_PAY = 3;
const HISTORY = 6;

type Ratings = Record<keyof typeof WEIGHTS, number>;

/**
 * The AI gives facts and four ratings; the number and the verdict are
 * worked out here, so the same ratings always give the same score.
 */
export function grade(
    ratings: Ratings,
    { eligible, salary, hirer }: {
        eligible: Eligible; salary: string; hirer: Hirer;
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
    // "Competitive" is not a figure.
    const less = (/\d/.test(salary) ? 0 : NO_PAY)
        + (hirer === 'agency' ? AGENCY : 0);
    return {
        score: Math.max(fit >= GO ? GO : MAYBE, fit - less),
        verdict: fit >= GO ? 'go' : 'maybe'
    };
}

/** Has the AI read these jobs against the profile; saves what it says. */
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
