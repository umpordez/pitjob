import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { Starter } from '#core/prompts/index.js';
import { VERSION } from '#core/system/root.js';
import type { Tool } from '#core/tools.js';
import { CARD, CARD_TYPE, cardPage } from './card.js';
import { ToolRunner, WAIT_TOOL } from './tool-runner.js';

const CACHE_FOR_ALL = { ttlMs: 300_000, cacheScope: 'public' } as const;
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
    patience?: number;
}

export interface Mcp {
    server(): McpServer;
    settled(): Promise<void>;
}

const ABOUT_CARD = ' In ChatGPT, in Claude and in any app that shows cards, '
    + 'pitjob puts a card in the conversation with this file, to download '
    + 'or to copy. There the person already has it: do not write the JSON '
    + 'and do not make a file, just say in a line or two what is in it and '
    + 'that the card has it. Make the file only if they say that no card '
    + 'shows, or that it does not work.';

const SHOWS_CARD = {
    ui: { resourceUri: CARD }, 'openai/outputTemplate': CARD
};

export class PitjobMcp implements Mcp {
    private readonly runner: ToolRunner;

    constructor(private readonly parts: Parts) {
        this.runner = new ToolRunner(parts.explain, parts.patience);
    }

    server(): McpServer {
        const mcp = new McpServer({ name: 'pitjob', version: VERSION }, {
            instructions: this.parts.guide,
            cacheHints: {
                'server/discover': CACHE_FOR_ALL,
                'tools/list': CACHE_FOR_ALL,
                'prompts/list': CACHE_FOR_ALL,
                'resources/list': CACHE_FOR_ALL
            }
        });
        this.addTools(mcp);
        this.addWait(mcp);
        this.addResources(mcp);
        if (this.parts.tools.some(tool => tool.gives)) {
            this.addCard(mcp);
        }
        this.addStarters(mcp);
        return mcp;
    }

    settled(): Promise<void> {
        return this.runner.settled();
    }

    private addTools(mcp: McpServer): void {
        for (const tool of this.parts.tools) {
            mcp.registerTool(tool.name, {
                description: tool.about + (tool.gives ? ABOUT_CARD : ''),
                ...tool.gives ? { _meta: SHOWS_CARD } : {},
                inputSchema: tool.input as z.ZodType<object>,
                annotations: {
                    readOnlyHint: !tool.changes,
                    destructiveHint: tool.changes && !tool.adds,
                    openWorldHint: !!tool.goesOut
                }
            }, (input: unknown, { mcpReq }) =>
                this.runner.use(tool, input, mcpReq.signal));
        }
    }

    private addWait(mcp: McpServer): void {
        mcp.registerTool(WAIT_TOOL, {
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
        }, ({ id }, { mcpReq }) => this.runner.waitFor(id, mcpReq.signal));
    }

    private addResources(mcp: McpServer): void {
        for (const { uri, name, about, read } of this.parts.resources) {
            mcp.registerResource(name, uri, {
                description: about, mimeType: JSON_TYPE
            }, async () => ({
                contents: [{
                    uri, mimeType: JSON_TYPE, text: JSON.stringify(await read())
                }]
            }));
        }
    }

    private addCard(mcp: McpServer): void {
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

    private addStarters(mcp: McpServer): void {
        for (const { name, about, takes, text } of this.parts.starters) {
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
    }
}
