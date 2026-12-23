import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { VERSION } from '../../core/root.js';
import { errorText } from '../../core/util.js';
import { logRequest } from '../shared/request-log.js';
import type { Mcp } from './server.js';

const OPENAI = 'https://api.openai.com';
const BATCH = 25;
const POLL_WAIT = 15_000;
const POLL_LIMIT = 60_000;
const CALL_LIMIT = 120_000;
const FIRST_WAIT = 1000;
const LONGEST_WAIT = 60_000;
const LONGEST_NAME = 64;
const HINT = 'X-Tunnel-Shard-Token';
const REFUSED = [401, 403, 404];
const TRY_AGAIN = [408, 429, 502, 503, 504];
const UNITS: Record<string, number> = {
    ns: 1e-6, us: 1e-3, ms: 1, s: 1000, m: 60_000, h: 3_600_000
};

const id = z.union([z.string(), z.number()]);

const command = z.object({
    request_id: z.string(),
    shard_token: z.string(),
    command_type: z.string(),
    channel: z.string().nullish(),
    response_timeout: z.string().nullish().catch(null),
    headers: z.record(z.string(), z.array(z.string())).nullish(),
    jsonrpc: z.looseObject({ id: id.optional() }).nullish()
});

const batch = z.object({ commands: z.array(z.unknown()) });
const about = z.object({ name: z.string() });
const called = z.object({
    method: z.literal('tools/call'), params: about
});

type Command = z.infer<typeof command>;

interface Answer {
    resp_type: string;
    resp_code: number;
    resp_json?: object;
    resp_headers?: Record<string, string[]>;
}

export interface OpenAiTunnel {
    tunnel: string;
    key: string;
    base?: string;
}

export class TunnelRefused extends Error {}

export function tunnelIn(text: string): string | undefined {
    return /\btunnel_(?:[a-z0-9]{4}_)?[a-z0-9]{32}\b/.exec(text)?.[0];
}

export function limitOf(timeout: string | null | undefined): number {
    const [, amount, unit = ''] =
        /^(\d+)(ns|us|ms|s|m|h)$/.exec(timeout ?? '') ?? [];
    return amount === undefined
        ? CALL_LIMIT
        : Math.min(Number(amount) * (UNITS[unit] ?? 1), CALL_LIMIT);
}

const safeName = (name: string): string =>
    name.replace(/[^\w./-]/g, '').slice(0, LONGEST_NAME);

function nameOf({ command_type: type, jsonrpc }: Command): string {
    const { method } = jsonrpc ?? {};
    const tool = called.safeParse(jsonrpc).data?.params.name;
    return [typeof method === 'string' ? method : type, tool ?? '']
        .map(safeName).filter(Boolean).join(' ');
}

function waitFor(tries: number, response?: Response): number {
    const asked = Number(response?.headers.get('Retry-After')) * 1000 || 0;
    const wait = FIRST_WAIT * 2 ** Math.min(tries, 6);
    return Math.min(
        Math.max(asked, wait * (0.5 + Math.random() / 2)), LONGEST_WAIT
    );
}

function answerIn(text: string, asked: string | number): object | undefined {
    const parts = text.trimStart().startsWith('{')
        ? [text]
        : text.split(/\r?\n\r?\n/).map(event => event.split(/\r?\n/)
            .filter(line => line.startsWith('data:'))
            .map(line => line.slice(5)).join('\n'));
    return parts.filter(part => part.trim())
        .map(part => z.looseObject({ id: id.nullish() })
            .parse(JSON.parse(part)))
        .find(message => !('method' in message)
            && (message.id === asked || message.id === null
                || message.id === undefined));
}

const failed = (asked: string | number): Answer => ({
    resp_type: 'jsonrpc_response', resp_code: 502,
    resp_json: {
        jsonrpc: '2.0', id: asked,
        error: { code: -32603, message: 'pitjob could not answer' }
    }
});

function makeAnswer(mcp: Mcp) {
    const { fetch: serve } = createMcpHandler(() => mcp.server());

    return async (
        { command_type: type, jsonrpc, headers }: Command, signal: AbortSignal
    ): Promise<Answer | undefined> => {
        if (type === 'session_termination') {
            return { resp_type: 'session_termination_response',
                resp_code: 204 };
        }
        if (type !== 'jsonrpc' || !jsonrpc) {
            console.error(`[tunnel] a command pitjob does not know: ${type}`);
            return undefined;
        }
        const sent = new Headers({
            'Content-Type': 'application/json',
            Accept: 'application/json, text/event-stream'
        });
        for (const [name, values] of Object.entries(headers ?? {})) {
            if (/^mcp-/i.test(name)) {
                sent.set(name, values.join(', '));
            }
        }
        const response = await serve(new Request('http://127.0.0.1/mcp', {
            method: 'POST', headers: sent, signal,
            body: JSON.stringify(jsonrpc)
        }));
        const text = await response.text();
        if (jsonrpc.id === undefined) {
            return { resp_type: 'notify_ack', resp_code: response.status };
        }
        const found = answerIn(text, jsonrpc.id);
        return found
            ? {
                resp_type: 'jsonrpc_response', resp_code: response.status,
                resp_json: found,
                resp_headers: { 'Content-Type': ['application/json'] }
            }
            : failed(jsonrpc.id);
    };
}

export async function openTunnel(
    mcp: Mcp, { tunnel, key, base = OPENAI }: OpenAiTunnel, stop: AbortSignal
): Promise<{ name: string; ended: Promise<void> }> {
    const answer = makeAnswer(mcp);
    const working = new Set<Promise<void>>();
    const common = {
        Authorization: `Bearer ${key}`,
        'X-Tunnel-Client-Name': 'pitjob',
        'X-Tunnel-Client-Version': VERSION,
        'X-Tunnel-Client-Instance-Id': randomUUID(),
        'X-Tunnel-Client-Wire-Protocol-Version': '2026-08-25',
        'X-Tunnel-MCP-Server-Info':
            '{"version":1,"channels":[{"name":"main"}]}'
    };
    const ask = async (
        path: string, signal: AbortSignal, more: RequestInit = {},
        headers: Record<string, string> = {}
    ) => {
        const response = await fetch(`${base}/v1/tunnels/${tunnel}${path}`, {
            ...more, redirect: 'error', signal,
            headers: { ...common, ...headers }
        });
        if (REFUSED.includes(response.status) && path !== '/response') {
            throw new TunnelRefused(response.status === 404
                ? 'OpenAI does not know this tunnel. Look at its id'
                : 'OpenAI refused the key. It needs Tunnels Read and Use, '
                    + 'in the organization of the tunnel');
        }
        return response;
    };

    async function deliver(
        { request_id, channel, shard_token }: Command, given: Answer,
        signal: AbortSignal
    ): Promise<boolean> {
        const body = JSON.stringify({
            request_id, ...channel ? { channel } : {}, ...given
        });
        for (let tries = 0; ; tries++) {
            const response = await ask('/response', signal, {
                method: 'POST', body
            }, {
                'Content-Type': 'application/json', [HINT]: shard_token
            }).catch(err => {
                signal.throwIfAborted();
                console.error('[tunnel] the answer did not go:',
                    errorText(err));
                return undefined;
            });
            await response?.body?.cancel();
            if (response && !TRY_AGAIN.includes(response.status)) {
                if (!response.ok) {
                    console.error('[tunnel] OpenAI refused an answer: '
                        + `${response.status}`);
                }
                return response.ok;
            }
            await sleep(waitFor(tries, response), undefined, { signal });
        }
    }

    async function work(one: Command, until: AbortSignal): Promise<void> {
        const since = performance.now();
        const asked = one.jsonrpc?.id;
        let status: number | undefined;
        try {
            const given = await answer(one, until).catch(err => {
                until.throwIfAborted();
                console.error('[tunnel] a call failed:', errorText(err));
                return asked === undefined ? undefined : failed(asked);
            });
            until.throwIfAborted();
            if (given && await deliver(one, given, until)) {
                status = given.resp_code;
            }
        } finally {
            logRequest('tunnel', nameOf(one), { status, since });
        }
    }

    function take(data: unknown): void {
        const { success, data: one, error } = command.safeParse(data);
        if (!success) {
            console.error('[tunnel] a command came broken:', error.message);
            return;
        }
        const limit = limitOf(one.response_timeout);
        if (limit <= 0) {
            logRequest('tunnel', nameOf(one), {
                status: undefined, since: performance.now()
            });
            return;
        }
        const until = AbortSignal.any([
            stop, AbortSignal.timeout(Math.ceil(limit))
        ]);
        const ended = work(one, until)
            .catch(err => {
                if (!stop.aborted) {
                    console.error('[tunnel] a call was left without an '
                        + `answer: ${errorText(err)}`);
                }
            })
            .finally(() => working.delete(ended));
        working.add(ended);
    }

    async function listen(): Promise<void> {
        let hint: string | null = null;
        let tries = 0;
        while (!stop.aborted) {
            if (working.size >= BATCH) {
                await Promise.race(working);
                continue;
            }
            let response: Response | undefined;
            try {
                response = await ask(
                    `/poll?limit=${BATCH}&timeout_ms=${POLL_WAIT}`,
                    AbortSignal.any([stop, AbortSignal.timeout(POLL_LIMIT)]),
                    {}, hint ? { [HINT]: hint } : {}
                );
                if (![200, 204].includes(response.status)) {
                    await response.body?.cancel();
                    throw new Error(`OpenAI answered ${response.status}`);
                }
                const { commands } = response.status === 200
                    ? batch.parse(await response.json())
                    : { commands: [] };
                hint = response.headers.get(HINT) ?? hint;
                if (tries) {
                    console.log('[tunnel] connected again');
                }
                tries = 0;
                commands.forEach(take);
            } catch (err) {
                if (stop.aborted) {
                    break;
                }
                if (err instanceof TunnelRefused) {
                    throw err;
                }
                hint = null;
                if (!tries) {
                    console.error('[tunnel] the tunnel dropped, trying '
                        + `again: ${errorText(err)}`);
                }
                await sleep(waitFor(tries++, response), undefined, {
                    signal: stop
                }).catch(() => {});
            }
        }
        await Promise.all(working);
    }

    const first = await ask('', AbortSignal.any([
        stop, AbortSignal.timeout(POLL_WAIT)
    ]));
    if (!first.ok) {
        throw new Error(`OpenAI answered ${first.status}. Try again in a `
            + 'minute');
    }
    const { name } = about.parse(await first.json());
    return { name, ended: listen() };
}
