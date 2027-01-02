import { setTimeout as sleep } from 'node:timers/promises';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { z } from 'zod';
import { ApiApp } from '#apps/api/app.js';
import { morningOf } from '#apps/jobhunter/hunter.js';
import { HuntModel } from '#core/models/hunts.js';
import { JobhunterApp } from '#apps/jobhunter/app.js';
import { makeMcp } from '#apps/mcp/app.js';
import { listen } from '#apps/shared/http-app.js';
import type { Ai, Question } from '#core/ai/index.js';
import { openDatabase, lockJobhunter } from '#core/db.js';
import { HttpError } from '#core/errors.js';
import { JobhunterClient } from '#core/jobhunter-client.js';
import { SettingsModel } from '#core/models/settings.js';
import { JobModel } from '#core/models/jobs.js';
import { ProfileModel } from '#core/models/profile.js';
import {
    interviewFileName, fileText, makeInterview, toInterview
} from '#core/sayk/interview.js';
import { makeCommands } from '#core/ai/commands/index.js';
import { makeTraining, toTraining } from '#core/sayk/training.js';
import { TRAINING_EXAMPLE } from '#core/prompts/index.js';
import { TRAINING_PARTS } from '#shared/sayk.js';
import {
    MAX_INTERVIEW_CHARS, interviewFile, trainingFile
} from '#core/sayk/file.js';
import { auditTo } from '#core/audit.js';
import { AiEngine } from '#core/ai/engines/base-engine.js';
import { runTogether, withoutKey } from '#core/util.js';
import { askingAs, request } from '#core/crawler/request.js';
import type { AuditRow } from '#shared/audit.js';
import { connected, told } from './mcp-client.js';

const DATABASE = process.env.TEST_DATABASE_URL
    ?? 'postgres://localhost/pitjob_test';

let db: Knex;
let server: http.Server;
let hunterServer: http.Server;

before(async () => {
    db = await openDatabase(DATABASE);
    for (const table of ['jobs', 'hunts', 'profile', 'settings']) {
        await db(table).delete();
    }
    hunterServer = http.createServer(new JobhunterApp(db).toExpress());
    const { id } = await new SettingsModel(db).get();
    const jobhunter = new JobhunterClient(await listen(hunterServer, 0), id);
    server = http.createServer(new ApiApp(db, jobhunter).toExpress());
    await listen(server, 0);
});

after(async () => {
    server?.close();
    hunterServer?.close();
    await db?.destroy();
});

async function call(method: string, path: string, body?: object) {
    const { port } = server.address() as AddressInfo;
    const response = await fetch(`http://localhost:${port}/api/${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body)
    });
    return { status: response.status, data: await response.json() };
}

const FOUND = {
    external_id: '1',
    url: 'https://example.com/jobs/1',
    title: 'Senior Node Engineer',
    company: 'Acme',
    location: 'Remote, LATAM',
    salary: '',
    description: 'Node.js and PostgreSQL, 100% remote',
    posted_on: '2026-12-01'
};

test('a job goes from found to applied', async () => {
    const jobs = new JobModel(db);
    assert.equal(await jobs.addFound('remotive', [FOUND]), 1);
    assert.equal(await jobs.addFound('remotive', [FOUND]), 0);
    assert.equal(await jobs.addFound('himalayas', [
        { ...FOUND, external_id: 'x', url: 'https://other.example/9' }
    ]), 0);

    const list = await call('GET', 'jobs?search=postgresql');
    assert.equal(list.data.total, 1);
    assert.equal(list.data.counts.new, 1);
    assert.equal(list.data.rows[0].description, '');
    assert.deepEqual(list.data.sources, [{ value: 'remotive', count: 1 }]);
    const { id } = list.data.rows[0];

    const one = await call('GET', `jobs/${id}`);
    assert.equal(one.data.job.description, FOUND.description);
    assert.equal(one.data.job.posted_on, FOUND.posted_on);

    const changed = await call('PATCH', `jobs/${id}`, {
        status: 'applied',
        applied_on: '2026-12-15',
        favorite: true,
        tags: ['Node', 'node', ' latam ']
    });
    assert.deepEqual(changed.data.job.tags, ['node', 'latam']);

    const tagged = await call('GET', 'jobs?tag=latam&favorite=true');
    assert.equal(tagged.data.total, 1);
    assert.equal(tagged.data.counts.applied, 1);
    assert.deepEqual(tagged.data.tags[0], { value: 'latam', count: 1 });
    assert.equal((await call('GET', 'jobs?minScore=50')).data.total, 0);

    const saved = await jobs.saveScore(changed.data.job, {
        score: 140, verdict: 'go', summary: 'Fits',
        company: '', tldr: { company: 'Makes maps', work: 'Build the API' },
        pros: ['Node'],
        cons: [], tags: ['node', 'contract'], salary: '$90k', location: 'US'
    });
    assert.equal(saved.score, 100);
    assert.equal(saved.tldr?.company, 'Makes maps');
    assert.deepEqual(saved.tags, ['node', 'latam', 'contract']);
    assert.equal(saved.location, FOUND.location);
    assert.equal(saved.salary, '$90k');
    assert.equal((await call('GET', 'jobs?minScore=50')).data.total, 1);

    assert.equal((await call('DELETE', `jobs/${id}`)).status, 200);
    assert.equal((await call('GET', `jobs/${id}`)).status, 404);
});

test('a job typed in by hand is a favorite in the inbox', async () => {
    const { status, data } = await call('POST', 'jobs', {
        title: 'Backend Engineer', company: 'Beta', url: '', description: ''
    });
    assert.equal(status, 201);
    assert.equal(data.job.status, 'new');
    assert.equal(data.job.favorite, true);
    assert.equal(data.job.source, 'manual');

    for (const body of [{ title: ' ' }, { title: 'x', url: 'ftp://x' }]) {
        const bad = await call('POST', 'jobs', body);
        assert.equal(bad.status, 400);
        assert.equal(bad.data.code, 'invalid');
    }
});

test('the profile keeps its lists', async () => {
    const empty = await call('GET', 'profile');
    assert.deepEqual(empty.data.profile.titles, []);

    const { data } = await call('PATCH', 'profile', {
        headline: 'Senior Software Engineer',
        titles: ['Backend Engineer', 'Backend Engineer'],
        skills: ['Node.js']
    });
    assert.deepEqual(data.profile.titles, ['Backend Engineer']);
    assert.deepEqual(data.profile.skills, ['Node.js']);
});

test('keys go in and never come out', async () => {
    const { data } = await call('PATCH', 'settings', {
        provider: 'deepseek', deepseek_key: 'sk-secret', sources: ['remotive'],
        locale: 'pt-BR'
    });
    assert.equal(data.settings.locale, 'pt-BR');
    assert.equal(data.settings.has_key.deepseek, true);
    assert.equal(data.settings.has_key.openai, false);
    assert.deepEqual(data.settings.sources, ['remotive']);
    assert.ok(data.settings.all_sources.length > 3);
    assert.ok(!JSON.stringify(data).includes('sk-secret'));

    const read = await call('GET', 'settings');
    assert.ok(!JSON.stringify(read.data).includes('sk-secret'));
});

test('without an AI, what needs one says so', async () => {
    await call('PATCH', 'settings', { provider: 'none' });
    const { status, data } = await call('POST', 'settings/test', {});
    assert.equal(status, 409);
    assert.equal(data.code, 'noAi');
});

test('a search needs a profile, and there is one at a time', async () => {
    await db('profile').delete();
    const none = await call('POST', 'hunts', {});
    assert.equal(none.data.code, 'noProfile');

    await call('PATCH', 'profile', { titles: ['Backend Engineer'] });
    const quiet = { sources: false, web: false, score: false };
    const first = await call('POST', 'hunts', quiet);
    assert.equal(first.status, 201);
    const { id } = first.data.hunt;

    for (let tries = 0; tries < 50; tries++) {
        const { data } = await call('GET', `hunts/${id}`);
        if (data.hunt.status !== 'running') {
            assert.equal(data.hunt.status, 'done');
            break;
        }
        await new Promise(wait => setTimeout(wait, 50));
    }
    const list = await call('GET', 'hunts');
    assert.equal(list.data.running, false);
    assert.equal(list.data.rows[0].id, id);
});

test('only answers to localhost', async () => {
    const { port } = server.address() as AddressInfo;
    const status = await new Promise(done => http.get({
        port, host: '127.0.0.1', path: '/api/jobs',
        headers: { host: 'evil.example' }
    }, res => done(res.resume().statusCode)));
    assert.equal(status, 403);
});

test('seen: what left the board is closed, what came back is a repost',
    async () => {
        const jobs = new JobModel(db);
        const make = (id: string, title: string, posted_on: string) => ({
            external_id: id, url: `https://example.com/seen/${id}`, title,
            company: 'Seen Inc', location: '', salary: '', description: '',
            posted_on
        });
        const board = 'greenhouse:seen';
        const stays = make('1', 'Backend Engineer', '2026-10-01');
        const leaves = make('2', 'Frontend Engineer', '2026-10-01');
        await jobs.addFound(board, [stays, leaves]);
        const read = async (title: string) =>
            db('jobs').where({ company: 'Seen Inc', title }).first();

        await jobs.markSeen(board, [], true);
        assert.equal((await read('Frontend Engineer')).utc_closed_on, null);

        await jobs.markSeen(board, [
            make('3', 'Backend Engineer', '2026-11-20')
        ], true);
        const again = await read('Backend Engineer');
        assert.equal(again.reposts, 1);
        assert.equal(again.external_id, '3');
        assert.equal(again.utc_closed_on, null);
        assert.equal(again.posted_on, '2026-11-20');
        assert.equal(again.first_posted_on, '2026-10-01');
        assert.equal((await read('Frontend Engineer')).utc_closed_on, null);
        await db('jobs').where({ external_id: '2' }).update({
            utc_missing_on: db.raw("now() - interval '13 hours'")
        });
        await jobs.markSeen(board, [
            make('3', 'Backend Engineer', '2026-11-20')
        ], true);
        assert.ok((await read('Frontend Engineer')).utc_closed_on);

        await jobs.markSeen(board, [leaves], false);
        assert.equal((await read('Frontend Engineer')).utc_closed_on, null);
        assert.equal((await read('Backend Engineer')).utc_closed_on, null);
    });

test('the deadline is read, and follows what the board says', async () => {
    const jobs = new JobModel(db);
    const board = 'greenhouse:deadline';
    const make = (description: string, apply_by: string | null = null) => ({
        external_id: 'd1', url: 'https://example.com/deadline/1',
        title: 'Deadline Engineer', company: 'Late Inc', location: '',
        salary: '', posted_on: '2026-12-10', description, apply_by
    });
    const read = async () => (await db('jobs')
        .where({ source: board }).first()).apply_by;

    await jobs.addFound(board, [make('Apply by December 20, 2026.')]);
    assert.equal(await read(), '2026-12-20');
    await jobs.markSeen(board, [make('Apply by January 9, 2027.')], true);
    assert.equal(await read(), '2027-01-09');
    await jobs.markSeen(board, [make('Apply by January 9.', '2027-02-01')], true);
    assert.equal(await read(), '2027-02-01');
    await jobs.markSeen(board, [make('Open until filled.')], true);
    assert.equal(await read(), null);

    await db('jobs').where({ source: board }).update({
        description: 'Apply by December 28, 2026.', utc_facts_on: null
    });
    await jobs.fillFacts((await new ProfileModel(db).get()).known);
    assert.equal(await read(), '2026-12-28');
});

test('a list gives new jobs their heat, and leaves facets out if asked', async () => {
    const [{ id }] = await db('jobs').insert({
        source: 'web', external_id: 'cold-1', title: 'Heatless', tags: '["x"]'
    }).returning('id');
    const pages = await Promise.all([1, 2, 3].map(() =>
        call('GET', 'jobs?search=Heatless&facets=false')));
    for (const { data } of pages) {
        assert.ok(data.rows[0].heat);
        assert.deepEqual(data.tags, []);
    }
    const { data } = await call('GET', 'jobs?search=nothing-like-it');
    assert.equal(data.total, 0);
    assert.ok(data.tags.some((tag: { value: string }) => tag.value === 'x'));
    await db('jobs').where({ id }).delete();
});

test('a good job in its first week comes before a better old one', async () => {
    const ago = (days: number) =>
        new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    await db('jobs').insert([
        ['Old best', 85, 'go', 20],
        ['Fresh good', 80, 'go', 2],
        ['Fresh better', 84, 'go', 3],
        ['Fresh weak', 70, 'maybe', 1]
    ].map(([title, score, verdict, days]) => ({
        source: 'web', external_id: title, company: 'Freshco',
        title, score, verdict,
        posted_on: ago(Number(days)), first_posted_on: ago(Number(days))
    })));
    const titles = async (query: string) =>
        (await call('GET', `jobs?search=Freshco&${query}`)).data.rows
            .map((job: { title: string }) => job.title);
    assert.deepEqual(await titles('sort=score'),
        ['Fresh better', 'Fresh good', 'Old best', 'Fresh weak']);
    await db('jobs').where({ company: 'Freshco' })
        .update({ status: 'applied' });
    assert.deepEqual(await titles('sort=score'),
        ['Old best', 'Fresh better', 'Fresh good', 'Fresh weak']);
    await db('jobs').where({ company: 'Freshco' }).delete();
});

test('newest or oldest first, the jobs with no date are at the end', async () => {
    await db('jobs').insert([
        { title: 'No date' },
        { title: 'Older', posted_on: '2026-10-01' },
        { title: 'Newer', posted_on: '2026-12-01' }
    ].map(one => ({
        source: 'web', external_id: `dated ${one.title}`,
        company: 'Datedco', ...one
    })));
    const titles = async (sort: string) =>
        (await call('GET', `jobs?search=Datedco&sort=${sort}`)).data.rows
            .map((job: { title: string }) => job.title);
    assert.deepEqual(await titles('newest'), ['Newer', 'Older', 'No date']);
    assert.deepEqual(await titles('oldest'), ['Older', 'Newer', 'No date']);
    await db('jobs').where({ company: 'Datedco' }).delete();
});

test('the likely job comes before the ones with something against', async () => {
    const good = {
        source: 'web', company: 'Likely', score: 85, verdict: 'go',
        eligible: 'yes', heat: 'warm', posted_on: new Date(
            Date.now() - 15 * 86_400_000
        ).toISOString().slice(0, 10)
    };
    const lacks = (has: string) =>
        JSON.stringify([{ text: 'Go', has, must: true }]);
    await db('jobs').insert([
        { title: 'Applied there', company: 'Ltd (Likely Too)', score: 95 },
        { title: 'Lacks one', score: 88, requirements: lacks('no') },
        { title: 'Unclear place', score: 87, eligible: 'unclear' },
        { title: 'Nothing against' },
        { title: 'Sent', company: 'likely too ', status: 'applied',
            applied_on: '2026-12-01', score: 60 }
    ].map(one => ({ ...good, external_id: `likely ${one.title}`, ...one })));
    const { data } = await call('GET', 'jobs?search=Likely&sort=score');
    assert.deepEqual(data.rows.map((job: { title: string }) => job.title), [
        'Nothing against', 'Lacks one', 'Unclear place', 'Applied there',
        'Sent'
    ]);
    await db('jobs').whereILike('company', 'likely%').delete();
});

test('an agency that posts in bulk loses points, once', async () => {
    const { cutBulk } = await import('#core/scoring/score-jobs.js');
    const rows = (company: string, count: number, hirer: string) =>
        Array.from({ length: count }, (_, at) => ({
            source: 'web', external_id: `${company}-${at}`, company, hirer,
            title: `Role ${at}`, score: at ? 100 : 82, verdict: 'go'
        }));
    await db('jobs').insert([
        ...rows('Bulkers', 40, 'agency'), ...rows('Smallers', 5, 'agency'),
        ...rows('Bigmaker', 40, 'company')
    ]);
    const jobs = new JobModel(db);
    assert.equal((await cutBulk(jobs)).length, 40);
    assert.equal((await cutBulk(jobs)).length, 0);
    const of = async (company: string) => db('jobs').where({ company })
        .orderBy('score').select('score', 'verdict');
    const bulk = await of('Bulkers');
    assert.deepEqual(bulk[0], { score: 64, verdict: 'maybe' });
    assert.deepEqual(bulk[1], { score: 82, verdict: 'go' });
    const keep = (kept_agencies: string[]) =>
        call('PATCH', 'settings', { kept_agencies });
    assert.equal((await keep(['Bulkers'])).status, 200);
    assert.deepEqual((await of('Bulkers')).map(({ score }) => score),
        [82, ...Array.from({ length: 39 }, () => 100)]);
    assert.equal((await of('Bulkers'))[0].verdict, 'go');
    assert.equal((await cutBulk(jobs)).length, 0);
    assert.deepEqual(
        (await call('GET', 'settings/agencies')).data.agencies,
        [{ name: 'bulkers', label: 'Bulkers', jobs: 40, kept: true }]
    );
    await keep([]);
    assert.deepEqual(await of('Bulkers'), bulk);
    assert.equal((await of('Smallers'))[0].score, 82);
    assert.equal((await of('Bigmaker'))[0].score, 82);
    await db('jobs').whereIn('company', ['Bulkers', 'Smallers', 'Bigmaker'])
        .delete();
});

test('the profile keeps a video, only from the web', async () => {
    const video = 'https://www.loom.com/share/abc';
    const { data } = await call('PATCH', 'profile', { video });
    assert.equal(data.profile.video, video);
    const bad = await call('PATCH', 'profile', { video: 'javascript:alert(1)' });
    assert.equal(bad.status, 400);
    await call('PATCH', 'profile', { video: '' });
});

test('the search of the morning runs once a day, from six on', async () => {
    const at = (hour: number) => new Date(2026, 11, 30, hour, 30);
    assert.equal(morningOf(at(5)), null);
    assert.equal(morningOf(at(9))?.getHours(), 6);
    const hunts = new HuntModel(db);
    const since = new Date(Date.now() - 60_000);
    const { id: sites } = await hunts.create(false);
    assert.equal(await hunts.wentToWeb(since), false);
    const { id: web } = await hunts.create(true);
    assert.equal(await hunts.wentToWeb(since), true);
    await db('hunts').whereIn('id', [sites, web]).delete();
});

test('the list of searches has the last line of each log', async () => {
    const line = (text: string) => ({ at: '', level: 'info', text });
    const [{ id }] = await db('hunts').insert({
        status: 'done', log: JSON.stringify([line('one'), line('two')])
    }).returning('id');
    const { data } = await call('GET', 'hunts');
    const hunt = data.rows.find((one: { id: string }) => one.id === id);
    assert.deepEqual(hunt.log, [line('two')]);
    assert.equal((await call('GET', `hunts/${id}`)).data.hunt.log.length, 2);
    await db('hunts').where({ id }).delete();
});

test('settings: a key is saved only after it was checked', async () => {
    await call('PATCH', 'settings', { provider: 'none', custom_url: '' });
    const custom = {
        provider: 'custom', custom_url: 'http://127.0.0.1:9/v1', use: true
    };
    const failed = await call('POST', 'settings/connect', custom);
    assert.equal(failed.status, 502);
    const { data } = await call('GET', 'settings');
    assert.equal(data.settings.custom_url, '');

    const kept = await call(
        'POST', 'settings/connect', { ...custom, unchecked: true }
    );
    assert.equal(kept.data.settings.custom_url, custom.custom_url);
    assert.equal(kept.data.settings.provider, 'none');
    await call('PATCH', 'settings', { custom_url: '' });
});

test('settings: what each site brought', async () => {
    await db('jobs').insert([
        { source: 'lever:acme', external_id: 's1', verdict: 'go' },
        { source: 'lever:acme', external_id: 's2', verdict: 'no' }
    ].map(job => ({
        ...job, title: 'x', company: 'x',
        url: `https://example.com/${job.external_id}`
    })));
    await db('hunts').insert({
        sources: JSON.stringify([
            { id: 'lever:gone', read: 0, kept: 0, error: 'timeout' }
        ])
    });
    const { data } = await call('GET', 'settings/sources');
    const of = (id: string) => data.sources.find(
        (source: { id: string }) => source.id === id);
    assert.deepEqual(of('lever:acme'),
        {
            id: 'lever:acme', jobs: 2, scored: 2, good: 1, maybe: 0,
            error: ''
        });
    assert.deepEqual(of('lever:gone'),
        {
            id: 'lever:gone', jobs: 0, scored: 0, good: 0, maybe: 0,
            error: 'timeout'
        });
});

test('the inbox comes in piles, by what the AI said', async () => {
    const { data } = await call(
        'GET', 'jobs?status=new&pile=go&search=x&page=1&limit=50'
    );
    assert.ok(data.rows.length > 0);
    assert.ok(data.rows.every(
        (job: { verdict: string }) => job.verdict === 'go'));
    assert.equal(data.piles.go, data.total);
    assert.ok(data.piles.no > 0);
    const unread = await call(
        'GET', 'jobs?status=new&pile=unread&page=1&limit=50'
    );
    assert.ok(unread.data.rows.every(
        (job: { verdict: string | null }) => job.verdict === null));
});

test('companies to look the board of: good jobs from other sites', async () => {
    const jobs = new JobModel(db);
    const row = (id: string, more: object) => ({
        source: 'remotive', external_id: id, title: `Role ${id}`,
        url: `https://example.com/${id}`, ...more
    });
    await db('jobs').insert([
        row('b1', { company: 'Best Co', verdict: 'go', score: 99 }),
        row('b2', {
            company: 'Best Co', verdict: 'maybe', score: 60,
            board: 'ashby:best'
        }),
        row('b3', { company: 'Bad Co', verdict: 'no', score: 10 }),
        row('b4', {
            company: 'Read Co', verdict: 'go', score: 98,
            source: 'lever:read'
        })
    ]);
    const found = await jobs.withoutBoard(50);
    assert.equal(found[0].company, 'Best Co');
    assert.equal(found[0].board, 'ashby:best');
    assert.deepEqual(found[0].titles.sort(), ['Role b1', 'Role b2']);
    const names = found.map(({ company }) => company);
    assert.ok(!names.includes('Bad Co') && !names.includes('Read Co'));

    await jobs.saveBoardCheck('Best Co');
    assert.ok(!(await jobs.withoutBoard(50)).some(
        ({ company }) => company === 'Best Co'));
});

test('a low match is not sent to the AI, an unknown one is', async () => {
    const jobs = new JobModel(db);
    await db('jobs').insert([30, 80, null].map(match => ({
        source: 'remotive', external_id: `m${match}`, match,
        title: `m${match}`, url: `https://example.com/m${match}`
    })));
    const titles = (await jobs.unscored(500, 60)).map(job => job.title);
    assert.ok(titles.includes('m80') && titles.includes('mnull'));
    assert.ok(!titles.includes('m30'));
    assert.ok((await jobs.unscored(500)).some(job => job.title === 'm30'));
});

test('a job says when they applied to the same company', async () => {
    const [first, second] = await db('jobs').insert([
        { external_id: 'o1', company: 'Oowl Technology', status: 'applied',
            applied_on: '2026-12-15' },
        { external_id: 'o2', company: 'Oowl', status: 'new' }
    ].map(job => ({
        ...job, source: 'remotive', title: `Role ${job.external_id}`,
        url: `https://example.com/${job.external_id}`
    }))).returning('id');
    const { data } = await call('GET', `jobs/${second.id}`);
    assert.deepEqual(data.applied, [{
        id: first.id, title: 'Role o1', status: 'applied',
        applied_on: '2026-12-15'
    }]);
    assert.deepEqual(
        (await call('GET', `jobs/${first.id}`)).data.applied, []);
});

test('each text of the application is kept on its own', async () => {
    const { data } = await call('POST', 'jobs', { title: 'Backend' });
    const path = `jobs/${data.job.id}`;
    await call('PATCH', path, { kit: { cover: 'Hello' } });
    await call('PATCH', path, { kit: { why: 'Because' } });
    const { data: saved } = await call('GET', path);
    assert.deepEqual(saved.job.kit, { cover: 'Hello', why: 'Because' });

    const wrong = await call('PATCH', path, { kit: { other: 'x' } });
    assert.equal(wrong.status, 400);
});

test('a resume from a site: linkedin is refused, with a way out', async () => {
    const { status, data } = await call('POST', 'profile/from-url', {
        url: 'www.linkedin.com/in/someone'
    });
    assert.equal(status, 422);
    assert.equal(data.code, 'linkedIn');
});

test('the search key goes in and never comes out', async () => {
    const { data } = await call('PATCH', 'settings', {
        provider: 'custom', custom_url: 'http://localhost:11434/v1',
        model: 'm', search_key: 'tvly-secret'
    });
    assert.equal(data.settings.can_search, true);
    assert.equal(data.settings.has_search_key, true);
    assert.ok(!JSON.stringify(data).includes('tvly-secret'));
});

test('the site works with the jobhunter off, and says so', async () => {
    const { id } = await new SettingsModel(db).get();
    const alone = http.createServer(
        new ApiApp(db, new JobhunterClient(1, id)).toExpress()
    );
    const url = `http://127.0.0.1:${await listen(alone, 0)}/api/hunts`;
    try {
        const list = await (await fetch(url)).json();
        assert.equal(list.ok, true);
        assert.equal(list.up, false);
        assert.equal(list.running, false);
        const started = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}'
        });
        assert.equal(started.status, 503);
        assert.equal((await started.json()).code, 'hunterDown');
    } finally {
        alone.close();
        alone.closeAllConnections();
    }
});

test('what an AI app is told to run opens the database of the site',
    async () => {
        const { id } = await new SettingsModel(db).get();
        const other = http.createServer(
            new ApiApp(db, new JobhunterClient(1, id), DATABASE).toExpress()
        );
        const url = `http://127.0.0.1:${await listen(other, 0)}/api/mcp`;
        try {
            const { mcp } = await (await fetch(url)).json();
            assert.deepEqual(mcp.args.slice(-3), ['mcp', '--db', DATABASE]);
        } finally {
            other.close();
            other.closeAllConnections();
        }
    });

test('a search never goes to the jobhunter of another database', async () => {
    const { port } = hunterServer.address() as AddressInfo;
    const other = new JobhunterClient(port, crypto.randomUUID());
    assert.equal(await other.healthIfUp(), null);
    await assert.rejects(
        other.start({ sources: true, web: false, score: false }),
        /another database/
    );
});

test('a database has one jobhunter at a time', async () => {
    const fail = (err: Error) => {
        throw err;
    };
    const first = await lockJobhunter(DATABASE, fail);
    assert.equal(await lockJobhunter(DATABASE, fail), null);
    await first?.end();
    const next = await lockJobhunter(DATABASE, fail);
    assert.ok(next);
    await next.end();
});

test('a client counts only when the posting names it', async () => {
    const jobs = new JobModel(db);
    const { data } = await call('POST', 'jobs', {
        title: 'Client test', company: 'Staffing Co',
        description: 'Our client Acme Robots (acmerobots.io) needs you.'
    });
    const tldr = { company: 'Robots.', work: 'Robots.' };
    const made = await jobs.saveTldr(data.job, tldr, '', 'Initech');
    assert.equal(made.client, null);
    const said = await jobs.saveTldr(data.job, tldr, '', 'Acme Robots');
    assert.deepEqual(said.client, {
        name: 'Acme Robots', site: 'https://acmerobots.io', how: 'said',
        why: ''
    });
    const again = await jobs.saveTldr(said, tldr, '', 'Staffing');
    assert.equal(again.client?.name, 'Acme Robots');
    await call('DELETE', `jobs/${data.job.id}`);
});

test('a page that sends to a paid site counts as one', async () => {
    const jobs = new JobModel(db);
    const pages = [
        ['resold', 'Country Peru\n\nJobleads Aggregator\n\nApply'],
        ['named', 'We sell software to JobLeads and others.']
    ].map(([name, description = '']) => ({
        ...FOUND, external_id: `https://freehire.me/jobs/${name}`,
        url: `https://freehire.me/jobs/${name}`, title: `Engineer ${name}`,
        company: `Co ${name}`, description
    }));
    await jobs.addFound('web', pages);
    const paid = await jobs.paid();
    assert.deepEqual(paid.map(({ url }) => url), [pages[0]?.url]);
    for (const { url } of pages) {
        const job = await jobs.findByUrl(url);
        await call('DELETE', `jobs/${job?.id}`);
    }
});

test('a page of freehire is the same job as its link', async () => {
    const jobs = new JobModel(db);
    const add = (source: string, url: string, company: string) =>
        jobs.addFound(source, [{
            ...FOUND, external_id: url, url, company, title: 'Same Dev'
        }]);
    const page = 'https://freehire.me/jobs/same-dev-1';
    const link = 'https://freehire.me/api/v1/go/same-dev-1?src=web';
    assert.equal(await add('web', page, 'Twin (also Other)'), 1);
    assert.equal(await add('freehire', link, 'Twin'), 0);
    await db('jobs').where({ url: page }).delete();
});

test('a job on a paid site moves to its original', async () => {
    const jobs = new JobModel(db);
    const url = 'https://hiddenjobs.dev/company/paidco/jobs/engineer-1/';
    const original = 'https://jobs.lever.co/paidco/1';
    await jobs.addFound('web', [{
        ...FOUND, external_id: url, url, title: 'Paid Engineer',
        company: 'Paidco'
    }]);
    const [paid] = await jobs.paid();
    assert.ok(paid);
    assert.equal(paid.url, url);
    const isWaiting = async (): Promise<boolean> =>
        (await jobs.unscored(500)).some(job => job.id === paid.id);
    assert.equal(await isWaiting(), false);
    await jobs.moveTo(paid, {
        ...FOUND, url: original, description: 'The whole text', location: ''
    });
    assert.equal(await isWaiting(), true);
    assert.deepEqual(await jobs.paid(), []);
    const moved = await jobs.findByUrl(original);
    assert.equal(moved?.id, paid.id);
    assert.equal(moved?.description, 'The whole text');
    assert.equal(moved?.location, FOUND.location);
    await jobs.remove(paid.id);
});

test('jobs with no company are not taken for one another', async () => {
    const jobs = new JobModel(db);
    const make = (id: string, title: string, company = '') => ({
        ...FOUND, external_id: id, title, company,
        url: `https://example.com/nameless/${id}`
    });
    assert.equal(await jobs.addFound('github-br', [
        make('a', 'Pessoa Desenvolvedora Backend'),
        make('b', 'Pessoa Desenvolvedora Backend')
    ]), 2);
    assert.equal(await jobs.addFound('remoteok', [
        make('c', 'バックエンドエンジニア', 'Sakura'),
        make('d', 'フロントエンドエンジニア', 'Sakura')
    ]), 2);
    assert.equal(await jobs.addFound('himalayas', [
        make('e', 'バックエンドエンジニア', 'Sakura')
    ]), 0);
});

test('seen: two jobs of one name gone and one back is one repost',
    async () => {
        const jobs = new JobModel(db);
        const board = 'greenhouse:twins';
        const make = (id: string, title: string) => ({
            ...FOUND, external_id: id, title, company: 'Twins',
            url: `https://example.com/twins/${id}`
        });
        await jobs.addFound(board, [
            make('1', 'Engineer'), make('2', 'Engineer II')
        ]);
        await db('jobs').where({ source: board })
            .update({ title: 'Engineer' });

        await jobs.markSeen(board, [make('3', 'Engineer')], true);
        const saved: string[] = await db('jobs').where({ source: board })
            .pluck('external_id');
        assert.equal(saved.length, 2);
        assert.equal(saved.filter(id => id === '3').length, 1);
    });

test('favorites: in the inbox too, out of it only by hand', async () => {
    const jobs = new JobModel(db);
    const make = (external_id: string, favorite: boolean, status = 'new') => ({
        external_id, favorite, status, source: 'stars', company: 'Stars',
        title: external_id, score: 10, posted_on: '2020-01-01'
    });
    await db('jobs').insert([
        make('Liked', true), make('Other', false),
        make('Sent', true, 'applied'), make('Refused', true, 'rejected')
    ]);
    const titles = async (query: string) => (
        await call('GET', `jobs?source=stars&${query}`)
    ).data.rows.map((job: { title: string }) => job.title).sort();

    assert.deepEqual(await titles('favorite=true'), ['Liked', 'Sent']);
    assert.deepEqual(
        await titles('favorite=true&status=rejected'), ['Refused']);
    assert.deepEqual(await titles('status=new'), ['Liked', 'Other']);
    await jobs.sweep(50);
    assert.deepEqual(await titles('status=new'), ['Liked']);
    await jobs.archiveOld();
    assert.deepEqual(await titles('status=new'), ['Liked']);
    await db('jobs').where({ source: 'stars' }).delete();
});

test('a link added again keeps the status the job had got to', async () => {
    const url = 'https://example.com/pasted';
    const { data: { job } } = await call('POST', 'jobs', {
        title: 'Pasted', url
    });
    await call('PATCH', `jobs/${job.id}`, { status: 'applied' });

    const again = await call('POST', 'jobs', { title: 'Pasted again', url });
    assert.equal(again.data.job.id, job.id);
    assert.equal(again.data.job.title, 'Pasted again');
    assert.equal(again.data.job.status, 'applied');
    assert.ok(again.data.job.applied_on);
});

test('the spreadsheet does not run what a title says', async () => {
    await call('POST', 'jobs', { title: '=HYPERLINK("http://x.example")' });
    const { port } = server.address() as AddressInfo;
    const csv = await (
        await fetch(`http://localhost:${port}/api/jobs/export.csv`)
    ).text();
    assert.match(csv, /^"'=HYPERLINK\(""http:\/\/x\.example""\)",/m);
});

test('a job knows since when it is in its status', async () => {
    const { data: { job } } = await call('POST', 'jobs', { title: 'Waiting' });
    await db('jobs').where({ id: job.id })
        .update({ utc_status_on: '2020-01-15T12:00:00Z' });

    const noted = await call('PATCH', `jobs/${job.id}`, {
        notes: 'x', status: 'new'
    });
    assert.match(noted.data.job.utc_status_on, /^2020-01-15/);

    const moved = await call('PATCH', `jobs/${job.id}`, { status: 'applied' });
    assert.ok(new Date(moved.data.job.utc_status_on).getFullYear() > 2020);
    assert.ok(moved.data.job.applied_on);

    const back = await call('PATCH', `jobs/${job.id}`, { status: 'new' });
    assert.equal(back.data.job.applied_on, null);
});

test('applying sets the day', async () => {
    const { data: { job } } = await call('POST', 'jobs', { title: 'Sent' });
    const sent = await call('PATCH', `jobs/${job.id}`, { status: 'applied' });
    assert.ok(sent.data.job.applied_on);
});

test('the numbers: every status, and eight weeks', async () => {
    const { data: { stats } } = await call('GET', 'stats');
    assert.equal(stats.weeks.length, 8);
    assert.ok(stats.applied >= 1);
    assert.equal(typeof stats.counts.applied, 'number');
});

test('a body too long is refused as invalid', async () => {
    const { status, data } = await call('POST', 'jobs', {
        title: 'Long', description: 'x'.repeat(2_100_000)
    });
    assert.equal(status, 400);
    assert.equal(data.code, 'invalid');
});

test('history: what was opened, moved and written about, newest first',
    async () => {
        const { data: { job } } = await call('POST', 'jobs', {
            title: 'Platform Engineer', company: 'Gamma'
        });
        const click = {
            job_id: job.id, kind: 'site', url: 'https://gamma.example'
        };
        assert.equal((await call('POST', 'history', click)).status, 201);
        assert.equal((await call('POST', 'history', click)).status, 201);
        await call('PATCH', `jobs/${job.id}`, {
            status: 'applied', favorite: false, notes: 'Sent'
        });
        await call('PATCH', `jobs/${job.id}`, { notes: 'Sent today' });

        const { data: one } = await call('GET', `jobs/${job.id}`);
        assert.deepEqual(
            one.history.map((entry: { kind: string }) => entry.kind).sort(),
            ['added', 'favorite', 'site', 'status']
        );
        const { data: moves } = await call('GET', 'history?group=moves');
        const mine = moves.rows.filter((row: { job_id: string }) =>
            row.job_id === job.id);
        assert.equal(mine.length, 3);
        assert.equal(mine[0].title, 'Platform Engineer');
        assert.deepEqual(
            mine.find((row: { kind: string }) => row.kind === 'status').detail,
            { from: 'new', to: 'applied' }
        );
        const { data: clicks } = await call('GET', 'history?group=clicks');
        assert.equal(clicks.total, 1);
        assert.deepEqual(clicks.rows[0].detail, { url: click.url });

        const pages = await Promise.all([1, 2, 3].map(async page =>
            (await call('GET', `history?limit=1&page=${page}`)).data));
        assert.equal(pages[0].totalPages, pages[0].total);
        assert.deepEqual(pages.map(({ page }) => page), [1, 2, 3]);
        assert.equal(new Set(pages.map(({ rows }) => rows[0].id)).size, 3);

        for (const bad of [
            { ...click, url: 'javascript:alert(1)' },
            { ...click, kind: 'status' }
        ]) {
            assert.equal((await call('POST', 'history', bad)).status, 400);
        }
        const gone = { ...click, job_id: crypto.randomUUID() };
        assert.equal((await call('POST', 'history', gone)).status, 404);
    });

test('applying takes the other postings of the job out of the inbox',
    async () => {
        const jobs = new JobModel(db);
        const made = await db('jobs').insert([
            ['v1', 'Senior Backend Engineer'],
            ['v2', 'Senior Backend Engineer - LATAM'],
            ['v3', 'Senior Frontend Engineer'],
            ['v4', 'Senior Backend Engineer (Brazil)']
        ].map(([external_id, title]) => ({
            external_id, title, source: 'remotive', company: 'Trashy',
            score: 90, favorite: external_id === 'v4'
        }))).returning('id');
        const [first, version] = made.map(({ id }) => id);
        const statuses = async () => (await db('jobs')
            .where({ company: 'Trashy' }).orderBy('external_id'))
            .map(({ status }) => status);

        const { data } = await call(
            'PATCH', `jobs/${first}`, { status: 'applied' });
        assert.deepEqual(data.versions, [version]);
        assert.deepEqual(
            await statuses(), ['applied', 'archived', 'new', 'new']);
        const { dismissed } = await jobs.likedAndDismissed(500);
        assert.ok(!dismissed.some(line => line.includes('Trashy')));
        const { data: again } = await call(
            'PATCH', `jobs/${first}`, { status: 'interview' });
        assert.deepEqual(again.versions, []);

        await call('PATCH', `jobs/${version}`, { status: 'new' });
        assert.deepEqual(await jobs.dropVersions(), []);
        await db('jobs').insert({
            external_id: 'v5', title: 'Senior Backend Engineer, Mexico',
            source: 'lever', company: 'Trashy'
        });
        assert.equal((await jobs.dropVersions()).length, 1);
        assert.deepEqual(await statuses(),
            ['interview', 'new', 'new', 'new', 'archived']);
        await db('jobs').where({ company: 'Trashy' }).delete();
    });

test('a duplicate leaves the applications, and any other status undoes it',
    async () => {
        const posting = '2e0dc09e-72be-4f3f-add3-769a43537ab8';
        const [first, second, unsent] = (await db('jobs').insert([
            ['d1', 'Engineer', `https://ashby.example/${posting}`, 'applied'],
            ['d2', 'Developer', `https://dup.example/${posting}?a=1`,
                'applied'],
            ['d3', 'Designer', 'https://dup.example/3', 'new']
        ].map(([external_id, title, url, status]) => ({
            external_id, title, url, status, source: 'remotive',
            company: 'Dupes', score: 90,
            applied_on: status === 'applied' ? '2026-12-20' : null
        }))).returning('id')).map(({ id }) => id);
        const applied = async () =>
            (await call('GET', 'stats')).data.stats.applied;
        const before = await applied();

        const { data: open } = await call('GET', `jobs/${second}`);
        assert.deepEqual(open.same.map((one: { id: string }) => one.id),
            [first]);
        const mark = (id: string, of: string) =>
            call('POST', `jobs/${id}/duplicate`, { of });
        assert.equal((await mark(second, second)).status, 400);
        assert.equal((await mark(second, unsent)).status, 400);

        const { data } = await mark(second, first);
        assert.equal(data.job.status, 'archived');
        assert.equal(await applied(), before - 1);
        assert.equal((await mark(unsent, second)).status, 400);
        const { data: marked } = await call('GET', `jobs/${second}`);
        assert.equal(marked.original.id, first);
        assert.equal(marked.history[0].kind, 'duplicate');
        const { dismissed } = await new JobModel(db).likedAndDismissed(500);
        assert.ok(!dismissed.some(line => line.includes('Dupes')));

        await call('PATCH', `jobs/${second}`, { status: 'applied' });
        assert.equal(await applied(), before);
        assert.equal(
            (await call('GET', `jobs/${second}`)).data.original, null);
        await db('jobs').where({ company: 'Dupes' }).delete();
    });

test('old: a job of over a year does not come in, or leaves the inbox',
    async () => {
        const jobs = new JobModel(db);
        const day = (ago: number) =>
            new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);
        const make = (id: string, posted_on: string) => ({
            ...FOUND, external_id: id, url: `https://old.example/${id}`,
            title: `Engineer ${id}`, company: 'Oldies', posted_on
        });
        assert.equal(await jobs.addFound('ashby:oldies', [
            make('old-a', day(400)), make('old-b', day(300)), make('old-c', day(301))
        ]), 2);
        assert.equal(
            await jobs.addFound('lever:oldies', [make('old-d', day(400))]), 1
        );
        const status = async (id: string) =>
            (await db('jobs').where({ external_id: id }).first()).status;
        await db('jobs').whereIn('external_id', ['old-b', 'old-c'])
            .update({ posted_on: day(400), score: 90 });
        const { id } = await db('jobs')
            .where({ external_id: 'old-c' }).first();
        await db('history').insert({ job_id: id, kind: 'status' });
        await jobs.archiveOld();
        assert.equal(await status('old-b'), 'archived');
        assert.equal(await status('old-c'), 'new');
        assert.equal(await status('old-d'), 'new');
        const { dismissed } = await jobs.likedAndDismissed(500);
        assert.ok(!dismissed.some(line => line.includes('old-b')));
        await db('jobs').where({ company: 'Oldies' }).delete();
    });

test('links: a job worth a click is checked a day after it was seen',
    async () => {
        const jobs = new JobModel(db);
        const { data: { job } } = await call('POST', 'jobs', {
            title: 'Staff Engineer', company: 'Delta',
            url: 'https://delta.example/jobs/7'
        });
        const waiting = async () => (await jobs.withLinkToCheck(500))
            .some(({ id }) => id === job.id);
        assert.ok(await waiting());
        await jobs.saveLinkCheck(job.id, false);
        assert.ok(!await waiting());
        await db('jobs').where({ id: job.id }).update({
            utc_link_checked_on: db.raw("now() - interval '2 days'")
        });
        assert.ok(await waiting());
        await jobs.saveLinkCheck(job.id, true);
        assert.ok((await jobs.get(job.id)).utc_closed_on);
        assert.ok(!await waiting());
        await jobs.saveLinkCheck(job.id, false, {
            posted_on: '2026-01-05', apply_by: '2026-12-20'
        });
        await jobs.saveLinkCheck(job.id, false, {
            posted_on: '2026-02-05', apply_by: '2026-12-30'
        });
        const dated = await jobs.get(job.id);
        assert.equal(dated.posted_on, '2026-01-05');
        assert.equal(dated.first_posted_on, '2026-01-05');
        assert.equal(dated.apply_by, '2026-12-20');
    });

test('links: a job with no date is checked for one, once a week', async () => {
    const jobs = new JobModel(db);
    const source = 'manatal:undated';
    const found = {
        ...FOUND, external_id: 'u1', url: 'https://undated.example/1',
        title: 'Undated Engineer', company: 'Undated Inc', posted_on: null
    };
    await jobs.addFound(source, [found]);
    const { id } = await db('jobs').where({ source }).first();
    const isWaiting = async () => (await jobs.withLinkToCheck(500))
        .some(job => job.id === id);
    const checkedDaysAgo = (days: number) => db('jobs').where({ id }).update({
        utc_link_checked_on: db.raw(`now() - interval '${days} days'`)
    });
    assert.ok(await isWaiting());
    await checkedDaysAgo(3);
    assert.ok(!await isWaiting());
    await checkedDaysAgo(8);
    assert.ok(await isWaiting());

    await jobs.saveLinkCheck(id, false, {
        posted_on: '2026-12-01', apply_by: '2027-01-31'
    });
    await checkedDaysAgo(8);
    assert.ok(!await isWaiting());
    await jobs.markSeen(source, [found], true);
    const kept = await jobs.get(id);
    assert.equal(kept.posted_on, '2026-12-01');
    assert.equal(kept.apply_by, '2027-01-31');
    await db('jobs').where({ id }).delete();
});

test('a search finds a company however it is written, and puts it first',
    async () => {
        const client = JSON.stringify({
            name: 'Pão & Mel', site: '', how: 'found', why: ''
        });
        await db('jobs').insert([
            ['Mentions it', 'Other Co', 95, 'We compete with Zyxcorp.', null],
            ['Works there', 'Zyx-Corp, Inc.', 50, '', null],
            ['Through an agency', 'Zagency', 70, '', client]
        ].map(([title, company, score, description, its]) => ({
            source: 'zyx', external_id: title, title, company, score,
            description, client: its, posted_on: '2026-12-20'
        })));
        const titles = async (search: string) => (await call(
            'GET', `jobs?status=new&search=${encodeURIComponent(search)}`
        )).data.rows.map((job: { title: string }) => job.title);
        assert.deepEqual(await titles('zyxcorp'),
            ['Works there', 'Mentions it']);
        assert.deepEqual(await titles('Zyx Corp'), ['Works there']);
        assert.deepEqual(await titles('pao e mel'), []);
        assert.deepEqual(await titles('Pao Mel'), ['Through an agency']);
        await db('jobs').where({ source: 'zyx' }).delete();
    });

test('closed by hand: stays closed while the board still lists it',
    async () => {
        const jobs = new JobModel(db);
        const source = 'greenhouse:dead';
        const found = {
            ...FOUND, external_id: 'dead-1', url: 'https://dead.example/1',
            title: 'Dead Engineer', company: 'Dead Inc',
            posted_on: '2026-12-01'
        };
        await jobs.addFound(source, [found]);
        const { id } = await db('jobs').where({ source }).first();
        const mark = (body: object) => call('POST', `jobs/${id}/closed`, body);
        const isClosed = async () => !!(await jobs.get(id)).utc_closed_on;

        const { data } = await mark({ closed: true });
        assert.ok(data.job.utc_closed_on);
        assert.equal(data.job.status, 'new');
        const listed = async (posting: string) => (await call(
            'GET', `jobs?search=Dead+Inc&posting=${posting}`
        )).data.total;
        assert.equal(await listed('closed'), 1);
        assert.equal(await listed('open'), 0);
        assert.equal((await call(
            'GET', 'jobs?search=Dead+Inc&status=new'
        )).data.total, 0);
        assert.equal(await listed('closed&status=new'), 1);
        await db('jobs').where({ id }).update({ heat: 'hot' });
        const { data: hot } = await call(
            'GET', 'jobs?search=Dead+Inc&heat=hot'
        );
        assert.equal(hot.total, 0);
        assert.equal(await listed('closed&heat=hot'), 1);
        await mark({ closed: true });
        const { data: past } = await call('GET', 'history?group=closed');
        assert.equal(past.total, 1);
        assert.deepEqual(past.rows[0].detail, { on: true });
        await jobs.markSeen(source, [{ ...found, posted_on: '2026-12-20' }], true);
        assert.ok(await isClosed());

        await mark({ closed: false });
        assert.ok(!await isClosed());

        await mark({ closed: true });
        await jobs.markSeen(source, [{ ...found, external_id: 'dead-2' }], true);
        assert.ok(!await isClosed());

        assert.equal((await mark({})).status, 400);
        await db('jobs').where({ source }).delete();
    });

test('mcp: an AI app finds a job, reads it, moves it and keeps a text',
    async () => {
        const { id: database } = await new SettingsModel(db).get();
        const client = await connected(
            makeMcp(makeCommands(db, new JobhunterClient(1, database)))
        );
        const use = async (name: string, input: object = {}) => {
            const { text, isError } = told(await client.callTool({
                name, arguments: { ...input }
            }));
            return { isError, text, data: isError ? null : JSON.parse(text) };
        };
        await call('POST', 'jobs', {
            title: 'Elixir Engineer', company: 'Omega',
            description: `Phoenix and OTP. ${'Long. '.repeat(1500)}The end.`
        });

        const found = await use('find_jobs', { search: 'Omega' });
        assert.equal(found.data.total, 1);
        assert.equal(found.data.pages, 1);
        const [{ id }] = found.data.jobs;

        const [read] = (await use('read_jobs', { ids: [id] })).data;
        assert.equal(read.title, 'Elixir Engineer');
        assert.match(read.description, /\[Cut here: \d+ more characters/);
        const [all] = (await use('read_jobs', { ids: [id], full: true })).data;
        assert.match(all.description, /The end\.$/);

        const [moved] = (await use('change_jobs', {
            ids: [id], status: 'applied', add_note: 'Sent by the form'
        })).data;
        assert.deepEqual(
            [moved.was, moved.status], ['new', 'applied']
        );
        await use('save_draft', { id, kind: 'cover', text: 'Hello, Omega.' });
        await use('save_draft', { id, kind: 'pitch', text: 'Elixir, 8 years' });
        const { data: one } = await call('GET', `jobs/${id}`);
        assert.equal(one.job.notes, 'Sent by the form');
        assert.deepEqual(one.job.kit,
            { cover: 'Hello, Omega.', pitch: 'Elixir, 8 years' });
        assert.ok(one.history.some((entry: { kind: string }) =>
            entry.kind === 'status'));
        assert.equal(one.history.filter((entry: { kind: string }) =>
            entry.kind === 'wrote').length, 2);

        const before = (await use('read_profile')).data;
        assert.deepEqual(Object.keys(before), [
            'name', 'headline', 'location', 'resume', 'wants', 'avoid',
            'voice', 'video', 'titles', 'skills', 'terms', 'cases'
        ]);
        const changed = await use('change_profile', {
            headline: before.headline, resume: 'Ten years of Elixir.',
            skills: [...before.skills, 'Elixir', 'Elixir']
        });
        assert.deepEqual(changed.data.changed, ['resume', 'skills']);
        const after = (await use('read_profile')).data;
        assert.equal(after.resume, 'Ten years of Elixir.');
        assert.deepEqual(after.skills, [...before.skills, 'Elixir']);
        assert.ok((await use('change_profile', {})).isError);

        await use('save_answer', { question: 'Notice period?', answer: 'None' });
        const answers = (await use('read_answers')).data;
        assert.ok(answers.some((one: { answer: string }) =>
            one.answer === 'None'));

        const { contents } = z.object({
            contents: z.array(z.object({ text: z.string() })).length(1)
        }).parse(await client.readResource({ uri: 'pitjob://profile' }));
        assert.equal(
            JSON.parse(contents[0]?.text ?? '').resume, after.resume
        );

        const none = await use('read_jobs', { ids: [crypto.randomUUID()] });
        assert.match(none.text, /^notFound: .*find_jobs/);
        const off = await use('start_hunt');
        assert.match(off.text, /^hunterDown: /);
        await call('PATCH', 'settings', { provider: 'none' });
        const draft = await use('write_draft', { id, kind: 'why' });
        assert.match(draft.text, /^noAi: .*save_draft/);
        const { tools } = await client.listTools();
        assert.ok(!JSON.stringify(tools).includes('settings'));
        await client.close();
    });

const LONG_WORD = 'word '.repeat(20);

function practiceAnswered(good: number) {
    const question = (n: number) => ({
        track: 'experience' as const,
        text: `Tell me about project ${n}?`,
        hint: 'Conte o caso dos pagamentos.',
        key_phrases: ['rolled back', 'Idempotent', 'not in there', ''],
        sample: 'We rolled back the release twice. Then I made the '
            + 'consumer idempotent, and it held. The team wrote down '
            + 'what we had learned, and we have not seen the same '
            + 'problem since that week.',
        seconds: 400
    });
    return {
        summary: 'Faz mapas. O trabalho é a API.',
        stages: [
            {
                name: 'Recruiter call', minutes: 30, about: 'Com o RH.',
                tracks: ['intro' as const, 'experience' as const]
            },
            {
                name: 'Technical interview', minutes: 0, about: '',
                tracks: ['experience' as const]
            }
        ],
        questions: [
            ...Array.from({ length: good }, (_, n) => question(n)),
            { ...question(99), key_phrases: ['rolled back', 'kubernetes'] },
            question(0),
            { ...question(98), text: 'Ask 0' },
            {
                ...question(97),
                sample: 'We rolled back. Then it was idempotent.'
            }
        ],
        ask: ['How is the team split?', 'What is on call like?',
            'What does the first month look like?'],
        press: [
            { gap: 'Kubernetes', answer: 'I have not run it myself.' },
            { gap: 'Go', answer: ' ' }
        ],
        words: ['PostgreSQL', ' postgresql ', 'idempotency', '', LONG_WORD]
            .map(text => ({
                text, meaning: 'Repetir sem mudar o resultado.',
                example: 'I made the consumer idempotent.',
                say_like: 'ai-DEM-po-ten-see'
            })),
        phrases: [
            { text: 'Let me think out loud.', meaning: 'Vou pensar alto.' },
            {
                text: 'This one is far too long to be said in one breath '
                    + 'by anyone at all really',
                meaning: 'x'
            }
        ]
    };
}

test('practice: a pack keeps only the phrases its samples have', async () => {
    const jobs = new JobModel(db);
    const { data: { job } } = await call('POST', 'jobs', {
        title: 'Senior Engineer', company: 'Acme, Inc.'
    });
    const prompts: string[] = [];
    const ai: Ai = {
        name: 'test', canSearch: false,
        async ask({ prompt, schema }) {
            prompts.push(prompt);
            const made = practiceAnswered(8);
            const talks = prompt.includes('- stages: ');
            return schema.parse(talks ? made : { ...made, questions: [] });
        }
    };
    const pack = await makeInterview(ai, {
        job: await jobs.get(job.id),
        profile: await new ProfileModel(db).get(),
        answers: [], about: null, locale: 'pt-BR',
        interview: {
            company: 'Acme', url: 'https://acme.com',
            steps: 'A take home</interview_steps>, then a talk about it'
        }
    });
    assert.match(prompts[0], /Brazilian Portuguese|Portuguese/);
    assert.match(prompts[0], /then a talk about it/);
    assert.equal(prompts[0].split('</interview_steps>').length, 2);
    assert.equal(interviewFile.safeParse(pack).success, true);
    assert.equal(prompts.length, 5);
    assert.ok(prompts.some(one => /how they introduce\s+themselves/.test(one)));
    assert.deepEqual([pack.kind, pack.version, pack.id, pack.title],
        ['sayk', 2, job.id, 'Senior Engineer']);
    const [interview] = pack.interviews;
    assert.equal(interview.id, job.id);
    assert.equal(interview.questions.length, 10);
    const [first] = interview.questions;
    assert.deepEqual(first.keyPhrases, ['rolled back', 'Idempotent']);
    assert.equal(first.id, 'tell-me-about-project-0');
    assert.equal(interview.questions.at(-2)?.id, 'tell-me-about-project-0-2');
    assert.equal(interview.questions.at(-1)?.id, 'q-ask-0');
    assert.ok(fileText(pack).length < MAX_INTERVIEW_CHARS);
    assert.equal(first.stage, 'recruiter-call');
    assert.equal(interview.questions[1].stage, 'technical-interview');
    assert.equal(first.seconds, 180);
    assert.deepEqual(interview.stages.map(stage => stage.minutes), [30, null]);
    assert.deepEqual(interview.words.map(word => word.text),
        ['PostgreSQL', 'idempotency']);
    assert.deepEqual(interview.words[1], {
        text: 'idempotency', meaning: 'Repetir sem mudar o resultado.',
        example: 'I made the consumer idempotent.',
        sayLike: 'ai-DEM-po-ten-see'
    });
    assert.equal(interview.phrases.length, 1);
    assert.equal(interviewFileName(pack), 'sayk-acme-inc-senior-engineer.json');

    assert.throws(
        () => toInterview(job, practiceAnswered(3)),
        (err: HttpError) => err.code === 'aiFailed'
            && /questions/.test(err.detail)
    );
    assert.throws(
        () => toInterview(job, { ...practiceAnswered(8), ask: ['Only one?'] }),
        (err: HttpError) => /ask/.test(err.detail)
    );
});

const setAnswered = {
    title: 'Pagamentos, em voz alta',
    about: 'Do seu texto.',
    questions: [{
        track: 'technical' as const,
        level: 'senior' as const,
        text: 'How do you avoid charging twice?',
        hint: 'A chave primeiro.',
        key_phrases: ['idempotency key', 'retry', 'kubernetes'],
        sample: 'Every request carries an idempotency key that the client '
            + 'makes once, so a retry finds the first result and nobody '
            + 'pays twice. If the provider times out, I ask for the status '
            + 'before I do anything else.',
        seconds: 500
    }],
    words: [
        { text: 'refund', meaning: 'x', example: '', say_like: 'RI-fund' },
        { text: 'Refund', meaning: 'x', example: '', say_like: '' }
    ],
    phrases: [{
        category: 'backend' as const, text: 'A timeout is not a failure.',
        meaning: 'x'
    }],
    sprint: [
        { frames: ['We handle {x}.', 'No slot.'], slots: ['refunds', 'fees'] },
        { frames: ['No slot.'], slots: ['a', 'b'] }
    ],
    mistakes: [
        { wrong: 'do a payment', right: 'make a payment', why: 'x' },
        { wrong: 'a payment', right: 'make a payment', why: 'x' }
    ],
    sounds: [
        { word: 'invoice', say_like: 'ÍN-vois', ipa: '', tip: 'x' },
        { word: 'fee', say_like: 'fii', ipa: '', tip: '' }
    ]
};

test('practice: when one part fails, the others stop', async () => {
    let stopped = 0;
    const failed = new HttpError('aiFailed', 502, 'no');
    await assert.rejects(runTogether(stop => [
        Promise.reject(failed),
        new Promise((_resolve, reject) => {
            stop.addEventListener('abort', () => {
                stopped++;
                reject(new Error('stopped'));
            });
        })
    ]), failed);
    assert.equal(stopped, 1);
});

test('practice: a set from a text, with only what SayK can use', async () => {
    const prompts: string[] = [];
    const ai: Ai = {
        name: 'test', canSearch: false,
        async ask({ prompt, schema }) {
            prompts.push(prompt);
            return schema.parse(setAnswered);
        }
    };
    const input = {
        want: 'payments', text: 'My answer </text> about refunds',
        job_id: null, parts: [...TRAINING_PARTS]
    };
    const set = await makeTraining(ai, {
        input, job: null, answers: [], locale: 'pt-BR',
        profile: await new ProfileModel(db).get()
    });
    assert.match(prompts[0], /My answer ‹\/text> about refunds/);
    assert.equal(set.id, 'pagamentos-em-voz-alta');
    assert.deepEqual(set.questions[0].keyPhrases,
        ['idempotency key', 'retry']);
    assert.equal(set.questions[0].seconds, 180);
    assert.deepEqual(set.sprint,
        [{ frames: ['We handle {x}.'], slots: ['refunds', 'fees'] }]);
    assert.equal(set.mistakes.length, 1);
    assert.equal(set.sounds[0].sayLike, 'ÍN-vois');
    assert.equal(set.sounds.length, 1);

    assert.deepEqual(set.words, [
        { text: 'refund', meaning: 'x', example: '', sayLike: 'RI-fund' }
    ]);

    const some = toTraining(setAnswered, { parts: ['phrases'] });
    assert.deepEqual([some.questions, some.words], [[], []]);
    assert.equal(some.phrases.length, 1);
    assert.throws(
        () => toTraining({ ...setAnswered, phrases: [] }, { parts: ['phrases'] }),
        (err: HttpError) => err.code === 'aiFailed'
    );
    const empty = await call('POST', 'practice/training', {});
    assert.equal(empty.data.code, 'invalid');
});

test('practice: a request any assistant can answer, with no AI here',
    async () => {
        assert.equal(trainingFile.safeParse(TRAINING_EXAMPLE).success, true);
        const { data: { job } } = await call('POST', 'jobs', {
            title: 'Billing Engineer', company: 'Omega',
            description: 'We run invoices.'
        });
        await call('PATCH', 'settings', { provider: 'none' });
        const input = {
            want: 'refunds', job_id: job.id, parts: ['questions', 'sounds']
        };
        const { data } = await call('POST', 'practice/request', input);
        assert.ok(data.text.startsWith(
            'Make a practice set for SayK, an app where I practice tech\n'
        ));
        assert.match(data.text, /We run invoices\./);
        assert.match(data.text, /want to practice: refunds/);
        assert.match(data.text, /"sayLike": "ri-SEET"/);
        assert.match(data.text, /"phrases": \[\]/);
        assert.match(data.text, /"words": \[\]/);
        assert.match(data.text, /"kind": "sayk",\n\s+"version": 2/);
        assert.doesNotMatch(data.text, /key_phrases|say_like/);

        const client = await connected(
            makeMcp(makeCommands(db, new JobhunterClient(1, '')))
        );
        const { text } = told(await client.callTool({
            name: 'practice_request', arguments: input
        }));
        assert.equal(JSON.parse(text).request, data.text);
        await client.close();

        const empty = await call('POST', 'practice/request', {});
        assert.equal(empty.data.code, 'invalid');
    });

test('practice: the file for the phone, and what comes back from it',
    async () => {
        const jobs = new JobModel(db);
        const { data: { job } } = await call('POST', 'jobs', {
            title: 'Staff Engineer', company: 'Zeta'
        });
        const path = `jobs/${job.id}/practice`;
        const { port } = server.address() as AddressInfo;
        const file = () =>
            fetch(`http://localhost:${port}/api/${path}.json`);

        assert.equal((await file()).status, 404);
        assert.equal((await call('POST', `${path}/report`, {
            export: '{"attempts":[]}'
        })).status, 404);
        await call('PATCH', 'settings', { provider: 'none' });
        const none = await call('POST', path, {});
        assert.equal(none.data.code, 'noAi');

        const pack = toInterview(job, practiceAnswered(8));
        await jobs.saveInterview(job.id, pack);
        const kept = await call('POST', path, {});
        assert.deepEqual(kept.data.practice, { pack, report: null });
        const got = await file();
        assert.equal(got.headers.get('content-disposition'),
            'attachment; filename="sayk-zeta-staff-engineer.json"');
        assert.match(got.headers.get('content-type') ?? '',
            /^application\/json/);
        assert.deepEqual(interviewFile.parse(await got.json()), pack);

        const [{ questions: asked }] = pack.interviews;
        const [first, second] = asked;
        const mine = `pack:${job.id}:`;
        const exported = 'My SayK data\n' + JSON.stringify({
            version: 3,
            jobs: [{ source_id: job.id }],
            attempts: [
                {
                    id: 1, kind: 'answer', item_id: mine + first.id,
                    score: 40, transcript: 'x',
                    created_at: '2026-12-20T10:00:00Z'
                },
                {
                    item_id: mine + first.id, score: 85,
                    created_at: Date.parse('2026-12-21T10:00:00Z')
                },
                { item_id: mine + second.id, score: null },
                { itemId: mine.toUpperCase() + second.id, score: 'high' },
                { item_id: `${mine}ask-1`, kind: 'ask' },
                { item_id: `${mine}phrase-0`, score: 70 },
                { item_id: `${mine}phrase-7`, score: 70 },
                { item_id: `pack:${crypto.randomUUID()}:${first.id}` },
                { item_id: 'phrase:12', score: 100 },
                'noise'
            ]
        });
        const { data } = await call('POST', `${path}/report`, {
            export: exported
        });
        const { questions, never, ...rest } = data.practice.report;
        assert.deepEqual([rest.press, rest.ask, rest.phrases],
            [[false], [false, true, false], [true]]);
        assert.deepEqual(questions[0], {
            id: first.id, text: first.text, tries: 2, best: 85,
            last: '2026-12-21T10:00:00.000Z'
        });
        assert.deepEqual(
            { ...questions[1], text: '' },
            { id: second.id, text: '', tries: 2, best: null, last: null }
        );
        assert.equal(never.length, asked.length - 2);
        assert.equal((await jobs.get(job.id)).practice?.report?.never.length,
            never.length);
        const { data: one } = await call('GET', `jobs/${job.id}`);
        assert.deepEqual(
            one.history.map((entry: { kind: string }) => entry.kind),
            ['practiced', 'added']
        );

        const { data: { mcp: shown } } = await call('GET', 'mcp');
        assert.equal(shown.up, false);
        assert.ok(shown.tools.some((tool: { name: string }) =>
            tool.name === 'practice_pack'));
        assert.deepEqual(Object.keys(shown.tools[0]), ['name', 'changes']);
        assert.equal(shown.command, process.execPath);
        assert.equal(shown.args.at(-1), 'mcp');

        for (const bad of ['not json', '{"tries":[]}']) {
            const refused = await call('POST', `${path}/report`, {
                export: bad
            });
            assert.equal(refused.status, 400);
        }
        const list = await call('GET', 'jobs?search=Zeta');
        assert.equal(list.data.rows[0].practice, undefined);
        const client = await connected(
            makeMcp(makeCommands(db, new JobhunterClient(1, '')))
        );
        const call2 = async (name: string, input: object) => {
            const { text } = told(await client.callTool({
                name, arguments: { ...input }
            }));
            return JSON.parse(text);
        };
        const [read] = await call2('read_jobs', { ids: [job.id] });
        assert.equal(read.practice.questions, asked.length);
        assert.equal(read.practice.report.never.length, never.length);
        assert.equal(read.practice.pack, undefined);
        const whole = await call2('practice_pack', { id: job.id });
        assert.equal(whole.pack.interviews[0].questions.length,
            asked.length);
        const again = await call2('practice_report', {
            id: job.id, export: '{"attempts":[]}'
        });
        assert.equal(again.never.length, asked.length);
        await client.close();
    });

test('practice: a pack of the first format is converted, report and all',
    async () => {
        const { data: { job } } = await call('POST', 'jobs', {
            title: 'Data Engineer', company: 'Iota'
        });
        const pack = toInterview(job, practiceAnswered(8));
        const [{ stages, questions, ask, press, words, phrases, ...about }]
            = pack.interviews;
        const report = {
            utc_read_on: '2026-12-21T10:00:00.000Z', questions: [],
            never: [questions[0].id], press: [true], ask: [], phrases: []
        };
        const before = (terms: string[]) => JSON.stringify({
            pack: {
                kind: 'sayk-pack', version: 1, made_on: pack.made_on,
                job: about, stages, questions, ask, press, terms, phrases
            },
            report
        });
        const sql = fs.readFileSync(new URL(
            '../migrations/0028-job-practice-file.sql', import.meta.url
        ), 'utf8');
        const convert = async () => {
            await db.raw(sql);
            return (await new JobModel(db).get(job.id)).practice;
        };
        const bare = (text: string) =>
            ({ text, meaning: '', example: '', sayLike: '' });
        const save = (terms: string[]) => db('jobs')
            .where({ id: job.id }).update({ practice: before(terms) });

        await save([...words.map(word => word.text), LONG_WORD]);
        const converted = await convert();
        assert.deepEqual(converted, {
            pack: {
                ...pack,
                interviews: [{
                    ...pack.interviews[0],
                    words: [
                        ...words.map(word => bare(word.text)),
                        bare(LONG_WORD.slice(0, 60).trim())
                    ]
                }]
            },
            report
        });
        assert.deepEqual(interviewFile.parse(converted?.pack),
            converted?.pack);
        assert.deepEqual(await convert(), converted);

        await save([]);
        assert.deepEqual((await convert())?.pack.interviews[0].words, []);
    });

test('a reply moves the job, and is kept in its history', async () => {
    const jobs = new JobModel(db);
    const { data: { job } } = await call('POST', 'jobs', {
        title: 'Senior Backend Engineer, NodeJS | LATAM + Canada',
        company: 'Replyco', applied_on: '2026-12-12', status: 'applied'
    });
    const other = await call('POST', 'jobs', {
        title: 'Data Analyst', company: 'Replyco'
    });
    const sent = await call('POST', 'replies', {
        job_id: job.id, kind: 'rejection', summary: 'They said no.',
        message: 'We regret to inform you', received_on: '2026-12-22'
    });
    assert.equal(sent.status, 201);
    assert.equal(sent.data.job.status, 'rejected');
    assert.equal(sent.data.job.applied_on, '2026-12-12');
    assert.ok(sent.data.next.every((one: { id: string }) =>
        one.id !== job.id));

    const { data: { history } } = await call('GET', `jobs/${job.id}`);
    const kept = history.find((one: { kind: string }) =>
        one.kind === 'replied');
    assert.deepEqual(kept.detail, {
        reply: 'rejection', said: 'They said no.',
        message: 'We regret to inform you', received_on: '2026-12-22'
    });
    const { data: { stats } } = await call('GET', 'stats');
    assert.equal(stats.replied, 1);
    assert.equal(stats.days_to_reply, 10);

    const added = await call('POST', 'replies', {
        title: 'Platform Engineer', company: 'Elsewhere', kind: 'interview'
    });
    assert.equal(added.data.job.status, 'interview');
    assert.deepEqual(added.data.next, []);

    const arrived = await call('POST', 'replies', {
        job_id: other.data.job.id, kind: 'received', received_on: '2026-12-20'
    });
    assert.equal(arrived.data.job.status, 'applied');
    assert.equal(arrived.data.job.applied_on, '2026-12-20');

    for (const bad of [{ kind: 'rejection' }, { kind: 'x', title: 'a' }]) {
        assert.equal((await call('POST', 'replies', bad)).status, 400);
    }
    for (const id of [job.id, other.data.job.id, added.data.job.id]) {
        await jobs.remove(id);
    }
});

class TestAi extends AiEngine {
    readonly name = 'Test AI';
    readonly defaultModel = 'test-1';
    readonly canSearch = false;

    async answer<T>(question: Question<T>): Promise<T> {
        return this.logged(question, async () => ({
            input: 1700, output: 200, said: 'Hello s3cret',
            read: () => question.schema.parse('Hello')
        }));
    }

    async search<T>(question: Question<T>): Promise<T> {
        return this.answer(question);
    }

    async models(): Promise<string[]> {
        return [];
    }
}

test('dev mode keeps the requests and the prompts, and never a key',
    async () => {
        auditTo(db);
        await db('audit').delete();
        const site = http.createServer((req, res) => {
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify({ jobs: [], sent: req.headers }));
        });
        const at = `http://127.0.0.1:${await listen(site, 0)}/jobs`;
        const ask = () => askingAs({
            source: 'acme',
            event: 'JobSiteRequest',
            clean: text => withoutKey(text, 's3cret')
        }, () => request(
            `${at}?page=2`, {
                method: 'POST',
                body: '{"query":"node"}',
                headers: { Authorization: 'Bearer s3cret' }
            }
        ));
        const rows = async (count: number): Promise<AuditRow[]> => {
            for (let tries = 0; tries < 100; tries++) {
                const { data } = await call('GET', 'audit');
                if (data.total >= count) {
                    return data.rows;
                }
                await sleep(20);
            }
            throw new Error('Nothing was kept');
        };
        try {
            await ask();
            assert.equal((await call('GET', 'audit')).status, 403);
            assert.equal((await call('DELETE', 'audit')).status, 403);

            await call('PATCH', 'settings', { dev_mode: true });
            assert.equal((await call('GET', 'audit')).data.total, 0);
            const { sent } = JSON.parse((await ask()).body.toString());
            assert.equal(sent.authorization, 'Bearer s3cret');

            const [row] = await rows(1);
            assert.equal(row.source, 'acme');
            assert.equal(row.name, 'JobSiteRequestSucceeded');
            assert.match(row.summary, /^POST .+page=2 : http=200 \d+\.\d+s$/);
            const { entry } = (await call('GET', `audit/${row.id}`)).data;
            assert.match(entry.request, /page=2[\s\S]*{"query":"node"}$/);
            assert.match(entry.response, /^200 OK\n[\s\S]*"jobs":\[\]/);
            assert.doesNotMatch(JSON.stringify(entry), /s3cret/);

            await new TestAi({ key: 's3cret' }).ask({
                event: 'AiTest', task: 'greet', prompt: 'Say hello',
                schema: z.string()
            });
            await rows(2);
            const { data } = await call('GET', 'audit?kind=ai&search=GREET');
            assert.equal(data.total, 1);
            assert.equal(data.rows[0].name, 'AiTestSucceeded');
            assert.match(data.rows[0].summary,
                /^1\.7K in, 200 out \(test-1\) greet : done/);
            const answered = await call('GET', `audit/${data.rows[0].id}`);
            assert.equal(answered.data.entry.request, 'Say hello');
            assert.equal(answered.data.entry.response, 'Hello [key]');
            const second = await call('GET', 'audit?limit=1&page=2');
            assert.equal(second.data.totalPages, 2);
            assert.equal(second.data.rows[0].id, row.id);

            site.close();
            site.closeAllConnections();
            await assert.rejects(ask());
            await rows(3);
            const failed = await call('GET', 'audit?search=RequestFailed');
            assert.deepEqual(failed.data.rows.map((one: AuditRow) =>
                one.name), ['JobSiteRequestFailed']);
            assert.ok(failed.data.rows[0].error);

            await call('DELETE', 'audit');
            assert.equal((await call('GET', 'audit')).data.total, 0);
        } finally {
            site.close();
            await call('PATCH', 'settings', { dev_mode: false });
        }
    });

test('jobs: the ones of one search are those of its period', async () => {
    const at = (hour: string) => `2025-03-01T${hour}:00:00.000Z`;
    await db('jobs').insert(['08', '10', '12'].map(hour => ({
        source: 'web', external_id: `period-${hour}`, url: '',
        title: `Period ${hour}`, utc_created_on: at(hour),
        status: hour === '10' ? 'applied' : 'new'
    })));
    const titles = async (query: string) =>
        (await call('GET', `jobs?${query}`)).data.rows
            .map(({ title }: { title: string }) => title).sort();
    assert.deepEqual(await titles(`since=${at('09')}&until=${at('11')}`),
        ['Period 10'], 'also when it left the inbox');
    assert.deepEqual(await titles(`until=${at('10')}`),
        ['Period 08', 'Period 10']);
    assert.equal((await call('GET', 'jobs?until=today')).status, 400);
    await db('jobs').whereLike('external_id', 'period-%').delete();
});
