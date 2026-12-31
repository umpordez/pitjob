import { createMcpHandler } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { Mcp } from './server.js';

const MAX_NAME_CHARS = 64;

const id = z.union([z.string(), z.number()]);

export const command = z.object({
    request_id: z.string(),
    shard_token: z.string(),
    command_type: z.string(),
    channel: z.string().nullish(),
    response_timeout: z.string().nullish().catch(null),
    headers: z.record(z.string(), z.array(z.string())).nullish(),
    jsonrpc: z.looseObject({ id: id.optional() }).nullish()
});

const toolCall = z.object({
    method: z.literal('tools/call'), params: z.object({ name: z.string() })
});

export type Command = z.infer<typeof command>;

export interface Answer {
    resp_type: string;
    resp_code: number;
    resp_json?: object;
    resp_headers?: Record<string, string[]>;
}

const safeName = (name: string): string =>
    name.replace(/[^\w./-]/g, '').slice(0, MAX_NAME_CHARS);

export function nameOf({ command_type: type, jsonrpc }: Command): string {
    const { method } = jsonrpc ?? {};
    const tool = toolCall.safeParse(jsonrpc).data?.params.name;
    return [typeof method === 'string' ? method : type, tool ?? '']
        .map(safeName).filter(Boolean).join(' ');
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

export const failedAnswer = (asked: string | number): Answer => ({
    resp_type: 'jsonrpc_response', resp_code: 502,
    resp_json: {
        jsonrpc: '2.0', id: asked,
        error: { code: -32603, message: 'pitjob could not answer' }
    }
});

export class Answerer {
    private readonly handler: ReturnType<typeof createMcpHandler>;

    constructor(mcp: Mcp) {
        this.handler = createMcpHandler(() => mcp.server());
    }

    async answer(
        { command_type: type, jsonrpc, headers }: Command, signal: AbortSignal
    ): Promise<Answer | undefined> {
        if (type === 'session_termination') {
            return {
                resp_type: 'session_termination_response', resp_code: 204
            };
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
        const response = await this.handler.fetch(new Request('http://127.0.0.1/mcp', {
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
            : failedAnswer(jsonrpc.id);
    }
}
