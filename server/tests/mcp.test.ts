import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { text } from 'node:stream/consumers';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import {
    StreamableHTTPClientTransport, type Client
} from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import knex from 'knex';
import { z } from 'zod';
import { makeMcp } from '#apps/mcp/app.js';
import { McpHttpApp } from '#apps/mcp/http.js';
import { listen } from '#apps/shared/http-app.js';
import { HttpError } from '#core/errors.js';
import { ROOT, VERSION } from '#core/root.js';
import { withUsualPlaces } from '#core/ai/engines/claude-code.js';
import { failure, makeCommands, type Command } from '#core/ai/commands/index.js';
import { asConfig, asLine } from '#shared/mcp.js';
import { resources } from '../../ui/web/src/i18n/locales/index.js';
import { askWith, connected, told } from './mcp-client.js';

const double: Command = {
    name: 'double', about: 'Doubles', changes: false,
    input: z.object({ n: z.number() }),
    detail: input => String((input as { n: number }).n),
    run: async input => z.object({ n: z.number() }).parse(input).n * 2
};

const gone: Command = {
    ...double, name: 'gone', changes: true,
    run: async () => {
        throw new HttpError('notFound', 404);
    }
};

const slow: Command = {
    ...double, name: 'slow',
    run: (_input, signal) => new Promise((_done, stop) => {
        signal.addEventListener('abort', () => stop(signal.reason));
    })
};

const fakes = () => makeMcp([double, gone, slow]);

for (const mode of ['auto', 'legacy'] as const) {
    test(`mcp: an app of the ${mode} kind meets pitjob`, async () => {
        const client = await connected(fakes(), mode);
        assert.equal(client.getProtocolEra(),
            mode === 'auto' ? 'modern' : 'legacy');
        assert.deepEqual(client.getServerVersion(),
            { name: 'pitjob', version: VERSION });
        assert.match(client.getInstructions() ?? '', /find_jobs/);
        const called = await client.callTool({
            name: 'double', arguments: { n: 21 }
        });
        assert.deepEqual(told(called), { text: '42', isError: false });
        await client.close();
    });
}

test('mcp: every tool of the app is listed, with what it takes', async () => {
    const db = knex({ client: 'pg', connection: { database: 'none' } });
    const tools = makeCommands(db, {
        start: async () => {
            throw new HttpError('hunterDown', 503);
        }
    });
    const client = await connected(makeMcp(tools));
    const { tools: listed } = await client.listTools();
    assert.deepEqual(
        listed.map(tool => tool.name),
        [...tools.map(tool => tool.name), 'wait_for']
    );
    const { chat: { did }, mcp: { tools: can } } = resources.en.translation as
        unknown as Record<string, Record<string, Record<string, string>>>;
    for (const { name, description = '', inputSchema } of listed
        .filter(tool => tool.name !== 'wait_for')) {
        assert.equal(inputSchema.type, 'object', name);
        assert.ok(description.length > 40, name);
        assert.ok(did?.[name], `chat.did.${name}`);
        assert.ok(can?.[name], `mcp.tools.${name}`);
    }
    const hints = (name: string) =>
        listed.find(tool => tool.name === name)?.annotations;
    assert.deepEqual(hints('find_jobs'), {
        readOnlyHint: true, destructiveHint: false, openWorldHint: false
    });
    assert.deepEqual(hints('change_profile'), {
        readOnlyHint: false, destructiveHint: true, openWorldHint: false
    });
    assert.deepEqual(hints('add_job'), {
        readOnlyHint: false, destructiveHint: false, openWorldHint: true
    });
    assert.deepEqual(
        listed.find(tool => tool.name === 'find_jobs')
            ?.inputSchema.required ?? [], []
    );
    await client.close();
    await db.destroy();
});

test('mcp: a tool that fails says what to do', async () => {
    const client = await connected(fakes());
    const missing = told(await client.callTool({
        name: 'gone', arguments: { n: 1 }
    }));
    assert.ok(missing.isError);
    assert.match(missing.text, /^notFound: .*find_jobs/);
    const wrong = told(await client.callTool({
        name: 'double', arguments: { n: 'x' }
    }));
    assert.ok(wrong.isError);
    await assert.rejects(client.callTool({ name: 'erase', arguments: {} }));
    await client.close();
});

test('mcp: a cancelled call stops the work', async () => {
    const mcp = fakes();
    const client = await connected(mcp);
    const abort = new AbortController();
    const call = client.callTool(
        { name: 'slow', arguments: { n: 1 } }, { signal: abort.signal }
    );
    setTimeout(() => abort.abort(), 50);
    await assert.rejects(call);
    await mcp.settled();
    await client.close();
});

test('mcp: what is slow is waited for, and made once', async () => {
    let runs = 0;
    const { promise, resolve } = Promise.withResolvers<string>();
    const pack: Command = {
        ...double, name: 'pack', changes: true,
        run: async (_input, signal) => {
            runs += 1;
            const made = await promise;
            signal.throwIfAborted();
            return { made };
        }
    };
    const client = await connected(makeMcp([pack], undefined, 30));
    const call = async (name: string, args: Record<string, unknown>) =>
        told(await client.callTool({ name, arguments: args }));
    const working = z.object({ status: z.literal('working'), id: z.uuid() });
    const idIn = ({ text: said }: { text: string }) =>
        working.parse(JSON.parse(said)).id;

    const id = idIn(await call('pack', { n: 1 }));
    assert.equal(idIn(await call('wait_for', { id })), id);
    assert.equal(idIn(await call('pack', { n: 1 })), id);

    const abort = new AbortController();
    const waiting = client.callTool(
        { name: 'wait_for', arguments: { id } }, { signal: abort.signal }
    );
    abort.abort();
    await assert.rejects(waiting);

    resolve('yes');
    const done = { text: '{"made":"yes"}', isError: false };
    assert.deepEqual(await call('wait_for', { id }), done);
    assert.deepEqual(await call('wait_for', { id }), done);
    assert.equal(runs, 1);

    const lost = await call('wait_for', { id: crypto.randomUUID() });
    assert.ok(lost.isError);
    assert.match(lost.text, /^notFound: /);
    await client.close();
});

test('mcp: a file goes to a card, also when it takes long', async () => {
    const { promise, resolve } = Promise.withResolvers<object>();
    const made = { file: 'sayk-a.json', pack: { kind: 'sayk-pack' } };
    const packs: Command = {
        ...double, name: 'packs', gives: 'pack', run: async () => made
    };
    const late: Command = { ...packs, name: 'late', run: () => promise };
    const client = await connected(
        makeMcp([double, packs, late], undefined, 50)
    );
    const card = 'ui://pitjob/file.html';
    const { tools } = await client.listTools();
    assert.deepEqual(
        tools.map(({ name, _meta }) =>
            [name, z.object({ ui: z.object({ resourceUri: z.string() }) })
                .safeParse(_meta).data?.ui.resourceUri]),
        [['double', undefined], ['packs', card], ['late', card],
            ['wait_for', undefined]]
    );
    const { contents: [page] } = await client.readResource({ uri: card });
    assert.equal(page?.mimeType, 'text/html;profile=mcp-app');

    const file = { name: made.file, text: JSON.stringify(made.pack) };
    const call = (name: string, input: Record<string, unknown>) =>
        client.callTool({ name, arguments: input });
    const now = await call('packs', { n: 1 });
    assert.deepEqual(now._meta?.['pitjob/file'], file);
    assert.deepEqual(JSON.parse(told(now).text), made);

    const working = await call('late', { n: 1 });
    const id = working._meta?.['pitjob/working'];
    assert.equal(JSON.parse(told(working).text).id, id);
    resolve(made);
    const then = await call('wait_for', { id });
    assert.deepEqual(then._meta?.['pitjob/file'], file);
    await client.close();
});

test('mcp: changes run one at a time, across the calls', async () => {
    const seen: string[] = [];
    const change: Command = {
        ...double, name: 'change', changes: true,
        run: async input => {
            const { n } = z.object({ n: z.number() }).parse(input);
            seen.push(`in ${n}`);
            await sleep(20);
            seen.push(`out ${n}`);
        }
    };
    const client = await connected(makeMcp([change]));
    await Promise.all([1, 2].map(n =>
        client.callTool({ name: 'change', arguments: { n } })));
    assert.deepEqual(
        seen.map(one => one.split(' ')[0]), ['in', 'out', 'in', 'out']
    );
    await client.close();
});

test('mcp: ways to start, and what can be opened', async () => {
    const db = knex({ client: 'pg', connection: { database: 'none' } });
    const client = await connected(makeMcp(makeCommands(db, {
        start: async () => {
            throw new HttpError('hunterDown', 503);
        }
    })));
    const { prompts } = await client.listPrompts();
    const prep = prompts.find(prompt => prompt.name === 'prepare_interview');
    assert.equal(prep?.arguments?.length, 1);

    const id = crypto.randomUUID();
    const { messages: [first] } = await client.getPrompt({
        name: 'prepare_interview', arguments: { id }
    });
    assert.equal(first?.role, 'user');
    assert.ok(JSON.stringify(first?.content).includes(id));
    await assert.rejects(client.getPrompt({ name: 'prepare_interview' }));

    const { resources: open } = await client.listResources();
    assert.deepEqual(open.map(one => one.uri),
        ['pitjob://profile', 'pitjob://answers', 'ui://pitjob/file.html']);
    await assert.rejects(client.readResource({ uri: 'pitjob://settings' }));
    await client.close();
    await db.destroy();
});

test('mcp over http: from this computer only', async () => {
    const server = http.createServer(
        new McpHttpApp(fakes(), async () => ({ database: 'x' })).toExpress()
    );
    const url = `http://127.0.0.1:${await listen(server, 0)}`;
    const hello = (origin: string) => fetch(`${url}/mcp`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json', Origin: origin,
            Accept: 'application/json, text/event-stream'
        },
        body: JSON.stringify({
            jsonrpc: '2.0', id: 1, method: 'initialize', params: {
                protocolVersion: '2025-06-18', capabilities: {},
                clientInfo: { name: 'test', version: '1' }
            }
        })
    });
    try {
        for (const mode of ['auto', 'legacy'] as const) {
            const client = askWith(mode);
            await client.connect(
                new StreamableHTTPClientTransport(new URL(`${url}/mcp`))
            );
            const called = await client.callTool({
                name: 'double', arguments: { n: 5 }
            });
            assert.equal(told(called).text, '10');
            await client.close();
        }
        assert.equal((await hello('https://evil.example')).status, 403);
        assert.equal((await hello('http://localhost:5858')).status, 200);
        assert.equal((await fetch(`${url}/mcp`)).status, 405);
        assert.deepEqual(await (await fetch(`${url}/health`)).json(),
            { ok: true, database: 'x' });
    } finally {
        server.close();
        server.closeAllConnections();
    }
});

const NOWHERE = 'postgres://127.0.0.1:1/none';

async function launched(
    command: string, args: string[], cwd: string, mode: 'auto' | 'legacy'
): Promise<Client> {
    const client = askWith(mode);
    await client.connect(new StdioClientTransport({
        command, args, cwd, stderr: 'ignore'
    }));
    return client;
}

for (const mode of ['auto', 'legacy'] as const) {
    test(`pitjob mcp: what to paste runs from any folder (${mode})`,
        async () => {
            const { out } = await pitjob(['mcp', '--help', '--db', NOWHERE]);
            const from = out.indexOf('{');
            const { mcpServers: { pitjob: { command, args } } } = JSON.parse(
                out.slice(from, out.indexOf('\n\n', from))
            );
            const client = await launched(command, args, '/', mode);
            assert.ok((await client.listTools()).tools.length > 10);
            const failed = told(await client.callTool({
                name: 'find_jobs', arguments: {}
            }));
            assert.ok(failed.isError);
            assert.match(failed.text, /PostgreSQL is not answering/);
            await client.close();
        });
}

function pitjob(args: string[], input = ''): Promise<{
    out: string; err: string; code: number | null;
}> {
    const child = spawn(
        process.execPath, ['--import', 'tsx', 'cli.ts', ...args],
        { cwd: ROOT, env: { ...process.env, MCP_HTTP_PORT: '0' } }
    );
    child.stdin.end(input);
    return Promise.all([
        text(child.stdout), text(child.stderr),
        new Promise<number | null>(done => child.on('close', done))
    ]).then(([out, err, code]) => ({ out, err, code }));
}

test('pitjob mcp --help: what to paste runs from anywhere', async () => {
    const database = 'postgres://localhost/of the site';
    const { out, code } = await pitjob(['mcp', '--help', '--db', database]);
    assert.equal(code, 0);
    const from = out.indexOf('{');
    const config = JSON.parse(out.slice(from, out.indexOf('\n\n', from)));
    const { command, args } = config.mcpServers.pitjob;
    assert.equal(command, process.execPath);
    assert.deepEqual(args.slice(-3), ['mcp', '--db', database]);
    assert.ok(args.some((one: string) => one.endsWith('cli.ts')));
    assert.ok(out.includes(
        `claude mcp add pitjob -- pitjob mcp --db '${database}'`
    ));
    assert.match(out, /claude mcp add --transport http pitjob http:/);
});

test('pitjob mcp --http: does not start on a database it cannot use',
    async () => {
        const none = await pitjob([
            'mcp', '--http', '--db', 'postgres://127.0.0.1:1/none'
        ]);
        assert.equal(none.code, 1);
        assert.match(none.err, /PostgreSQL is not answering/);
        assert.equal(none.out, '');

        const wrong = await pitjob(['mcp', '--http', '--db', 'banana']);
        assert.equal(wrong.code, 1);
        assert.match(wrong.err, /not the address of a database/);
    });

test('pitjob mcp: a --db that is no address is said so, in the answer',
    async () => {
        const client = await launched(process.execPath, [
            '--import', 'tsx', 'cli.ts', 'mcp', '--db', 'banana'
        ], ROOT, 'auto');
        const failed = told(await client.callTool({
            name: 'find_jobs', arguments: {}
        }));
        assert.ok(failed.isError);
        assert.match(failed.text, /not the address of a database/);
        await client.close();
    });

test('mcp: what failed ends with what to do, once', () => {
    const empty = failure(new HttpError('noProfile', 409, 'It is empty'));
    assert.match(empty, /^noProfile: It is empty\. .*resume/);
    const down = failure(new HttpError('hunterDown', 503, 'Port 1 is taken.'));
    assert.match(down, /^hunterDown: Port 1 is taken\. .*pitjob doctor/);
    assert.ok(!down.includes('..'));
});

test('mcp: the line and the config to paste', () => {
    assert.equal(
        asLine(['/usr/bin/node', '/My Apps/pitjob', 'mcp', "it's"]),
        "/usr/bin/node '/My Apps/pitjob' mcp 'it'\\''s'"
    );
    assert.deepEqual(JSON.parse(asConfig('node', ['mcp'])), {
        mcpServers: { pitjob: { command: 'node', args: ['mcp'] } }
    });
});

test('claude is looked for where an app with a short PATH does not look',
    () => {
        const { PATH = '' } = withUsualPlaces({ PATH: '/usr/bin' });
        const places = PATH.split(path.delimiter);
        assert.equal(places[0], '/usr/bin');
        assert.ok(places.includes(path.dirname(process.execPath)));
        assert.ok(places.some(place => place.endsWith('.local/bin')));
        assert.equal(new Set(places).size, places.length);
    });
