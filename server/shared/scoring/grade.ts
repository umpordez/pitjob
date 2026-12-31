import type { Hirer } from '../parser/facts.js';
import type { Eligible, Verdict } from '../jobs.js';
import { isDigits } from '../parser/clean.js';

export const GO_SCORE = 78;
export const MAYBE_SCORE = 55;
export const NOT_ELIGIBLE_CAP = 25;

export const RATING_POINTS = { stack: 35, role: 30, level: 15, terms: 20 };
export const MAX_RATING = 4;

const AGENCY_PENALTY = 4;
const NO_PAY_PENALTY = 3;

type Rating = keyof typeof RATING_POINTS;
export type Ratings = Record<Rating, number>;

export interface Conditions {
    eligible: Eligible;
    elsewhere: boolean;
    salary: string;
    hirer: Hirer;
}

export interface Grade {
    score: number;
    verdict: Verdict;
}

const RATINGS = Object.keys(RATING_POINTS) as Rating[];

const between = (min: number, value: number, max: number): number =>
    Math.max(min, Math.min(max, value));

export function fitOf(ratings: Ratings): number {
    const points = RATINGS.reduce((sum, name) => sum
        + between(0, ratings[name], MAX_RATING) * RATING_POINTS[name], 0);
    return Math.round(points / MAX_RATING);
}

const saysPay = (salary: string): boolean => [...salary].some(isDigits);

export function grade(
    ratings: Ratings, { eligible, elsewhere, salary, hirer }: Conditions
): Grade {
    const fit = fitOf(ratings);
    if (eligible === 'no') {
        return { score: Math.min(fit, NOT_ELIGIBLE_CAP), verdict: 'no' };
    }
    if (fit < MAYBE_SCORE) {
        return { score: fit, verdict: 'no' };
    }
    const byAgency = hirer === 'agency' ? AGENCY_PENALTY : 0;
    const withoutPay = saysPay(salary) ? 0 : NO_PAY_PENALTY;
    const score = fit - byAgency - withoutPay;
    const mayBeRefused = elsewhere && eligible === 'unclear';
    if (mayBeRefused || fit - byAgency < GO_SCORE) {
        return {
            score: between(MAYBE_SCORE, score, GO_SCORE - 1), verdict: 'maybe'
        };
    }
    return { score: Math.max(GO_SCORE, score), verdict: 'go' };
}
