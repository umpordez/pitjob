import http from 'node:http';
import { finished } from 'node:stream/promises';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import type { Knex } from 'knex';
import { ZodError } from 'zod';
import { HttpError } from '#core/errors.js';
import { SettingsModel } from '#core/models/settings.js';
import { mcpGuide, STARTERS } from '#core/prompts/index.js';
import { failure, makeCommands, type Command } from '#core/ai/commands/index.js';
import { errorText } from '#core/util.js';
import { listen } from '../shared/http-app.js';
import type { Share } from './door.js';
import { McpHttpApp, ShareHttpApp } from './http.js';
import { OnDemandJobhunter } from './on-demand-jobhunter.js';
import type { OpenAiTunnel } from './openai-api.js';
import { openTunnel } from './openai-tunnel.js';
import { PitjobMcp, type Mcp, type Resource } from './server.js';

const RESOURCES = [
    { name: 'profile', command: 'read_profile' },
    { name: 'answers', command: 'read_answers' }
];

function resourcesOf(commands: Command[]): Resource[] {
    return RESOURCES.flatMap(({ name, command: from }) => {
        const command = commands.find(one => one.name === from);
        return command ? [{
            uri: `pitjob://${name}`,
            name,
            about: command.about,
            read: () => command.run({}, new AbortController().signal)
        }] : [];
    });
}

export function makeMcp(
    commands: Command[],
    explain: (err: unknown) => string = errorText,
    patience?: number
): Mcp {
    return new PitjobMcp({
        commands,
        patience,
        resources: resourcesOf(commands),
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
    explain(err: unknown): string;
}

export const onlyReads = (commands: Command[]): Command[] =>
    commands.filter(({ changes, goesOut }) => !changes && !goesOut);

const commandsFor = ({ db, url }: Start): Command[] =>
    makeCommands(db, new OnDemandJobhunter(db, url));

function mcpFor(start: Start, canWrite: boolean): Mcp {
    const commands = commandsFor(start);
    return makeMcp(canWrite ? commands : onlyReads(commands), start.explain);
}

export async function startShare(
    start: Start, port: number, share: Share
): Promise<number> {
    const commands = commandsFor(start);
    const app = new ShareHttpApp({
        reads: makeMcp(onlyReads(commands), start.explain),
        all: makeMcp(commands, start.explain)
    }, share);
    return listen(http.createServer(app.toExpress()), port);
}

export function startOpenAi(
    start: Start, { write, ...to }: OpenAiTunnel & { write: boolean },
    stop: AbortSignal
): ReturnType<typeof openTunnel> {
    return openTunnel(mcpFor(start, write), to, stop);
}

export async function startMcpHttp(
    start: Start, canWrite: boolean, port: number
): Promise<void> {
    const app = new McpHttpApp(mcpFor(start, canWrite), async () => ({
        database: (await new SettingsModel(start.db).get()).id
    }));
    await listen(http.createServer(app.toExpress()), port);
}

export async function runMcpStdio(
    start: Start, canWrite: boolean
): Promise<void> {
    const mcp = mcpFor(start, canWrite);
    const serving = serveStdio(() => mcp.server(), {
        onerror: err => console.error('[mcp]', err)
    });
    await finished(process.stdin, { writable: false }).catch(err =>
        console.error('[mcp] the input broke', err));
    await serving.close();
    await mcp.settled();
}
