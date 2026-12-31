import assert from 'node:assert/strict';
import { test } from 'node:test';
import { datesIn, postedIn, postingIn, saysClosed } from '#core/crawler/posting.js';
import { toText } from '#core/crawler/text.js';

const LONG = 'Build the API in Node.js. '.repeat(30).trim();
const MENU = '<header><ul><li><svg></svg></li><li>Sign in</li></ul></header>';

const page = (body: string) =>
    `<html><body>${MENU}${body}<footer>Privacy</footer></body></html>`;

test('posting: marked as JSON for search engines', () => {
    const json = JSON.stringify({
        '@graph': [{ '@type': 'JobPosting', description: `<p>${LONG}</p>` }]
    });
    assert.equal(postingIn(page(
        `<script type="application/ld+json">${json}</script><p>Other jobs</p>`
    )), LONG);
});

test('posting: the day it went up, only when the page marks it', () => {
    const dated = (datePosted: unknown) => postedIn(page(
        `<script type="application/ld+json">${JSON.stringify({
            '@type': 'JobPosting', description: LONG, datePosted
        })}</script>`
    ));
    assert.equal(dated('2025-04-02T13:09:59.000Z'), '2025-04-02');
    assert.equal(dated('2999-01-01'), null);
    assert.equal(dated('yesterday'), null);
    assert.equal(dated(undefined), null);
    assert.equal(postedIn(page('Posted 2025-04-02')), null);
});

test('posting: the last day, unless the site made it up', () => {
    const until = (validThrough: string) => datesIn(page(
        `<script type="application/ld&#x2B;json">${JSON.stringify({
            '@type': 'JobPosting', description: LONG,
            datePosted: '2026-07-22', validThrough
        })}</script>`
    )).apply_by;
    assert.equal(until('2026-10-31'), '2026-10-31');
    assert.equal(until('2026-10-31T23:59:59-03:00'), '2026-10-31');
    assert.equal(until('2026-10-31T14:02:58.186592+00:00'), null);
    assert.equal(until('2026-08-21'), null);
    assert.equal(until('2026-07-01'), null);
    assert.equal(until('2999-01-01'), null);
    assert.equal(until('soon'), null);
});

test('posting: dates marked in the page itself, when there is one job', () => {
    const day = '<meta itemprop="datePosted" content="2026-11-05T20:33:43Z">';
    const other = '<meta itemprop="datePosted" content="2026-11-06">';
    assert.equal(postedIn(page(day)), '2026-11-05');
    assert.equal(postedIn(page(day + other)), null);
});

test('posting: marked in the page, with elements inside', () => {
    assert.equal(postingIn(page(
        `<div itemprop="description"><div>Role</div><p>${LONG}</p></div>`
        + '<div>Report this job</div>'
    )), `Role\n\n${LONG}`);
});

test('posting: not marked, so all but menus and footer', () => {
    assert.equal(postingIn(page(`<p>${LONG}</p>`)), LONG);
});

test('text: no empty list marks, no pieces of attributes', () => {
    assert.equal(toText(
        '<ul><li><img></li><li> <a title="a > b" href="/x">Jobs</a></li></ul>'
    ), '- Jobs');
});

test('posting: a page that opens and says the job is closed', () => {
    for (const said of [
        '<strong>Closed job<!-- -->.</strong> No longer accepting applications.',
        'The job listing has expired.',
        '<button disabled>Sorry, this job has expired</button>',
        'This position is no longer active',
        'Sorry this vacancy is no longer available',
        'The job listing no longer exists.',
        'Esta vaga foi encerrada',
        'Esta oferta ya no está disponible'
    ]) {
        assert.ok(saysClosed(page(`<p>${said}</p><p>${LONG}</p>`)), said);
    }
    for (const said of [
        'Report this job: the job is expired',
        'Job expired or something else is wrong with this job?',
        'We keep your data until the position has been filled.',
        'If this job is no longer available, we will tell you.',
        'Having just closed a round, we are hiring',
        '<script>const text = "This job has expired";</script>'
    ]) {
        assert.ok(!saysClosed(page(`<p>${said}</p><p>${LONG}</p>`)), said);
    }
});
