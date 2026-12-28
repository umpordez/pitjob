import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { listen } from '../apps/shared/http.js';

const DATABASE = `${process.env.TEST_DATABASE_URL
    ?? 'postgres://localhost/pitjob_test'}_launch`;

async function freePort(): Promise<number> {
    const server = http.createServer();
    await listen(server, 0);
    const { port } = server.address() as AddressInfo;
    await new Promise(resolve => server.close(resolve));
    return port;
}

const isUp = (port: number) => fetch(`http://127.0.0.1:${port}/health`)
    .then(() => true, () => false);

test('pitjob starts both apps, shows both and stops both', async t => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pitjob-'));
    const site = await freePort();
    const jobhunter = await freePort();
    const child = spawn(process.execPath, [
        '--import', 'tsx', 'server/cli.ts', '--no-open',
        '--port', String(site),
        '--db', DATABASE
    ], {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
            ...process.env,
            XDG_CONFIG_HOME: folder,
            JOBHUNTER_HTTP_PORT: String(jobhunter),
            PITJOB_NO_UPDATE_CHECK: '1'
        }
    });
    const ended = new Promise<number | null>(resolve => {
        child.once('exit', resolve);
    });
    t.after(() => {
        child.kill('SIGTERM');
        fs.rmSync(folder, { recursive: true });
    });
    let shown = '';
    for (const stream of [child.stdout, child.stderr]) {
        stream.on('data', data => {
            shown += String(data);
        });
    }
    const until = async (text: string) => {
        const limit = Date.now() + 30_000;
        while (!shown.includes(text) && Date.now() < limit) {
            await sleep(50);
        }
        assert.ok(shown.includes(text), `${text} in:\n${shown}`);
    };

    await until(`jobhunter on port ${jobhunter}`);
    await until(`http://localhost:${site}`);
    await fetch(`http://127.0.0.1:${site}/api/hunts`);
    await until('[api] GET /api/hunts');
    await fetch(`http://127.0.0.1:${jobhunter}/nothing`);
    await until('[jobhunter] GET /nothing');

    child.kill('SIGTERM');
    assert.equal(await ended, 0);
    assert.deepEqual(
        await Promise.all([isUp(site), isUp(jobhunter)]), [false, false]
    );
});
