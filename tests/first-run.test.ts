import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns';
import { fixesFor, isFixable, isRefused, type Found } from '../server/apps/console/database-setup.js';
import {
    isPublic, linksIn, readHtml, readSite
} from '../server/core/web/page.js';

const MAC: Found = {
    platform: 'darwin', user: 'sam', brew: true, formula: '', apt: false,
    server: false, docker: 'missing', container: false
};
const LINUX: Found = { ...MAC, platform: 'linux', brew: false, apt: true };

const commands = (found: Found, refused = false) =>
    fixesFor(found, refused, 'secret').map(fix =>
        fix.commands.map(one => one.join(' ')));

const INSIDE: Record<string, string> = {
    'rebound.example': '127.0.0.1',
    'router.example': '192.168.0.1',
    'six.example': '::1'
};

beforeEach(() => {
    mock.method(dns.promises, 'lookup', async (host: string) => [{
        address: INSIDE[host] ?? '93.184.216.34',
        family: INSIDE[host]?.includes(':') ? 6 : 4
    }]);
});

afterEach(() => mock.restoreAll());

test('database: starts what is there before installing another', () => {
    assert.deepEqual(commands({ ...MAC, formula: 'postgresql@16' }), [
        ['brew services start postgresql@16']
    ]);
    assert.deepEqual(commands(MAC), [
        ['brew install postgresql@18', 'brew services start postgresql@18']
    ]);
    assert.deepEqual(commands({ ...LINUX, server: true })[0], [
        'sudo systemctl start postgresql',
        'sudo -u postgres createuser --createdb sam'
    ]);
    assert.deepEqual(commands({ ...MAC, brew: false }), []);
});

test('database: docker keeps the password out of the screen', () => {
    const [, docker] = fixesFor({ ...MAC, docker: 'running' }, false, 'secret');
    assert.ok(!docker.commands[0].join(' ').includes('secret'));
    assert.equal(docker.env?.POSTGRES_PASSWORD, 'secret');
    assert.match(docker.db ?? '', /^postgres:\/\/postgres:secret@127\.0\.0\.1:/);
    assert.deepEqual(commands({
        ...MAC, docker: 'running', container: true
    })[0], ['docker start pitjob-db']);
});

test('database: tells a refused login from a server that is off', () => {
    const off = Object.assign(new Error(''), { code: 'ECONNREFUSED' });
    const password = Object.assign(new Error('no'), { code: '28P01' });
    const none = new Error(
        'SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string'
    );
    assert.ok(isFixable(off) && !isRefused(off));
    assert.ok(isRefused(password) && isRefused(none));
    assert.ok(!isFixable(new Error('syntax error')));
    assert.deepEqual(commands(LINUX, true), [
        ['sudo -u postgres createuser --createdb sam']
    ]);
});

test('pages: only the public web', () => {
    assert.ok(isPublic('https://acme.com/jobs'));
    for (const url of [
        'http://localhost:5858', 'http://127.0.0.1', 'http://192.168.0.1',
        'http://[::1]/', 'http://router.local', 'file:///etc/passwd', 'nope',
        'http://localhost./', 'http://router.local.:8080/'
    ]) {
        assert.ok(!isPublic(url), url);
    }
    assert.deepEqual(linksIn(
        '<a class="x" href="/a?b=1&amp;c=2"><b>One</b></a>'
        + '<a href="#top">Top</a><a href="mailto:a@b.co">Mail</a>',
        'https://acme.com/x'
    ), [{ text: 'One', url: 'https://acme.com/a?b=1&c=2' }]);
});

test('a site as a resume: the home, and the pages about them', async () => {
    const long = 'Built things with Node.js. '.repeat(30);
    const pages: Record<string, string> = {
        'https://sam.dev/': `<p>Sam</p><p>${long}</p><a href="/about">About me</a>
            <a href="/blog">Blog</a><a href="https://x.com/about">About X</a>`,
        'https://sam.dev/about': '<p>Ten years at Acme.</p>'
    };
    const asked: string[] = [];
    mock.method(globalThis, 'fetch', async (url: string) => {
        asked.push(url);
        return new Response(pages[url], {
            headers: { 'content-type': 'text/html' }
        });
    });
    const { text } = await readSite('https://sam.dev/');
    assert.match(text, /^Sam/);
    assert.match(text, /Ten years at Acme/);
    assert.deepEqual(asked, ['https://sam.dev/', 'https://sam.dev/about']);
});

test('pages: a redirect is followed on the web, and never out of it',
    async () => {
        const asked: string[] = [];
        const answers: Record<string, Response> = {
            'https://acme.com/jobs': new Response(null, {
                status: 302, headers: { location: '/careers' }
            }),
            'https://acme.com/careers': new Response('<p>Hiring</p>'),
            'https://trap.example/': new Response(null, {
                status: 302,
                headers: { location: 'http://127.0.0.1:5858/api/profile' }
            })
        };
        mock.method(globalThis, 'fetch', async (url: string) => {
            asked.push(url);
            return answers[url] ?? new Response('the profile');
        });
        assert.deepEqual(await readHtml('https://acme.com/jobs'), {
            url: 'https://acme.com/careers', html: '<p>Hiring</p>'
        });
        assert.equal(await readHtml('https://trap.example/'), null);
        assert.equal(await readHtml('http://localhost:5858/api/profile'), null);
        assert.deepEqual(asked, [
            'https://acme.com/jobs', 'https://acme.com/careers',
            'https://trap.example/'
        ]);
    });

test('pages: a name that leads to this computer or its network is not read',
    async () => {
        const asked: string[] = [];
        mock.method(globalThis, 'fetch', async (url: string) => {
            asked.push(url);
            return url === 'https://acme.com/moved'
                ? new Response(null, {
                    status: 302,
                    headers: { location: 'http://rebound.example:5432/' }
                })
                : new Response('the router');
        });
        for (const url of [
            'http://rebound.example:5858/api/profile',
            'http://router.example/', 'https://six.example/',
            'https://acme.com/moved'
        ]) {
            assert.equal(await readHtml(url), null, url);
        }
        assert.deepEqual(asked, ['https://acme.com/moved']);
    });

test('pages: one that never ends is given up on', async () => {
    mock.method(globalThis, 'fetch', async () => new Response(
        new ReadableStream({
            pull: controller => controller.enqueue(new Uint8Array(1_000_000))
        })
    ));
    assert.equal(await readHtml('https://acme.com/endless'), null);
});

test('addresses: what is inside, in every way of writing it', async () => {
    const { isInside } = await import('../server/core/web/address.js');
    for (const inside of [
        '127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '0.0.0.0',
        '169.254.169.254', '100.64.0.1', '::1', '::', 'fd00::1', 'fe80::1',
        '::ffff:127.0.0.1', '::ffff:7f00:1', 'not an address'
    ]) {
        assert.ok(isInside(inside), inside);
    }
    for (const outside of [
        '8.8.8.8', '172.32.0.1', '2606:4700::1111', '::ffff:8.8.8.8'
    ]) {
        assert.ok(!isInside(outside), outside);
    }
});

test('sources: an answer with no end is given up on', async () => {
    const { getText } = await import('../server/core/web/http.js');
    mock.method(globalThis, 'fetch', async () => new Response(
        new ReadableStream({
            pull: controller => controller.enqueue(new Uint8Array(4_000_000))
        })
    ));
    await assert.rejects(
        getText('https://acme.com/feed', new AbortController().signal),
        /acme\.com sent too much/
    );
});
