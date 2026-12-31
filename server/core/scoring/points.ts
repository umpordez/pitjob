import type { Heat } from '#shared/jobs.js';

export const GO_SCORE = 78;
export const MAYBE_SCORE = 55;
export const MAX_SCORE = 100;
export const NOT_ELIGIBLE_CAP = 25;

export const MAX_RATING = 4;
export const RATING_POINTS = { stack: 35, role: 30, level: 15, terms: 20 };

export const SCORE_PENALTIES = {
    onlyNamesOtherCountries: 8,
    byAgency: 4,
    byBulkAgency: 18,
    withoutPay: 3
};

export const HEAT_POINTS: Record<Heat, number> = {
    hot: 6, warm: 0, undated: -8, cold: -6, ghost: -20
};

export const ORDER_PENALTIES = {
    unclearPlace: 5,
    appliedThere: 15,
    requirementLacked: 4,
    requirementPartlyMet: 1
};
export const MAX_REQUIREMENTS_PENALTY = 12;
