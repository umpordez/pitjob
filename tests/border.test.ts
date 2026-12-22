import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { servePages } from '../server/apps/api/app.js';
import {
    handleError, listen, makeApp, notFound
} from '../server/apps/shared/http.js';

interface Answer {
    status: number;
    headers: http.IncomingHttpHeaders;
}

function ask(
    port: number, method: string, headers: Record<string, string>,
    body = ''
): Promise<Answer> {
    return new Promise((resolve, reject) => {
        const request = http.request({
            host: '127.0.0.1', port, path: '/quit', method, headers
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

async function serving<T>(
    anyLocalPage: boolean, work: (port: number) => Promise<T>
): Promise<T> {
    const app = makeApp({ anyLocalPage });
    app.all('/quit', (_req, res) => {
        res.json({ ok: true });
    });
    app.use(notFound);
    app.use(handleError('test'));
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
    const app = makeApp();
    servePages(app, root);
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
    const html = await fs.promises.readFile('web/index.html', 'utf8');
    assert.deepEqual(
        [...html.matchAll(/<script(?![^>]*\bsrc=)/g)].map(String), []
    );
});
