import http from 'node:http';
import type { Readable, Writable } from 'node:stream';
import type { Knex } from 'knex';
import { ZodError } from 'zod';
import type { HuntInput } from '../../../shared/hunts.js';
import { HttpError } from '../../core/errors.js';
import { Jobhunter } from '../../core/jobhunter.js';
import { SettingsModel } from '../../core/models/settings.js';
import { MCP_GUIDE, STARTERS } from '../../core/prompts.js';
import { failure, makeTools, type Tool } from '../../core/tools.js';
import { errorText } from '../../core/util.js';
import { listen } from '../shared/http.js';
import { Keeper } from '../shared/keeper.js';
import { makeMcpHttp } from './http.js';
import { Mcp, type Resource } from './server.js';
import { serveStdio } from './stdio.js';

// What an AI app can open without calling anything, each one read by
// the tool that already gives it: what a tool does not show, such as
// the settings and their keys, is not here either.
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

/**
 * The server over a list of tools. `explain`: what to do about an error
 * that is not of a tool, as the terminal would say it.
 */
export function makeMcp(
    tools: Tool[], explain: (err: unknown) => string = errorText
): Mcp {
    return new Mcp({
        tools,
        resources: resourcesOf(tools),
        starters: STARTERS,
        guide: MCP_GUIDE,
        explain: err => err instanceof HttpError || err instanceof ZodError
            ? failure(err)
            : explain(err)
    });
}

/**
 * Nobody keeps a jobhunter up for an AI app, so one is started when a
 * search is asked for. It leaves by itself, as the one of `pitjob` does.
 */
function hunterFor(
    db: Knex, url: string | undefined, port: number
): Pick<Jobhunter, 'start'> {
    let jobhunter: Jobhunter | undefined;
    let keeper: Keeper | undefined;
    return {
        async start(input: HuntInput) {
            if (!jobhunter || !keeper) {
                const { id } = await new SettingsModel(db).get();
                jobhunter = new Jobhunter(port, id);
                keeper = new Keeper(jobhunter, url);
            }
            try {
                await keeper.ensure();
            } catch (err) {
                if (err instanceof HttpError) {
                    throw err;
                }
                throw new HttpError('hunterDown', 503, errorText(err));
            }
            return jobhunter.start(input);
        }
    };
}

/**
 * `pitjob mcp`: pitjob for the AI app the person already uses. Over
 * stdio it ends when the app closes it; with `port`, it listens there
 * until stopped. The database is not touched before a tool needs it:
 * an AI app shows a server that did not start as an error nobody
 * understands, and a tool that says what is wrong as what it is.
 */
export async function startMcp({
    db, url, jobhunterPort, port, explain,
    input = process.stdin, output = process.stdout
}: {
    db: Knex;
    url: string | undefined;
    jobhunterPort: number;
    /** Listens here, for the apps that connect to an address. */
    port?: number;
    explain(err: unknown): string;
    input?: Readable;
    output?: Writable;
}): Promise<void> {
    const mcp = makeMcp(
        makeTools(db, hunterFor(db, url, jobhunterPort)), explain
    );
    if (port === undefined) {
        await serveStdio(mcp, input, output);
        return;
    }
    const server = http.createServer(makeMcpHttp(mcp, async () => ({
        // The id of `settings`, as the jobhunter says it: the site
        // tells by it that this one is on its database.
        database: (await new SettingsModel(db).get()).id
    })));
    await listen(server, port);
}
