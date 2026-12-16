import assert from 'node:assert/strict';
import { test } from 'node:test';
import { postingIn } from '../server/core/posting.js';
import { toText } from '../server/core/sources/text.js';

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
