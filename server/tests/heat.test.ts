import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heatOf, type Postable } from '#shared/scoring/heat.js';

const NOW = new Date('2026-12-15T12:00:00Z');

const heat = (changes: Partial<Postable>, opened = 0) => heatOf({
    title: 'Backend Engineer', description: 'We use Node.js.',
    source: 'greenhouse:acme', hirer: 'company',
    first_posted_on: '2026-12-14', posted_on: '2026-12-14',
    utc_created_on: '2026-12-15T10:00:00Z', reposts: 0, pool: false,
    ...changes
}, opened, NOW);

const posted = (day: string, changes: Partial<Postable> = {}) =>
    heat({ first_posted_on: day, posted_on: day, ...changes });

const codes = (changes: Partial<Postable>) =>
    heat(changes).why.map(({ code }) => code);

test('heat: the age settles the level, wherever it was posted', () => {
    for (const source of ['greenhouse:acme', 'remoteok', 'web']) {
        assert.equal(posted('2026-12-15', { source }).heat, 'hot');
        assert.equal(posted('2026-12-08', { source }).heat, 'hot');
        assert.equal(posted('2026-12-07', { source }).heat, 'warm');
        assert.equal(posted('2026-11-15', { source }).heat, 'warm');
        assert.equal(posted('2026-11-14', { source }).heat, 'cold');
    }
});

test('heat: what the text says is told, and moves nothing', () => {
    const text = 'Start immediately. You report directly to the CTO.';
    const { heat: level, why } = posted('2026-12-05', { description: text });
    assert.equal(level, 'warm');
    assert.deepEqual(why.map(({ code }) => code),
        ['still_hiring', 'starts_right_away', 'first_hire']);
    assert.equal(posted('2026-12-05', { hirer: 'agency' }).heat, 'warm');
});

test('heat: a renewed date does not make it new', () => {
    assert.equal(heat({ first_posted_on: '2026-10-25' }).heat, 'cold');
});

test('heat: with no date it is not called old, until it is', () => {
    const none = { first_posted_on: null, posted_on: null, source: 'web' };
    assert.deepEqual(heat(none),
        { heat: 'undated', why: [{ code: 'no_date_seen_today' }] });
    assert.equal(
        heat({ ...none, utc_created_on: '2026-12-01T10:00:00Z' }).heat,
        'undated');
    assert.equal(
        heat({ ...none, utc_created_on: '2026-11-01T10:00:00Z' }).heat,
        'cold');
});

test('heat: an old record on Lever does not tell when it went up', () => {
    const { heat: level, why } = posted('2025-01-01', { source: 'lever:acme' });
    assert.equal(level, 'undated');
    assert.deepEqual(why[0], { code: 'created_not_published' });
    assert.equal(posted('2026-12-14', { source: 'lever:acme' }).heat, 'hot');
});

test('heat: the date of a job site is doubted only when it is new', () => {
    assert.deepEqual(codes({ source: 'remoteok' }),
        ['first_week', 'date_of_the_board']);
    assert.deepEqual(codes({}), ['first_week']);
});

test('heat: ghost takes one sure sign or two hints, never age alone', () => {
    assert.equal(posted('2025-01-01').heat, 'cold');
    assert.equal(heat({ pool: true }).heat, 'ghost');
    assert.equal(heat({ title: 'Banco de talentos: Node' }).heat, 'ghost');
    const hint = { description: 'We are always hiring.' };
    assert.equal(heat(hint).heat, 'hot');
    assert.equal(heat({ ...hint, reposts: 2 }).heat, 'ghost');
    assert.equal(posted('2025-01-01', hint).heat, 'ghost');
});

test('heat: what looks like a scam is never shown as a good one', () => {
    assert.deepEqual(
        heat({ description: 'You must pay a registration fee.' }),
        { heat: 'ghost', why: [{ code: 'scam_asks_you_to_pay' }] });
});
