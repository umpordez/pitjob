#!/usr/bin/env node

import { parseArgs } from 'node:util';
import knex, { type Knex } from 'knex';
import open from 'open';
import { readConfig } from './server/core/config.js';
import {
    aiCheck, checkLines, connectionOf, examine, profileCheck, searchCheck,
    whereIs
} from './server/apps/console/checks.js';
import {
    isFixable, setUpDatabase
} from './server/apps/console/database-setup.js';
import { follow, summaryLines } from './server/apps/console/hunt-view.js';
import { askForAi } from './server/apps/console/setup.js';
import { readStatus, statusLines } from './server/apps/console/status.js';
import {
    bold, canAsk, closest, dim, mark, paint, spin
} from './server/apps/console/terminal.js';
import { updateNotice } from './server/apps/console/update.js';
import { openDatabase } from './server/core/db.js';
import { VERSION } from './server/core/root.js';
import { startApi } from './server/apps/api/app.js';
import { startJobhunter } from './server/apps/jobhunter/app.js';
import { startMcp } from './server/apps/mcp/app.js';
import { Keeper } from './server/apps/shared/keeper.js';
import { env } from './server/core/env.js';
import { Jobhunter } from './server/core/jobhunter.js';
import { HuntModel } from './server/core/models/hunts.js';
import { ProfileModel } from './server/core/models/profile.js';
import {
    SettingsModel, type StoredSettings
} from './server/core/models/settings.js';

const DB_ENV = 'PITJOB_DATABASE_URL';
const COMMANDS = [
    'site', 'jobhunter', 'mcp', 'setup', 'hunt', 'status', 'doctor', 'help'
];
// What the shell gets back: 0 is fine, 1 is something that failed.
const BAD_USAGE = 2;
const INTERRUPTED = 130;

const help = (): string => `${bold(`pitjob ${VERSION}`)}
Reads the job sites for you, an AI scores each job against your resume.

${bold('Usage')}
  pitjob [command] [options]

${bold('Every day')}
  pitjob              open the app in the browser
  pitjob hunt         search for jobs now, in the terminal
  pitjob hunt --web   the same, and the AI searches the web too
  pitjob status       where the search stands: inbox, applications

${bold('Setting up')}
  pitjob setup        pick the AI (Claude, ChatGPT, Gemini...) and its key
  pitjob doctor       check all that it needs, and change nothing

${bold('Always on')}, the two apps it is made of, each one on its own
  pitjob site         the site and its API, port 5858 or API_HTTP_PORT
  pitjob jobhunter    the searches, port 5859 or JOBHUNTER_HTTP_PORT

${bold('With your AI app')}, over MCP: Claude, ChatGPT, Cursor, Gemini...
  pitjob mcp          the AI app runs it, and works on your jobs
  pitjob mcp --http   for the ones that connect to an address, port
                      5860 or MCP_HTTP_PORT
  pitjob mcp --help   what to paste in the AI app

${bold('Options')}
  --port <port>   of the site, default 5858
  --db <url>      PostgreSQL to use, also read from ${DB_ENV}
                  default: "pitjob" on localhost, created if missing.
                  If there is no PostgreSQL, it helps you install one
  --no-open       don't open the browser
  --json          with status and doctor: the same, for a program to read
  -v, --version
  -h, --help

https://github.com/umpordez/pitjob
`;

const MCP_CONFIG = `  { "mcpServers": {
      "pitjob": { "command": "pitjob", "args": ["mcp"] }
  } }`;

const mcpHelp = (): string => `${bold('pitjob mcp')}
The AI app you already use works on your pitjob: it finds and reads
your jobs, moves them, writes and keeps the texts of an application,
improves your profile and your resume. Any app that speaks MCP.

${bold('An app that runs a command')}: most of them. In its MCP settings
${MCP_CONFIG}
  Not installed with "npm install -g pitjob"? Then the command is
  "npx", and the args are ["-y", "pitjob", "mcp"].
  Some have a command for it, like: claude mcp add pitjob -- pitjob mcp

${bold('An app that connects to an address')}
  pitjob mcp --http   and give it http://127.0.0.1:${env.mcpPort}/mcp
  Only this computer gets there. An AI app that runs on someone else's
  servers needs a tunnel of your own to reach it.

${bold('Options')}
  --db <url>      PostgreSQL to use, also read from ${DB_ENV}
  --http          listen on port ${env.mcpPort}, or MCP_HTTP_PORT

It creates nothing: run "pitjob" once first. Nothing is deleted through
it, and nothing is sent to a company.
`;

function readFlags() {
    return parseArgs({
        allowNegative: true,
        allowPositionals: true,
        options: {
            web: { type: 'boolean', default: false },
            http: { type: 'boolean', default: false },
            port: { type: 'string', default: env.apiPort },
            db: { type: 'string', default: env.database },
            open: { type: 'boolean', default: true },
            json: { type: 'boolean', default: false },
            // Serves web/ through Vite, with hot reload.
            dev: { type: 'boolean', default: false },
            // For the jobhunter that the site starts by itself.
            attached: { type: 'boolean', default: false },
            version: { type: 'boolean', short: 'v' },
            help: { type: 'boolean', short: 'h' }
        }
    });
}

/**
 * What to do about the errors someone will run into. The same ones are
 * in the README, under "If something breaks".
 */
function explain(err: unknown, port?: string): string {
    const { code, message } = err as NodeJS.ErrnoException;
    switch (code) {
        case 'EADDRINUSE':
            return `Port ${port} is in use. Is it already running? `
                + 'Otherwise pick another one: --port for the site, '
                + 'JOBHUNTER_HTTP_PORT for the jobhunter, MCP_HTTP_PORT '
                + 'for "mcp --http".';
        case 'ECONNREFUSED':
        case 'ENOTFOUND':
        case 'ETIMEDOUT':
            return 'PostgreSQL is not answering. Start it, or point to '
                + `another one with --db or ${DB_ENV}. Run "pitjob" in a `
                + 'terminal, without --db, to get help with it.';
        case '28P01':
        case '28000':
            return `PostgreSQL refused the login: ${message}\n`
                + 'Use --db postgres://user:password@localhost/pitjob';
        case '42501':
            return `PostgreSQL did not allow it: ${message}\n`
                + 'Your user has to own the database. Create it with '
                + '"createdb pitjob", or point to one you own with --db.';
        case 'ERR_INVALID_URL':
            return 'That is not the address of a database. It looks like '
                + 'postgres://user:password@localhost/pitjob';
        case 'ERR_SOCKET_BAD_PORT':
            return `"${port}" is not a port. Use a number, like `
                + '--port 6000.';
        case 'noProfile':
            return 'pitjob does not know you yet. Run "pitjob" and give it '
                + 'your resume first.';
        case 'notSetUp':
            return 'pitjob has not run with this database yet, or an '
                + 'update is waiting. Run "pitjob" once.';
        case 'hunterDown':
            return `The jobhunter is not answering. ${message}\n`
                + 'Run "pitjob doctor" to see what is in the way.';
        default:
            return message;
    }
}

/** Unknown commands and flags: nothing was done. */
function refuse(message: string): never {
    console.error(`${paint('red', message, process.stderr)}\n`
        + 'To see what there is: pitjob --help');
    process.exit(BAD_USAGE);
}

/**
 * Opens the database, and when there is none to open, helps to get one.
 * An address given by hand is not replaced: what is wrong with it is
 * for the person to see.
 */
async function connect(
    given?: string
): Promise<{ db: Knex; url: string | undefined }> {
    const url = given || readConfig().db;
    try {
        return { db: await openDatabase(url), url };
    } catch (err) {
        if (given || !canAsk() || !isFixable(err)) {
            throw err;
        }
        const fixed = await setUpDatabase(err, url);
        return { db: await openDatabase(fixed), url: fixed };
    }
}

/** A database as it is: nothing is created, and nothing migrated. */
function look(url: string | undefined): Knex {
    return knex({
        client: 'pg',
        connection: connectionOf(url),
        // It also throws what it would write here.
        log: { warn() {}, error() {} }
    });
}

/** No such database, table or column: it is `notSetUp`. */
function unready(err: unknown): unknown {
    const { code = '' } = err as { code?: string };
    return ['3D000', '42P01', '42703'].includes(code)
        ? Object.assign(new Error(code), { code: 'notSetUp' })
        : err;
}

/**
 * For the commands that only look: no database and no table is created
 * here. A database that is not ready says so, as `notSetUp`.
 */
async function peek<T>(
    given: string | undefined, read: (db: Knex) => Promise<T>
): Promise<T> {
    const db = look(given || readConfig().db);
    try {
        return await read(db);
    } catch (err) {
        throw unready(err);
    } finally {
        await db.destroy();
    }
}

/**
 * `pitjob mcp`. Who starts it is an AI app, with nobody at a terminal
 * to ask or to read: it asks nothing, and it is up whatever the state
 * of the database, which each tool tells when used.
 */
async function mcp(flags: { db?: string; http: boolean }): Promise<void> {
    const url = flags.db || readConfig().db;
    const port = flags.http ? Number(env.mcpPort) : undefined;
    if (port === undefined) {
        // The AI app reads the output as the protocol, so what any
        // other code prints goes where the errors go.
        console.log = console.error;
    }
    const db = look(url);
    await startMcp({
        db, url, port,
        jobhunterPort: Number(env.jobhunterPort),
        explain(err) {
            const known = unready(err) as { code?: string };
            return `${known.code ?? 'internal'}: ${explain(known)}`;
        }
    });
    if (port === undefined) {
        // The AI app closed it.
        await db.destroy();
        return;
    }
    console.log(`mcp on http://127.0.0.1:${port}/mcp`);
}

/** `pitjob doctor`: 1 when something has to be fixed before it runs. */
async function doctor(flags: { db?: string; port: string; json: boolean }) {
    const checking = spin('Looking');
    const checks = await examine({
        given: flags.db,
        sitePort: Number(flags.port),
        jobhunterPort: Number(env.jobhunterPort),
        isOffline: env.noUpdateCheck
    }).finally(() => checking.stop());
    const failed = checks.filter(({ state }) => state === 'fail').length;
    const warned = checks.filter(({ state }) => state === 'warn').length;

    if (flags.json) {
        console.log(JSON.stringify({
            ok: !failed, version: VERSION, checks
        }, null, 4));
    } else {
        console.log(['', ...checkLines(checks), ''].join('\n'));
        console.log(failed
            ? `  ${bold(`${failed} to fix`)} before pitjob can run.`
            : warned
                ? '  It runs. Look at what is marked with "!".'
                : '  Nothing to fix.');
        console.log('');
    }
    process.exitCode = failed ? 1 : 0;
}

/** `pitjob status`: the numbers, with nothing started. */
async function status(flags: { db?: string; json: boolean }) {
    const now = await peek(flags.db, async db => {
        const settings = await db<StoredSettings>('settings').first('id');
        if (!settings) {
            throw Object.assign(new Error('empty'), { code: 'notSetUp' });
        }
        return readStatus(
            db, new Jobhunter(Number(env.jobhunterPort), settings.id)
        );
    });
    if (flags.json) {
        console.log(JSON.stringify(now, null, 4));
        return;
    }
    console.log(['', ...statusLines(now), '', dim(now.up
        ? '  The jobhunter is up. To search now: pitjob hunt'
        : '  The jobhunter is off: pitjob starts it.'), ''].join('\n'));
}

/** `pitjob hunt`: the same search as the button, in the terminal. */
async function hunt(
    db: Knex, jobhunter: Jobhunter, keeper: Keeper, web: boolean
): Promise<void> {
    const { provider } = await new SettingsModel(db).get();
    const starting = spin('Starting the jobhunter');
    let id: string;
    try {
        await keeper.ensure();
        ({ id } = await jobhunter.start({
            sources: true, web, score: provider !== 'none'
        }));
    } catch (err) {
        const [last] = await new HuntModel(db).list(1);
        if ((err as { code?: string }).code !== 'busy' || !last) {
            throw err;
        }
        // The one that is running is as good as a new one.
        ({ id } = last);
        starting.keep(dim('  A search was already running: this is it.'));
    } finally {
        starting.stop();
    }

    console.log('');
    console.log(`  ${bold(web ? 'Deep search' : 'Quick update')}`
        + dim(provider === 'none'
            ? ', with no AI: jobs come in without a score'
            : '. Ctrl+C stops it'));
    let isStopping = false;
    process.on('SIGINT', () => {
        if (isStopping) {
            process.exit(INTERRUPTED);
        }
        isStopping = true;
        console.log(dim('\n  Stopping it. What was found is kept. '
            + 'Ctrl+C again leaves without waiting.'));
        jobhunter.stop(id).catch(err => {
            console.error(paint('red', explain(err), process.stderr));
            process.exit(1);
        });
    });

    const ended = await follow(db, jobhunter, id);
    console.log(summaryLines(ended, await readStatus(db, jobhunter))
        .join('\n'));
    console.log('');
    process.exitCode = ended.status === 'done'
        ? 0
        : ended.status === 'stopped' ? INTERRUPTED : 1;
}

/**
 * The first lines of `pitjob`. Until there is a resume, the steps that
 * are left; from then on, where the search stands.
 */
async function welcome(
    db: Knex, jobhunter: Jobhunter, address: string, url?: string
): Promise<string[]> {
    const profile = await new ProfileModel(db).get();
    const title = `  ${bold('pitjob')} ${dim(VERSION)}`;
    const link = paint('cyan', address);
    const [last] = await new HuntModel(db).list(1);

    if (profileCheck(profile).state === 'ok' && last) {
        return [
            '', `${title}  ${link}`, '',
            ...statusLines(await readStatus(db, jobhunter))
        ];
    }
    const steps = [
        { name: 'Database', state: 'ok' as const, text: whereIs(url) },
        await aiCheck(await new SettingsModel(db).get()),
        profileCheck(profile),
        last
            ? { ...searchCheck(last), name: 'First search' }
            : {
                name: 'First search', state: 'off' as const,
                text: 'after the resume, about ten minutes'
            }
    ].map(({ name, state, text }, at) => ({
        name: `${at + 1}  ${name}`, state, text
    }));
    return [
        '', title, '  Reads the job sites for you. Runs on this computer.',
        '', `  ${bold('Getting ready')}`, ...checkLines(steps), '',
        '  The rest is in the browser:',
        `  ${link}`
    ];
}

async function main(): Promise<void> {
    let parsed: ReturnType<typeof readFlags>;
    try {
        parsed = readFlags();
    } catch (err) {
        // "Unknown option '--x'. To specify a positional argument…"
        refuse((err as Error).message.split('. ')[0].replace(/\.?$/, '.'));
    }
    const { values: flags, positionals: [command] } = parsed;
    if (flags.help || command === 'help') {
        console.log(command === 'mcp' ? mcpHelp() : help());
        return;
    }
    if (flags.version) {
        console.log(VERSION);
        return;
    }

    // Before the database: a typo should not create one.
    if (command && !COMMANDS.includes(command)) {
        const meant = closest(command, COMMANDS);
        refuse(`Unknown command "${command}".`
            + (meant ? ` Did you mean "pitjob ${meant}"?` : ''));
    }

    try {
        if (command === 'doctor') {
            return await doctor(flags);
        }
        if (command === 'status') {
            return await status(flags);
        }
        if (command === 'mcp') {
            return await mcp(flags);
        }

        const { db, url } = await connect(flags.db);
        const jobhunterPort = Number(env.jobhunterPort);
        if (command === 'jobhunter') {
            await startJobhunter({
                db, url, port: jobhunterPort, attached: flags.attached
            });
            console.log(`jobhunter on port ${jobhunterPort}`);
            return;
        }

        const { id, provider } = await new SettingsModel(db).get();
        const jobhunter = new Jobhunter(jobhunterPort, id);
        const keeper = new Keeper(jobhunter, url);
        // The browser asks on its own the first time. A search in the
        // terminal has no browser, so it asks here.
        const isMissing = command === 'hunt' && provider === 'none' && canAsk();
        if (command === 'setup' || isMissing) {
            await askForAi(db);
        }
        if (command === 'setup' || command === 'hunt') {
            try {
                if (command === 'hunt') {
                    await hunt(db, jobhunter, keeper, flags.web);
                }
            } finally {
                await db.destroy();
            }
            return;
        }

        const { port } = await startApi({
            db, jobhunter, port: Number(flags.port), dev: flags.dev
        });
        if (command !== 'site') {
            void keeper.watch();
        }
        const address = `http://localhost:${port}`;
        // First, so that it loads while the terminal says the rest.
        const opening = flags.open ? open(address) : null;

        console.log((await welcome(db, jobhunter, address, url)).join('\n'));
        const notice = flags.dev ? null : updateNotice();
        console.log(['', ...notice ? [`  ${mark('warn')} ${notice}`, ''] : [],
            dim('  Ctrl+C closes the site. A search goes on without it.'),
            ''].join('\n'));
        await opening;
    } catch (err) {
        if (env.debug) {
            console.error(err);
        }
        const port = command === 'mcp' ? env.mcpPort : flags.port;
        console.error(paint('red', explain(err, port), process.stderr));
        process.exit(1);
    }
}

main().catch(err => {
    console.error(paint('red', err.message, process.stderr));
    process.exit(1);
});
