import type { Hirer } from '#shared/facts.js';
import type { Eligible, Verdict } from '#shared/jobs.js';
import { isDigits } from '#shared/parser/clean.js';
import {
    GO_SCORE, MAX_RATING, MAX_SCORE, MAYBE_SCORE, NOT_ELIGIBLE_CAP,
    RATING_POINTS, SCORE_PENALTIES
} from './points.js';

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

function chanceOf(
    fit: number, { eligible, elsewhere, hirer }: Conditions
): number {
    const mayBeRefused = elsewhere && eligible === 'unclear';
    return fit
        - (mayBeRefused ? SCORE_PENALTIES.onlyNamesOtherCountries : 0)
        - (hirer === 'agency' ? SCORE_PENALTIES.byAgency : 0);
}

export function grade(ratings: Ratings, conditions: Conditions): Grade {
    const fit = fitOf(ratings);
    if (conditions.eligible === 'no') {
        return { score: Math.min(fit, NOT_ELIGIBLE_CAP), verdict: 'no' };
    }
    if (fit < MAYBE_SCORE) {
        return { score: fit, verdict: 'no' };
    }
    const chance = chanceOf(fit, conditions);
    const score = chance
        - (saysPay(conditions.salary) ? 0 : SCORE_PENALTIES.withoutPay);
    return chance >= GO_SCORE
        ? { score: between(GO_SCORE, score, MAX_SCORE), verdict: 'go' }
        : { score: between(MAYBE_SCORE, score, GO_SCORE - 1), verdict: 'maybe' };
}
