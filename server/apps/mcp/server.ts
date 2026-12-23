import {
    McpServer, type CallToolResult
} from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { Starter } from '../../core/prompts.js';
import { VERSION } from '../../core/root.js';
import type { Tool } from '../../core/tools.js';

const FRESH = { ttlMs: 300_000, cacheScope: 'public' } as const;
const JSON_TYPE = 'application/json';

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
}

export interface Mcp {
    server(): McpServer;
    settled(): Promise<void>;
}

const says = (text: string, isError = false): CallToolResult =>
    ({ content: [{ type: 'text', text }], isError });

export function mcpOf(parts: Parts): Mcp {
    const { tools, resources, starters, guide, explain } = parts;
    const running = new Set<Promise<unknown>>();
    let turn: Promise<unknown> = Promise.resolve();

    async function use(
        tool: Tool, input: unknown, signal: AbortSignal
    ): Promise<CallToolResult> {
        const run = async () => {
            signal.throwIfAborted();
            return tool.run(input, signal);
        };
        const work = tool.changes ? turn.then(run) : run();
        const ended = work.catch(() => {}).finally(() => running.delete(ended));
        running.add(ended);
        if (tool.changes) {
            turn = ended;
        }
        try {
            return says(JSON.stringify(await work ?? null));
        } catch (err) {
            const text = explain(err);
            console.error(`[mcp] ${tool.name}: ${text}`);
            return says(text, true);
        }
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
                description: tool.about,
                inputSchema: tool.input as z.ZodType<object>,
                annotations: {
                    readOnlyHint: !tool.changes,
                    destructiveHint: tool.changes && !tool.adds,
                    openWorldHint: !!tool.goesOut
                }
            }, (input: unknown, { mcpReq }) => use(tool, input, mcpReq.signal));
        }
        for (const { uri, name, about, read } of resources) {
            mcp.registerResource(name, uri, {
                description: about, mimeType: JSON_TYPE
            }, async () => ({
                contents: [{
                    uri, mimeType: JSON_TYPE, text: JSON.stringify(await read())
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
