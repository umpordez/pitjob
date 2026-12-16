import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { Answers } from '../server/apps/api/agent/answers.js';
import type { ChatEvent } from '../shared/chat.js';

test('an answer outlives the page that asked for it', async () => {
    const answers = new Answers();
    const app = express();
    app.get('/', (_req, res) => answers.follow('a', res));
    const server = app.listen(0, '127.0.0.1');
    await new Promise(done => server.once('listening', done));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
        let finish = (_event: ChatEvent) => {};
        answers.start('a', (send, signal) => {
            send({ type: 'doing', tool: 'thinking', detail: '' });
            signal.addEventListener('abort', () => finish({ type: 'stopped' }));
            return new Promise(done => {
                finish = done;
            });
        });
        assert.throws(() => answers.start('a', async () => {
            throw new Error('never runs');
        }), /still answering/);

        // The first page closes in the middle.
        const page = new AbortController();
        await fetch(url, { signal: page.signal });
        page.abort();
        assert.ok(answers.has('a'));

        // The next one gets what it missed, and the end.
        const next = await fetch(url);
        answers.stop('a');
        const lines = (await next.text()).trim().split('\n');
        assert.deepEqual(
            lines.map(line => JSON.parse(line).type), ['doing', 'stopped']
        );
        assert.ok(!answers.has('a'));
    } finally {
        server.close();
        server.closeAllConnections();
    }
});
