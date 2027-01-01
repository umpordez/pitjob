import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns';
import { verify } from '#apps/jobhunter/verify.js';
import { checkLink } from '#core/crawler/page.js';
import { postingIn } from '#core/crawler/posting.js';
import { groupSites } from '#core/prompts/index.js';
import { pairSearches } from '#core/prompts/search-sites.js';

afterEach(() => mock.restoreAll());

test('sites: the good ones and the local ones, each searched once', () => {
    const groups = groupSites(
        ['ruzora.com', 'acme.breezy.hr', 'getonbrd.com'],
        ['getonbrd.com', 'linkedin.com', 'torre.ai']
    );
    assert.deepEqual(groups.slice(-2), [
        ['ruzora.com', 'getonbrd.com'], ['torre.ai']
    ]);
    assert.ok(groupSites([], []).every(sites => sites.length));
});

test('sites: every site gets other queries, and none is repeated', () => {
    const queries = ['a', 'b', 'c', 'd'];
    assert.deepEqual(pairSearches(['x', 'y'], ['a', 'b']), [
        'x: a', 'y: b', 'x: b', 'y: a'
    ]);
    const many = pairSearches(
        Array.from({ length: 10 }, (_, at) => `s${at}`), queries
    );
    assert.equal(many.length, 30);
    assert.equal(new Set(many).size, 30);
    assert.deepEqual(pairSearches(['x'], []), []);
});

const lead = (url: string) => ({
    external_id: url, url, title: 'Node', company: 'Acme', location: '',
    salary: '', description: '', posted_on: null
});

test('verify: a board is read once, and says what is open', async () => {
    const asked: string[] = [];
    mock.method(globalThis, 'fetch', async (url: string) => {
        asked.push(url);
        return Response.json({ jobs: [{
            id: 11, title: 'Node', content: 'Build it',
            absolute_url: 'https://job-boards.greenhouse.io/acme/jobs/11',
            location: { name: 'Remote' }, updated_at: '2026-12-30'
        }] });
    });
    const at = (id: number) =>
        lead(`https://job-boards.greenhouse.io/acme/jobs/${id}`);
    const { jobs, dropped, boards } = await verify(
        [at(11), at(12)], new AbortController().signal
    );
    assert.equal(asked.length, 1);
    assert.deepEqual(jobs.map(job => job.url), [at(11).url]);
    assert.equal(dropped, 1);
    assert.deepEqual(boards, ['greenhouse:acme']);
});

test('verify: a page that refuses programs gives the original, or nothing',
    async () => {
        const original = 'https://jobs.lever.co/acme/1';
        mock.method(globalThis, 'fetch', async (url: string) =>
            String(url).includes('api.lever.co/v0/postings/acme')
                ? Response.json([{
                    id: '1', text: 'Node', hostedUrl: original,
                    createdAt: Date.now()
                }])
                : new Response('', { status: 403 }));
        mock.method(dns.promises, 'lookup', async () => [
            { address: '93.184.216.34', family: 4 }
        ]);
        const refused = lead('https://refuses.com/jobs/1');
        const today = new Date().toISOString().slice(0, 10);
        const { jobs } = await verify([
            refused, { ...refused, title: 'Another' },
            { ...refused, title: 'Dated', posted_on: today }
        ], new AbortController().signal);
        assert.deepEqual(
            jobs.map(({ title, url }) => [title, url]).sort(),
            [['Dated', refused.url], ['Node', original]]
        );
    });

test('link: gone when it goes through the home page to another site',
    async () => {
        const next: Record<string, string> = {
            'https://old.com/job/1': '/',
            'https://old.com/': 'https://new.com/',
            'https://short.com/x/1': 'https://new.com/'
        };
        mock.method(globalThis, 'fetch', async (url: string) => next[url]
            ? new Response('', { status: 301, headers: { location: next[url] } })
            : new Response('<p>Welcome</p>'));
        mock.method(dns.promises, 'lookup', async () => [
            { address: '93.184.216.34', family: 4 }
        ]);
        assert.ok((await checkLink('https://old.com/job/1')).gone);
        assert.ok(!(await checkLink('https://short.com/x/1')).gone);
    });

test('posting: a line break inside the JSON of a page is read', () => {
    const text = 'Build the API. '.repeat(40);
    assert.match(postingIn('<script type="application/ld+json">'
        + `{"@type": "JobPosting", "description": "First\n\t${text}"}</script>`
    ), /^First\s+Build the API/);
});
