import { HEATS } from '#shared/jobs.js';
import {
    HEAT_POINTS, MAX_REQUIREMENTS_PENALTY, ORDER_PENALTIES
} from '#core/scoring/points.js';

const OPEN_FIRST = 'utc_closed_on IS NOT NULL, ';

export const HEAT_ORDER = `array_position('{${HEATS.join()}}', heat)`;

const REQUIREMENTS_PENALTY = `(
        SELECT least(${MAX_REQUIREMENTS_PENALTY}, coalesce(sum(CASE one->>'has'
            WHEN 'no' THEN ${ORDER_PENALTIES.requirementLacked}
            WHEN 'partly' THEN ${ORDER_PENALTIES.requirementPartlyMet}
            ELSE 0 END), 0))
        FROM jsonb_array_elements(requirements) one
    )`;

const NAME_BEFORE_PARENS = "lower(trim(split_part(company, '(', 1)))";
const NAME_IN_PARENS = "lower(trim(split_part(split_part(company, '(', 2), ')', 1)))";

const WHERE_APPLIED = `hirer IS DISTINCT FROM 'agency' AND (
        (${NAME_BEFORE_PARENS} <> '' AND ${NAME_BEFORE_PARENS} IN (
            SELECT unnest(ARRAY[${NAME_BEFORE_PARENS}, ${NAME_IN_PARENS}]) FROM jobs
            WHERE applied_on IS NOT NULL
        )) OR (${NAME_IN_PARENS} <> '' AND ${NAME_IN_PARENS} IN (
            SELECT ${NAME_BEFORE_PARENS} FROM jobs WHERE applied_on IS NOT NULL
        )))`;

const CHANCE_SCORE = `score + CASE WHEN status <> 'new' THEN 0 ELSE
    CASE heat ${HEATS.map(heat =>
        `WHEN '${heat}' THEN ${HEAT_POINTS[heat]}`).join(' ')} ELSE 0 END
    - CASE WHEN eligible = 'unclear'
        THEN ${ORDER_PENALTIES.unclearPlace} ELSE 0 END
    - CASE WHEN ${WHERE_APPLIED}
        THEN ${ORDER_PENALTIES.appliedThere} ELSE 0 END
    - ${REQUIREMENTS_PENALTY} END`;

const POSTED_ON = 'coalesce(first_posted_on, posted_on)';

export const ORDER = {
    score: OPEN_FIRST + `${CHANCE_SCORE} DESC NULLS LAST, `
        + 'score DESC NULLS LAST, '
        + `CASE WHEN score IS NOT NULL THEN ${HEAT_ORDER} END, `
        + 'match DESC NULLS LAST, '
        + 'utc_created_on DESC, id',
    newest: OPEN_FIRST
        + `${POSTED_ON} DESC NULLS LAST, utc_created_on DESC, id`,
    oldest: OPEN_FIRST
        + `${POSTED_ON} ASC NULLS LAST, utc_created_on, id`
};
