import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import type { Express } from 'express';
import { servePages } from '#apps/api/app.js';
import { HttpApp, listen } from '#apps/shared/http-app.js';
import { env } from '#core/system/env.js';
import { ROOT } from '#core/system/root.js';
import { logged } from './logged.js';

interface Answer {
    status: number;
    headers: http.IncomingHttpHeaders;
}

function ask(
    port: number, method: string, headers: Record<string, string>,
    body = '', route = '/quit'
): Promise<Answer> {
    return new Promise((resolve, reject) => {
        const request = http.request({
            host: '127.0.0.1', port, path: route, method, headers
        }, response => {
            response.resume();
            response.on('end', () => resolve({
                status: response.statusCode ?? 0, headers: response.headers
            }));
        });
        request.on('error', reject);
        request.end(body);
    });
}

class TestApp extends HttpApp {
    protected readonly name = 'api';
    protected readonly about = 'A test';

    constructor(
        private readonly routes: (app: Express) => void,
        protected override readonly anyLocalPage = false
    ) {
        super();
    }

    protected addRoutes(app: Express): void {
        this.routes(app);
    }
}

async function serving<T>(
    anyLocalPage: boolean, work: (port: number) => Promise<T>
): Promise<T> {
    const app = new TestApp(routes => {
        routes.all('/quit', (_req, res) => {
            res.json({ ok: true });
        });
    }, anyLocalPage).toExpress();
    const server = http.createServer(app);
    const port = await listen(server, 0);
    try {
        return await work(port);
    } finally {
        server.close();
        server.closeAllConnections();
    }
}

test('border: a page of another site cannot ask, with or without a body',
    async () => {
        await serving(false, async port => {
            const here = `127.0.0.1:${port}`;
            const post = (headers: Record<string, string>, body = '') =>
                ask(port, 'POST', { Host: here, ...headers }, body);

            assert.equal((await post({})).status, 200);
            assert.equal(
                (await post({ Origin: `http://${here}` })).status, 200
            );
            for (const origin of [
                'https://evil.example', 'null', 'http://localhost:1',
                `http://evil.example:${port}`
            ]) {
                assert.equal(
                    (await post({ Origin: origin })).status, 403, origin
                );
                assert.equal((await ask(port, 'GET', {
                    Host: here, Origin: origin
                })).status, 403, origin);
            }
            assert.equal(
                (await post({ Host: `evil.example:${port}` })).status, 403
            );
        });
    });

test('border: a body that is not JSON is refused before it is read',
    async () => {
        await serving(false, async port => {
            const post = (type: string) => ask(port, 'POST', {
                Host: `localhost:${port}`, 'Content-Type': type
            }, '{"a":1}');
            assert.equal((await post('application/json')).status, 200);
            assert.equal((await post('text/plain')).status, 415);
            assert.equal(
                (await post('application/x-www-form-urlencoded')).status, 415
            );
            const { headers } = await post('text/plain');
            assert.equal(headers['x-content-type-options'], 'nosniff');
            assert.equal(headers['x-frame-options'], 'DENY');
            assert.equal(
                headers['cross-origin-resource-policy'], 'same-origin'
            );
            assert.equal(headers['x-powered-by'], undefined);
        });
    });

test('border: the address of mcp takes a page of this computer only',
    async () => {
        await serving(true, async port => {
            const post = (origin: string) => ask(port, 'POST', {
                Host: `127.0.0.1:${port}`, Origin: origin
            });
            assert.equal((await post('http://localhost:6274')).status, 200);
            assert.equal((await post('https://evil.example')).status, 403);
            assert.equal(
                (await post('http://localhost.evil.example')).status, 403
            );
        });
    });

test('border: the pages run only the scripts of pitjob', async () => {
    const root = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), 'pitjob-pages-')
    );
    await fs.promises.writeFile(path.join(root, 'index.html'), '<p>hi</p>');
    const app = new TestApp(routes => servePages(routes, root)).toExpress();
    const server = http.createServer(app);
    const port = await listen(server, 0);
    try {
        const page = await fetch(`http://127.0.0.1:${port}/jobs`);
        const policy = page.headers.get('content-security-policy') ?? '';
        assert.equal(await page.text(), '<p>hi</p>');
        assert.match(policy, /script-src 'self' 'wasm-unsafe-eval'(;|$)/);
        assert.match(policy, /frame-ancestors 'none'/);
        assert.match(policy, /object-src 'none'/);
    } finally {
        server.close();
        server.closeAllConnections();
        await fs.promises.rm(root, { recursive: true, force: true });
    }
});

test('border: the page has no script written in it', async () => {
    const html = await fs.promises.readFile(
        path.join(ROOT, '../ui/web/index.html'), 'utf8'
    );
    assert.deepEqual(
        [...html.matchAll(/<script(?![^>]*\bsrc=)/g)].map(String), []
    );
});

async function answering(t: TestContext) {
    const app = new TestApp(routes => {
        routes.get('/health', (req, res) => {
            res.status(req.query.sick ? 503 : 200).json({ ok: true });
        });
        routes.get('/jobs', (_req, res) => {
            res.json({ ok: true });
        });
        routes.get('/broken', () => {
            throw new Error('it broke');
        });
        routes.get('/slow', (_req, res) => {
            res.write('a');
        });
    }).toExpress();
    const server = http.createServer(app);
    const url = `http://127.0.0.1:${await listen(server, 0)}`;
    t.after(() => {
        server.close();
        server.closeAllConnections();
    });
    const get = async (
        route: string, headers: Record<string, string> = {}
    ): Promise<void> => {
        await ask(Number(new URL(url).port), 'GET', headers, '', route);
    };
    return { url, get };
}

test('log: one line per request, and how bad it was', async t => {
    const { wait } = logged(t);
    const { get } = await answering(t);
    await get('/jobs?page=2');
    await wait(1);
    await get('/nothing');
    await wait(2);
    await get('/broken');
    await wait(3);
    await get('/jobs', { Host: 'evil.example' });
    assert.deepEqual(await wait(4), [
        'log [api] GET /jobs?page=2 : http=200',
        'warn [api] GET /nothing : http=404',
        'error [api] GET /broken : http=500',
        'warn [api] GET /jobs : http=403'
    ]);
});

test('log: health and the parts of a page speak only when they fail',
    async t => {
        const { wait } = logged(t);
        const { get } = await answering(t);
        await get('/health');
        await get('/jobs', { 'Sec-Fetch-Dest': 'script' });
        await get('/health?sick=1');
        await wait(1);
        await get('/lost.js', { 'Sec-Fetch-Dest': 'script' });
        await wait(2);
        env.debug = true;
        await get('/health');
        assert.deepEqual(await wait(3), [
            'error [api] GET /health?sick=1 : http=503',
            'warn [api] GET /lost.js : http=404',
            'log [api] GET /health : http=200'
        ]);
    });

test('log: a broken body is not written down', async t => {
    const { all, wait } = logged(t);
    const app = new TestApp(() => {}).toExpress();
    const server = http.createServer(app);
    t.after(() => server.close());
    const port = await listen(server, 0);
    const { status } = await fetch(`http://127.0.0.1:${port}/thing`, {
        method: 'POST', body: 'a-secret',
        headers: { 'Content-Type': 'application/json' }
    });
    assert.equal(status, 400);
    assert.deepEqual(await wait(1), ['warn [api] POST /thing : http=400']);
    assert.doesNotMatch(all.join(), /a-secret/);
});

test('log: a client that leaves before the end is logged', async t => {
    const { wait } = logged(t);
    const { url } = await answering(t);
    const leaving = new AbortController();
    await fetch(`${url}/slow`, { signal: leaving.signal });
    leaving.abort();
    assert.deepEqual(await wait(1), ['log [api] GET /slow : closed']);
});
