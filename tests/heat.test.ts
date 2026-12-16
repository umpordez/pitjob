import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heatOf, type Postable } from '../shared/heat.js';

const NOW = new Date('2026-12-15T12:00:00Z');

const heat = (
    changes: Partial<Postable>, home = ['latam']
) => heatOf({
    title: 'Backend Engineer', description: 'We use Node.js.',
    source: 'greenhouse:acme', regions: [], hirer: 'company',
    first_posted_on: '2026-12-14', posted_on: '2026-12-14',
    utc_created_on: '2026-12-15T10:00:00Z', reposts: 0, pool: false,
    ...changes
}, 0, home, NOW);

test('heat: new on the board of the company is hot', () => {
    const { heat: level, why } = heat({});
    assert.equal(level, 'hot');
    assert.deepEqual(why[0], { code: 'posted_days_ago', count: 1 });
});

test('heat: old is cold, and the renewed date does not hide it', () => {
    assert.equal(heat({ first_posted_on: '2026-10-25' }).heat, 'cold');
});

test('heat: the date of a feed is worth half', () => {
    const feed = { source: 'remoteok' };
    assert.equal(heat(feed).heat, 'warm');
    assert.equal(heat({ ...feed, regions: ['latam'] }).heat, 'hot');
});

test('heat: a region counts only for who lives there', () => {
    const job = { source: 'remoteok', regions: ['latam'] };
    assert.equal(heat(job, ['europe']).heat, 'warm');
    assert.equal(heat({ ...job, regions: ['europe'] }, ['europe']).heat, 'hot');
});

test('heat: an old record on Lever is not an old opening', () => {
    const old = { first_posted_on: '2025-01-01', posted_on: '2025-01-01' };
    assert.equal(heat({ ...old, source: 'lever:acme' }).heat, 'cold');
    assert.equal(heat(old).heat, 'ghost');
});

test('heat: ghost takes one sure sign or two hints', () => {
    assert.equal(heat({ pool: true }).heat, 'ghost');
    assert.equal(heat({ title: 'Banco de talentos: Node' }).heat, 'ghost');
    const hint = { description: 'We are always hiring.' };
    assert.notEqual(heat(hint).heat, 'ghost');
    assert.equal(heat({ ...hint, reposts: 2 }).heat, 'ghost');
});

test('heat: what looks like a scam is never hot', () => {
    const { heat: level, why } = heat({
        description: 'You must pay a registration fee.'
    });
    assert.equal(level, 'warm');
    assert.deepEqual(why[0], { code: 'scam_asks_you_to_pay' });
});
