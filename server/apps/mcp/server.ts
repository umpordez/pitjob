import { z, ZodError } from 'zod';
import type { Starter } from '../../core/prompts.js';
import { VERSION } from '../../core/root.js';
import { takes, type Tool } from '../../core/tools.js';

export const VERSIONS = [
    '2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'
];

const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const NO_METHOD = -32601;
const INVALID_PARAMS = -32602;
const INTERNAL = -32603;
const NO_RESOURCE = -32002;

type Id = string | number;

export interface Reply {
    jsonrpc: '2.0';
    id: Id | null;
    result?: object;
    error?: { code: number; message: string };
}

export interface Resource {
    uri: string;
    name: string;
    about: string;
    read(): Promise<unknown>;
}

class RpcError extends Error {
    constructor(readonly code: number, message: string) {
        super(message);
    }
}

class Cancelled extends Error {}

const incoming = z.object({
    jsonrpc: z.literal('2.0'),
    id: z.union([z.string(), z.number()]).optional(),
    method: z.string().optional(),
    params: z.record(z.string(), z.unknown()).optional()
});

const hello = z.object({ protocolVersion: z.string() });
const call = z.object({
    name: z.string(),
    arguments: z.record(z.string(), z.unknown()).default({})
});
const pick = z.object({
    name: z.string(),
    arguments: z.record(z.string(), z.string()).default({})
});
const read = z.object({ uri: z.string() });
const cancelled = z.object({ requestId: z.union([z.string(), z.number()]) });

const fail = (id: Id | null, code: number, message: string): Reply =>
    ({ jsonrpc: '2.0', id, error: { code, message } });

export const parseError = (): Reply =>
    fail(null, PARSE_ERROR, 'This is not JSON');

export class Mcp {
    private readonly running = new Map<string, AbortController>();
    private turn: Promise<unknown> = Promise.resolve();

    constructor(private readonly has: {
        tools: Tool[];
        resources: Resource[];
        starters: Starter[];
        guide: string;
        explain(err: unknown): string;
    }) {}

    async receive(message: unknown, client = ''): Promise<Reply | null> {
        const parsed = incoming.safeParse(message);
        if (!parsed.success) {
            return fail(null, INVALID_REQUEST, 'Not a JSON-RPC 2.0 message');
        }
        const { id, method, params = {} } = parsed.data;
        if (!method) {
            return null;
        }
        if (id === undefined) {
            this.note(method, params, client);
            return null;
        }
        try {
            const result = await this.answer(
                method, params, `${client}:${id}`
            );
            return { jsonrpc: '2.0', id, result };
        } catch (err) {
            if (err instanceof Cancelled) {
                return null;
            }
            if (err instanceof RpcError) {
                return fail(id, err.code, err.message);
            }
            if (err instanceof ZodError) {
                return fail(id, INVALID_PARAMS, `${method}: wrong params`);
            }
            console.error(`[mcp] ${method} failed`, err);
            return fail(id, INTERNAL, this.has.explain(err));
        }
    }

    private note(
        method: string, params: Record<string, unknown>, client: string
    ): void {
        if (method !== 'notifications/cancelled') {
            return;
        }
        const { success, data } = cancelled.safeParse(params);
        if (success) {
            this.running.get(`${client}:${data.requestId}`)?.abort();
        }
    }

    private async answer(
        method: string, params: Record<string, unknown>, key: string
    ): Promise<object> {
        const { tools, resources, starters, guide } = this.has;
        switch (method) {
            case 'initialize': {
                const { protocolVersion: asked } = hello.parse(params);
                return {
                    protocolVersion: VERSIONS.includes(asked)
                        ? asked
                        : VERSIONS[0],
                    capabilities: { tools: {}, resources: {}, prompts: {} },
                    serverInfo: { name: 'pitjob', version: VERSION },
                    instructions: guide
                };
            }
            case 'ping':
                return {};
            case 'tools/list':
                return {
                    tools: tools.map(tool => ({
                        name: tool.name,
                        description: tool.about,
                        inputSchema: takes(tool),
                        annotations: { readOnlyHint: !tool.changes }
                    }))
                };
            case 'tools/call':
                return this.call(call.parse(params), key);
            case 'resources/list':
                return {
                    resources: resources.map(({ uri, name, about }) => ({
                        uri, name, description: about,
                        mimeType: 'application/json'
                    }))
                };
            case 'resources/templates/list':
                return { resourceTemplates: [] };
            case 'resources/read': {
                const { uri } = read.parse(params);
                const resource = resources.find(one => one.uri === uri);
                if (!resource) {
                    throw new RpcError(NO_RESOURCE, `There is no "${uri}"`);
                }
                return {
                    contents: [{
                        uri, mimeType: 'application/json',
                        text: JSON.stringify(await resource.read())
                    }]
                };
            }
            case 'prompts/list':
                return {
                    prompts: starters.map(({ name, about, takes: needs }) => ({
                        name,
                        description: about,
                        arguments: Object.entries(needs).map(
                            ([argument, description]) => ({
                                name: argument, description, required: true
                            })
                        )
                    }))
                };
            case 'prompts/get': {
                const { name, arguments: given } = pick.parse(params);
                const starter = starters.find(one => one.name === name);
                const missing = Object.keys(starter?.takes ?? {})
                    .find(argument => !given[argument]);
                if (!starter || missing) {
                    throw new RpcError(INVALID_PARAMS, starter
                        ? `"${name}" needs "${missing}"`
                        : `There is no prompt "${name}"`);
                }
                return {
                    description: starter.about,
                    messages: [{
                        role: 'user',
                        content: { type: 'text', text: starter.text(given) }
                    }]
                };
            }
            default:
                throw new RpcError(NO_METHOD, `There is no "${method}"`);
        }
    }

    private async call(
        { name, arguments: input }: z.infer<typeof call>, key: string
    ): Promise<object> {
        const tool = this.has.tools.find(one => one.name === name);
        if (!tool) {
            throw new RpcError(INVALID_PARAMS, `There is no tool "${name}"`);
        }
        const abort = new AbortController();
        this.running.set(key, abort);
        const run = async () => {
            abort.signal.throwIfAborted();
            return tool.run(input, abort.signal);
        };
        let text: string;
        let isError = false;
        try {
            const result = await (tool.changes ? this.inTurn(run) : run());
            text = JSON.stringify(result);
        } catch (err) {
            if (abort.signal.aborted) {
                throw new Cancelled();
            }
            isError = true;
            text = this.has.explain(err);
            console.error(`[mcp] ${name}: ${text}`);
        } finally {
            this.running.delete(key);
        }
        return { content: [{ type: 'text', text }], isError };
    }

    private inTurn<T>(work: () => Promise<T>): Promise<T> {
        const mine = this.turn.then(work);
        this.turn = mine.catch(() => {});
        return mine;
    }
}
