import http from 'node:http';
import { finished } from 'node:stream/promises';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import type { Knex } from 'knex';
import { ZodError } from 'zod';
import { HttpError } from '#core/errors.js';
import { SettingsModel } from '#core/models/settings.js';
import { mcpGuide, STARTERS } from '#core/prompts/index.js';
import { failure, makeTools, type Tool } from '#core/tools.js';
import { errorText } from '#core/util.js';
import { listen } from '../shared/http-app.js';
import type { Share } from './door.js';
import { McpHttpApp, ShareHttpApp } from './http.js';
import { OnDemandJobhunter } from './on-demand-jobhunter.js';
import { openTunnel, type OpenAiTunnel } from './openai-tunnel.js';
import { PitjobMcp, type Mcp, type Resource } from './server.js';

const RESOURCES = [
    { name: 'profile', tool: 'read_profile' },
    { name: 'answers', tool: 'read_answers' }
];

function resourcesOf(tools: Tool[]): Resource[] {
    return RESOURCES.flatMap(({ name, tool: from }) => {
        const tool = tools.find(one => one.name === from);
        return tool ? [{
            uri: `pitjob://${name}`,
            name,
            about: tool.about,
            read: () => tool.run({}, new AbortController().signal)
        }] : [];
    });
}

export function makeMcp(
    tools: Tool[],
    explain: (err: unknown) => string = errorText,
    patience?: number
): Mcp {
    return new PitjobMcp({
        tools,
        patience,
        resources: resourcesOf(tools),
        starters: STARTERS,
        guide: mcpGuide(),
        explain: err => err instanceof HttpError || err instanceof ZodError
            ? failure(err)
            : explain(err)
    });
}

interface Start {
    db: Knex;
    url: string | undefined;
    jobhunterPort: number;
    explain(err: unknown): string;
}

export const onlyReads = (tools: Tool[]): Tool[] =>
    tools.filter(({ changes, goesOut }) => !changes && !goesOut);

export async function startShare(
    { db, url, jobhunterPort, explain }: Start, port: number, share: Share
): Promise<number> {
    const tools = makeTools(db, new OnDemandJobhunter(db, url, jobhunterPort));
    const app = new ShareHttpApp({
        reads: makeMcp(onlyReads(tools), explain),
        all: makeMcp(tools, explain)
    }, share);
    return listen(http.createServer(app.toExpress()), port);
}

export function startOpenAi(
    { db, url, jobhunterPort, explain }: Start,
    { write, ...to }: OpenAiTunnel & { write: boolean }, stop: AbortSignal
): ReturnType<typeof openTunnel> {
    const tools = makeTools(db, new OnDemandJobhunter(db, url, jobhunterPort));
    const mcp = makeMcp(write ? tools : onlyReads(tools), explain);
    return openTunnel(mcp, to, stop);
}

export async function startMcp({
    db, url, jobhunterPort, port, readOnly, explain
}: Start & { port?: number; readOnly: boolean }): Promise<void> {
    const tools = makeTools(db, new OnDemandJobhunter(db, url, jobhunterPort));
    const mcp = makeMcp(readOnly ? onlyReads(tools) : tools, explain);
    if (port === undefined) {
        const serving = serveStdio(() => mcp.server(), {
            onerror: err => console.error('[mcp]', err)
        });
        await finished(process.stdin, { writable: false }).catch(err =>
            console.error('[mcp] the input broke', err));
        await serving.close();
        await mcp.settled();
        return;
    }
    const app = new McpHttpApp(mcp, async () => ({
        database: (await new SettingsModel(db).get()).id
    }));
    await listen(http.createServer(app.toExpress()), port);
}
