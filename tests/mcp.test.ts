import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { text } from 'node:stream/consumers';
import { test } from 'node:test';
import knex from 'knex';
import { z } from 'zod';
import { makeMcp } from '../server/apps/mcp/app.js';
import { makeMcpHttp } from '../server/apps/mcp/http.js';
import { VERSIONS, type Reply } from '../server/apps/mcp/server.js';
import { serveStdio } from '../server/apps/mcp/stdio.js';
import { listen } from '../server/apps/shared/http.js';
import { HttpError } from '../server/core/errors.js';
import { ROOT, VERSION } from '../server/core/root.js';
import { withUsualPlaces } from '../server/core/ai/claude-code.js';
import { failure, makeTools, type Tool } from '../server/core/tools.js';
import { asConfig, asLine } from '../shared/mcp.js';
import { resources } from '../web/src/i18n/locales/index.js';

const double: Tool = {
    name: 'double', about: 'Doubles', changes: false,
    input: z.object({ n: z.number() }),
    detail: input => String((input as { n: number }).n),
    run: async input => z.object({ n: z.number() }).parse(input).n * 2
};

const gone: Tool = {
    ...double, name: 'gone', changes: true,
    run: async () => {
        throw new HttpError('notFound', 404);
    }
};

const slow: Tool = {
    ...double, name: 'slow',
    run: (_input, signal) => new Promise((_done, stop) => {
        signal.addEventListener('abort', () => stop(signal.reason));
    })
};

const fakes = () => makeMcp([double, gone, slow]);

const ask = (id: number, method: string, params?: object) =>
    ({ jsonrpc: '2.0', id, method, params });

const hello = ask(1, 'initialize', {
    protocolVersion: '2025-06-18', capabilities: {},
    clientInfo: { name: 'test', version: '1' }
});

function told(reply: Reply | null): { text: string; isError: boolean } {
    const { content: [{ text }], isError } = reply?.result as {
        content: { text: string }[]; isError: boolean;
    };
    return { text, isError };
}

test('mcp: says who it is, in the version the app speaks', async () => {
    const mcp = fakes();
    const { result } = await mcp.receive(hello) as { result: {
        protocolVersion: string; instructions: string;
        serverInfo: object; capabilities: object;
    } };
    assert.equal(result.protocolVersion, '2025-06-18');
    assert.deepEqual(result.serverInfo, { name: 'pitjob', version: VERSION });
    assert.deepEqual(Object.keys(result.capabilities),
        ['tools', 'resources', 'prompts']);
    assert.match(result.instructions, /find_jobs/);

    const next = await mcp.receive(ask(2, 'initialize', {
        protocolVersion: '2099-01-01'
    })) as { result: { protocolVersion: string } };
    assert.equal(next.result.protocolVersion, VERSIONS[0]);

    assert.deepEqual((await mcp.receive(ask(3, 'ping')))?.result, {});
    assert.equal(await mcp.receive({
        jsonrpc: '2.0', method: 'notifications/initialized'
    }), null);
});

test('mcp: every tool of the app is listed, with what it takes', async () => {
    const db = knex({ client: 'pg', connection: { database: 'none' } });
    const tools = makeTools(db, {
        start: async () => {
            throw new HttpError('hunterDown', 503);
        }
    });
    const mcp = makeMcp(tools);
    const { result } = await mcp.receive(ask(1, 'tools/list')) as {
        result: { tools: {
            name: string; description: string;
            inputSchema: { type: string; properties: object };
            annotations: { readOnlyHint: boolean };
        }[]; };
    };
    assert.deepEqual(
        result.tools.map(tool => tool.name), tools.map(tool => tool.name)
    );
    for (const tool of ['find_jobs', 'read_jobs', 'change_jobs', 'save_draft',
        'read_profile', 'change_profile', 'read_answers', 'start_hunt']) {
        assert.ok(result.tools.some(one => one.name === tool), tool);
    }
    const { chat: { did }, mcp: { tools: can } } = resources.en.translation as
        unknown as Record<string, Record<string, Record<string, string>>>;
    for (const tool of result.tools) {
        assert.equal(tool.inputSchema.type, 'object', tool.name);
        assert.ok(tool.inputSchema.properties, tool.name);
        assert.ok(!('$schema' in tool.inputSchema), tool.name);
        assert.ok(tool.description.length > 40, tool.name);
        assert.ok(did[tool.name], `chat.did.${tool.name}`);
        assert.ok(can[tool.name], `mcp.tools.${tool.name}`);
    }
    const hint = (name: string) => result.tools
        .find(tool => tool.name === name)?.annotations.readOnlyHint;
    assert.equal(hint('find_jobs'), true);
    assert.equal(hint('change_jobs'), false);
    const find = result.tools[0].inputSchema as { required?: string[] };
    assert.deepEqual(find.required ?? [], []);
    await db.destroy();
});

test('mcp: a tool runs, and one that fails says what to do', async () => {
    const mcp = fakes();
    const call = (id: number, name: string, input: object) =>
        mcp.receive(ask(id, 'tools/call', { name, arguments: input }));

    assert.deepEqual(
        told(await call(1, 'double', { n: 21 })),
        { text: '42', isError: false }
    );
    const missing = told(await call(2, 'gone', { n: 1 }));
    assert.ok(missing.isError);
    assert.match(missing.text, /^notFound: .*find_jobs/);
    const wrong = told(await call(3, 'double', { n: 'x' }));
    assert.ok(wrong.isError);
    assert.match(wrong.text, /^invalid: /);

    const none = await call(4, 'erase', {});
    assert.equal(none?.error?.code, -32602);
    assert.equal((await mcp.receive(ask(5, 'jobs/erase')))?.error?.code,
        -32601);
    assert.equal((await mcp.receive({ id: 6 }))?.error?.code, -32600);
});

test('mcp: a cancelled call stops, and is not answered', async () => {
    const mcp = fakes();
    const running = mcp.receive(
        ask(7, 'tools/call', { name: 'slow', arguments: { n: 1 } })
    );
    await mcp.receive({
        jsonrpc: '2.0', method: 'notifications/cancelled',
        params: { requestId: 7 }
    });
    assert.equal(await running, null);
});

test('mcp: ways to start, and what can be opened', async () => {
    const db = knex({ client: 'pg', connection: { database: 'none' } });
    const mcp = makeMcp(makeTools(db, { start: async () => {
        throw new HttpError('hunterDown', 503);
    } }));
    const { result: listed } = await mcp.receive(ask(1, 'prompts/list')) as {
        result: { prompts: { name: string; arguments: object[] }[] };
    };
    const prep = listed.prompts
        .find(prompt => prompt.name === 'prepare_interview');
    assert.equal(prep?.arguments.length, 1);

    const id = crypto.randomUUID();
    const { result: got } = await mcp.receive(ask(2, 'prompts/get', {
        name: 'prepare_interview', arguments: { id }
    })) as { result: {
        messages: { role: string; content: { text: string } }[];
    }; };
    assert.equal(got.messages[0].role, 'user');
    assert.ok(got.messages[0].content.text.includes(id));
    assert.equal((await mcp.receive(ask(3, 'prompts/get', {
        name: 'prepare_interview'
    })))?.error?.code, -32602);

    const { result: open } = await mcp.receive(ask(4, 'resources/list')) as {
        result: { resources: { uri: string }[] };
    };
    assert.deepEqual(open.resources.map(one => one.uri),
        ['pitjob://profile', 'pitjob://answers']);
    assert.equal((await mcp.receive(ask(5, 'resources/read', {
        uri: 'pitjob://settings'
    })))?.error?.code, -32002);
    await db.destroy();
});

test('mcp over stdio: one answer per line, and nothing else', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const serving = serveStdio(fakes(), input, output);
    input.end([
        JSON.stringify(hello),
        '{"jsonrpc":"2.0","method":"notifications/initialized"}',
        'not json',
        '',
        JSON.stringify(ask(2, 'tools/call', {
            name: 'double', arguments: { n: 4 }
        }))
    ].join('\n'));
    await serving;
    output.end();
    const replies = (await text(output)).trim().split('\n')
        .map(line => JSON.parse(line) as Reply);
    assert.deepEqual(
        replies.map(reply => reply.id).sort(), [1, 2, null].sort()
    );
    assert.equal(replies.find(reply => reply.id === null)?.error?.code,
        -32700);
    assert.equal(told(replies.find(reply => reply.id === 2) ?? null).text, '8');
});

test('mcp over http: a POST per message, from this computer only',
    async () => {
        const server = http.createServer(
            makeMcpHttp(fakes(), async () => ({ database: 'x' }))
        );
        const url = `http://127.0.0.1:${await listen(server, 0)}`;
        const post = (body: object, headers: Record<string, string> = {}) =>
            fetch(`${url}/mcp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...headers },
                body: JSON.stringify(body)
            });
        try {
            const first = await post(hello);
            assert.equal(first.status, 200);
            assert.ok(first.headers.get('mcp-session-id'));
            assert.equal((await first.json()).result.serverInfo.name,
                'pitjob');

            const noted = await post({
                jsonrpc: '2.0', method: 'notifications/initialized'
            });
            assert.equal(noted.status, 202);

            const called = await post(ask(2, 'tools/call', {
                name: 'double', arguments: { n: 5 }
            }), { 'MCP-Protocol-Version': '2025-06-18' });
            assert.equal(told(await called.json()).text, '10');

            const page = await post(hello, { Origin: 'https://evil.example' });
            assert.equal(page.status, 403);
            const local = await post(hello, {
                Origin: 'http://localhost:5858'
            });
            assert.equal(local.status, 200);
            const old = await post(hello, { 'MCP-Protocol-Version': '1999' });
            assert.equal(old.status, 400);

            const stream = await fetch(`${url}/mcp`);
            assert.equal(stream.status, 405);
            assert.equal(stream.headers.get('allow'), 'POST');
            assert.deepEqual(await (await fetch(`${url}/health`)).json(),
                { ok: true, database: 'x' });
        } finally {
            server.close();
            server.closeAllConnections();
        }
    });

test('pitjob mcp: starts with no database, and prints only the protocol',
    async () => {
        const child = spawn(process.execPath, [
            '--import', 'tsx', 'cli.ts', 'mcp',
            '--db', 'postgres://127.0.0.1:1/none'
        ], { cwd: ROOT, stdio: ['pipe', 'pipe', 'ignore'] });
        child.stdin.end([
            hello, ask(2, 'tools/list'),
            ask(3, 'tools/call', { name: 'find_jobs', arguments: {} })
        ].map(message => JSON.stringify(message)).join('\n'));
        const [out, code] = await Promise.all([
            text(child.stdout),
            new Promise(done => child.on('close', done))
        ]);
        assert.equal(code, 0);
        const replies = out.trim().split('\n')
            .map(line => JSON.parse(line) as Reply);
        assert.deepEqual(replies.map(reply => reply.id).sort(), [1, 2, 3]);
        assert.ok(replies.every(reply => reply.jsonrpc === '2.0'));
        const failed = told(replies.find(reply => reply.id === 3) ?? null);
        assert.ok(failed.isError);
        assert.match(failed.text, /PostgreSQL is not answering/);
    });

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
        const { out, code } = await pitjob(
            ['mcp', '--db', 'banana'], JSON.stringify(ask(1, 'tools/call', {
                name: 'find_jobs', arguments: {}
            }))
        );
        assert.equal(code, 0);
        const failed = told(JSON.parse(out) as Reply);
        assert.ok(failed.isError);
        assert.match(failed.text, /not the address of a database/);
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
