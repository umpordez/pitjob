import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import {
    McpServer, type CallToolResult
} from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { Starter } from '../../core/prompts/index.js';
import { VERSION } from '../../core/root.js';
import type { Tool } from '../../core/tools.js';
import {
    CARD, CARD_TYPE, cardPage, FILE_KEY, WORKING_KEY
} from './card.js';

const FRESH = { ttlMs: 300_000, cacheScope: 'public' } as const;
const JSON_TYPE = 'application/json';
const PATIENCE = 40_000;
const KEEP = 60 * 60_000;
export const WAIT = 'wait_for';

export interface Resource {
    uri: string;
    name: string;
    about: string;
    read(): Promise<unknown>;
}

export interface Parts {
    tools: Tool[];
    resources: Resource[];
    starters: Starter[];
    guide: string;
    explain(err: unknown): string;
    patience?: number;
}

interface Kept {
    asked: string;
    work: Promise<CallToolResult>;
    done: boolean;
}

export interface Mcp {
    server(): McpServer;
    settled(): Promise<void>;
}

const says = (text: string, isError = false): CallToolResult =>
    ({ content: [{ type: 'text', text }], isError });

const stillWorking = (id: string): CallToolResult => ({
    ...says(JSON.stringify({
        status: 'working',
        id,
        next: `Not ready yet, and still being made. Call ${WAIT} with this `
            + 'id now, in this same answer, and again until the result '
            + 'comes. Do not start it over, and do not ask the person to '
            + 'come back later'
    })),
    _meta: { [WORKING_KEY]: id }
});

const ON_CARD = ' In ChatGPT, in Claude and in any app that shows cards, '
    + 'pitjob puts a card in the conversation with this file, to download '
    + 'or to copy. There the person already has it: do not write the JSON '
    + 'and do not make a file, just say in a line or two what is in it and '
    + 'that the card has it. Make the file only if they say that no card '
    + 'shows, or that it does not work.';

const SHOWS_CARD = {
    ui: { resourceUri: CARD }, 'openai/outputTemplate': CARD
};

const named = z.looseObject({ file: z.string() });

function given({ gives }: Tool, result: unknown): CallToolResult {
    const said = says(JSON.stringify(result ?? null));
    if (!gives) {
        return said;
    }
    const { file: name, [gives]: content } = named.parse(result);
    return {
        ...said,
        _meta: { [FILE_KEY]: { name, text: JSON.stringify(content) } }
    };
}

async function within<T>(
    work: Promise<T>, time: number, signal?: AbortSignal
): Promise<T | undefined> {
    const over = new AbortController();
    const signals = signal ? [over.signal, signal] : [over.signal];
    const pause = sleep(time, undefined, { signal: AbortSignal.any(signals) })
        .catch(() => undefined);
    try {
        return await Promise.race([work, pause]);
    } finally {
        over.abort();
    }
}

export function mcpOf(parts: Parts): Mcp {
    const { tools, resources, starters, guide, explain } = parts;
    const { patience = PATIENCE } = parts;
    const kept = new Map<string, Kept>();
    const running = new Set<Promise<unknown>>();
    let turn: Promise<unknown> = Promise.resolve();

    function begin(
        tool: Tool, input: unknown, signal: AbortSignal
    ): Promise<CallToolResult> {
        const run = async () => {
            signal.throwIfAborted();
            return tool.run(input, signal);
        };
        const work = (tool.changes ? turn.then(run) : run()).then(
            result => given(tool, result),
            err => {
                const text = explain(err);
                console.error(`[mcp] ${tool.name}: ${text}`);
                return says(text, true);
            }
        );
        const ended = work.finally(() => running.delete(ended));
        running.add(ended);
        if (tool.changes) {
            turn = ended;
        }
        return work;
    }

    async function use(
        tool: Tool, input: unknown, signal: AbortSignal
    ): Promise<CallToolResult> {
        const asked = `${tool.name} ${JSON.stringify(input)}`;
        const same = [...kept].find(([, one]) =>
            !one.done && one.asked === asked);
        if (same) {
            return waitFor(same[0], signal);
        }
        const stop = new AbortController();
        const cancel = () => stop.abort(signal.reason);
        signal.addEventListener('abort', cancel, { once: true });
        if (signal.aborted) {
            cancel();
        }
        const work = begin(tool, input, stop.signal);
        const result = await within(work, patience);
        signal.removeEventListener('abort', cancel);
        return result ?? stillWorking(keep(asked, work));
    }

    function keep(asked: string, work: Promise<CallToolResult>): string {
        const id = randomUUID();
        const one: Kept = { asked, work, done: false };
        kept.set(id, one);
        void work.then(() => {
            one.done = true;
            setTimeout(() => kept.delete(id), KEEP).unref();
        });
        return id;
    }

    async function waitFor(
        id: string, signal: AbortSignal
    ): Promise<CallToolResult> {
        const one = kept.get(id);
        if (!one) {
            return says('notFound: nothing is being made with this id. Call '
                + 'the tool you wanted again', true);
        }
        return await within(one.work, patience, signal) ?? stillWorking(id);
    }

    function server(): McpServer {
        const mcp = new McpServer({ name: 'pitjob', version: VERSION }, {
            instructions: guide,
            cacheHints: {
                'server/discover': FRESH,
                'tools/list': FRESH,
                'prompts/list': FRESH,
                'resources/list': FRESH
            }
        });
        for (const tool of tools) {
            mcp.registerTool(tool.name, {
                description: tool.about + (tool.gives ? ON_CARD : ''),
                ...tool.gives ? { _meta: SHOWS_CARD } : {},
                inputSchema: tool.input as z.ZodType<object>,
                annotations: {
                    readOnlyHint: !tool.changes,
                    destructiveHint: tool.changes && !tool.adds,
                    openWorldHint: !!tool.goesOut
                }
            }, (input: unknown, { mcpReq }) => use(tool, input, mcpReq.signal));
        }
        mcp.registerTool(WAIT, {
            description: 'Waits for something slow that another tool started. '
                + 'When a tool answers with the status "working" and an `id`, '
                + 'call this at once with that id: it gives the result of that '
                + 'tool, or "working" again, and then you call it again. A '
                + 'practice, a letter or a research takes one to three calls.',
            inputSchema: z.object({
                id: z.uuid().describe('the one that came with "working"')
            }),
            annotations: {
                readOnlyHint: true, destructiveHint: false, openWorldHint: false
            }
        }, ({ id }, { mcpReq }) => waitFor(id, mcpReq.signal));
        for (const { uri, name, about, read } of resources) {
            mcp.registerResource(name, uri, {
                description: about, mimeType: JSON_TYPE
            }, async () => ({
                contents: [{
                    uri, mimeType: JSON_TYPE, text: JSON.stringify(await read())
                }]
            }));
        }
        if (tools.some(tool => tool.gives)) {
            mcp.registerResource('file-card', CARD, {
                description: 'The card with a file to download or copy',
                mimeType: CARD_TYPE
            }, () => ({
                contents: [{
                    uri: CARD, mimeType: CARD_TYPE, text: cardPage(),
                    _meta: {
                        ui: {
                            prefersBorder: true,
                            permissions: { clipboardWrite: {} }
                        }
                    }
                }]
            }));
        }
        for (const { name, about, takes, text } of starters) {
            mcp.registerPrompt(name, {
                description: about,
                argsSchema: z.object(Object.fromEntries(
                    Object.entries(takes).map(([argument, what]) =>
                        [argument, z.string().min(1).describe(what)])
                ))
            }, given => ({
                description: about,
                messages: [{
                    role: 'user', content: { type: 'text', text: text(given) }
                }]
            }));
        }
        return mcp;
    }

    return {
        server,
        async settled() {
            await Promise.all(running);
        }
    };
}
