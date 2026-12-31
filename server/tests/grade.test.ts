import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    fitOf, grade, type Conditions, type Grade, type Ratings
} from '#shared/scoring/grade.js';
import {
    GO_SCORE, MAX_RATING, MAYBE_SCORE, NOT_ELIGIBLE_CAP, RATING_POINTS,
    SCORE_PENALTIES
} from '#shared/scoring/points.js';

const BEST: Ratings = { stack: 4, role: 4, level: 4, terms: 4 };
const FINE: Conditions = {
    eligible: 'yes', elsewhere: false, salary: '$8,000 a month',
    hirer: 'company'
};

const graded = (
    ratings: Partial<Ratings>, conditions: Partial<Conditions> = {}
): Grade => grade({ ...BEST, ...ratings }, { ...FINE, ...conditions });

const LEVELS = [0, 1, 2, 3, 4];
const EVERY_RATING: Ratings[] = LEVELS.flatMap(stack => LEVELS.flatMap(role =>
    LEVELS.flatMap(level => LEVELS.map(terms =>
        ({ stack, role, level, terms })))));
const EVERY_CONDITION: Conditions[] = (['yes', 'no', 'unclear'] as const)
    .flatMap(eligible => [true, false].flatMap(elsewhere =>
        ['', '$90k'].flatMap(salary =>
            (['company', 'agency'] as const).map(hirer =>
                ({ eligible, elsewhere, salary, hirer })))));

test('grade: the ratings add up to 100', () => {
    const points = Object.values(RATING_POINTS);
    assert.equal(points.reduce((sum, one) => sum + one, 0), 100);
    assert.equal(fitOf(BEST), 100);
    assert.equal(fitOf({ stack: 0, role: 0, level: 0, terms: 0 }), 0);
});

test('grade: each rating is worth its own points', () => {
    for (const name of ['stack', 'role', 'level', 'terms'] as const) {
        assert.equal(fitOf({ ...BEST, [name]: 0 }), 100 - RATING_POINTS[name]);
    }
});

test('grade: a rating out of the scale is brought back to it', () => {
    assert.equal(fitOf({ ...BEST, stack: 9 }), 100);
    assert.equal(fitOf({ ...BEST, stack: -3 }), 100 - RATING_POINTS.stack);
    assert.equal(MAX_RATING, 4);
});

test('grade: jobs as an AI would rate them', () => {
    for (const [why, ratings, conditions, score, verdict] of [
        ['all fits', {}, {}, 100, 'go'],
        ['pay unsaid', {}, { salary: '' }, 97, 'go'],
        ['pay in words', {}, { salary: 'Competitive' }, 97, 'go'],
        ['an agency', {}, { hirer: 'agency' }, 96, 'go'],
        ['an agency, pay unsaid', {}, { hirer: 'agency', salary: '' },
            93, 'go'],
        ['a tool is missing, terms unsaid', { stack: 3, terms: 2 },
            { salary: '' }, 78, 'go'],
        ['close, but by an agency', { stack: 3, terms: 2 },
            { hirer: 'agency' }, 77, 'maybe'],
        ['half the stack', { stack: 2, terms: 2 }, {}, 73, 'maybe'],
        ['another stack', { stack: 0, terms: 2 }, {}, 55, 'maybe'],
        ['another trade', { stack: 1, role: 0 }, {}, 44, 'no'],
        ['cannot be hired', {}, { eligible: 'no' }, 25, 'no'],
        ['cannot be hired, nor fits', { stack: 0, role: 0, level: 0 },
            { eligible: 'no' }, 20, 'no'],
        ['place unclear', {}, { eligible: 'unclear' }, 100, 'go'],
        ['only other countries named', {},
            { eligible: 'unclear', elsewhere: true }, 92, 'go'],
        ['only other countries named, terms and pay unsaid', { terms: 2 },
            { eligible: 'unclear', elsewhere: true, salary: '' }, 79, 'go'],
        ['only other countries named, a tool is missing',
            { stack: 3, terms: 2 },
            { eligible: 'unclear', elsewhere: true }, 73, 'maybe'],
        ['another country, but they do hire', {},
            { eligible: 'yes', elsewhere: true }, 100, 'go']
    ] as [string, Partial<Ratings>, Partial<Conditions>, number, string][]) {
        assert.deepEqual(graded(ratings, conditions), { score, verdict }, why);
    }
});

test('grade: the verdict and the score always agree, in every case', () => {
    for (const ratings of EVERY_RATING) {
        for (const conditions of EVERY_CONDITION) {
            const { score, verdict } = grade(ratings, conditions);
            const what = JSON.stringify({ ratings, conditions, score });
            assert.ok(Number.isInteger(score) && score >= 0 && score <= 100,
                what);
            const byScore = score >= GO_SCORE
                ? 'go'
                : score >= MAYBE_SCORE ? 'maybe' : 'no';
            assert.equal(verdict, byScore, what);
        }
    }
});

test('grade: who cannot be hired never passes the cap', () => {
    for (const ratings of EVERY_RATING) {
        const { score } = grade(ratings, { ...FINE, eligible: 'no' });
        assert.equal(score, Math.min(fitOf(ratings), NOT_ELIGIBLE_CAP));
    }
});

test('grade: a better rating never lowers the score', () => {
    for (const conditions of EVERY_CONDITION) {
        for (const ratings of EVERY_RATING) {
            const { score } = grade(ratings, conditions);
            for (const name of ['stack', 'role', 'level', 'terms'] as const) {
                const better = { ...ratings, [name]: ratings[name] + 1 };
                assert.ok(grade(better, conditions).score >= score,
                    JSON.stringify({ ratings, name, conditions }));
            }
        }
    }
});

test('grade: only naming other countries lowers the score, in order', () => {
    const fits = EVERY_RATING.filter(one => fitOf(one) >= MAYBE_SCORE);
    for (const ratings of fits) {
        const sure = grade(ratings, FINE).score;
        const { score } = grade(ratings, {
            ...FINE, eligible: 'unclear', elsewhere: true
        });
        assert.equal(score, Math.max(
            MAYBE_SCORE, sure - SCORE_PENALTIES.onlyNamesOtherCountries
        ));
    }
});

test('grade: no pay and an agency never raise the score', () => {
    for (const ratings of EVERY_RATING) {
        const { score } = grade(ratings, FINE);
        for (const worse of [{ salary: '' }, { hirer: 'agency' as const }]) {
            assert.ok(grade(ratings, { ...FINE, ...worse }).score <= score);
        }
    }
});
