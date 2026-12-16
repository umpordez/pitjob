#!/usr/bin/env node

import { setTimeout as wait } from 'node:timers/promises';
import { parseArgs, styleText } from 'node:util';
import type { Knex } from 'knex';
import open from 'open';
import { readConfig } from './server/core/config.js';
import { isFixable, setUpDatabase } from './server/apps/console/database-setup.js';
import { openDatabase } from './server/core/db.js';
import { VERSION } from './server/core/root.js';
import { startApi } from './server/apps/api/app.js';
import { startJobhunter } from './server/apps/jobhunter/app.js';
import { Keeper } from './server/apps/shared/keeper.js';
import { env } from './server/core/env.js';
import { Jobhunter } from './server/core/jobhunter.js';
import { HuntModel } from './server/core/models/hunts.js';
import { SettingsModel } from './server/core/models/settings.js';
import { askForAi } from './server/apps/console/setup.js';

const DB_ENV = 'PITJOB_DATABASE_URL';
const COMMANDS = ['site', 'jobhunter', 'setup', 'hunt'];

const HELP = `pitjob

Usage: pitjob [command] [options]

  pitjob          open the cockpit in the browser
  pitjob setup    pick the AI (Claude, ChatGPT, Gemini...) and its key
  pitjob hunt     search for jobs now, without the browser

The two apps it is made of, to run each one on its own:

  pitjob site        the site and its API, port 5858 or API_HTTP_PORT
  pitjob jobhunter   the searches, port 5859 or JOBHUNTER_HTTP_PORT

Options:

  --web           with hunt: also let the AI search the web
  --port <port>   of the site, default 5858
  --db <url>      PostgreSQL to use, also read from ${DB_ENV}
                  default: "pitjob" on localhost, created if missing.
                  If there is no PostgreSQL, it helps you install one
  --no-open       don't open the browser
  --version
  --help
`;

function readFlags() {
    return parseArgs({
        allowNegative: true,
        allowPositionals: true,
        options: {
            web: { type: 'boolean', default: false },
            port: { type: 'string', default: env.apiPort },
            db: { type: 'string', default: env.database },
            open: { type: 'boolean', default: true },
            // Serves web/ through Vite, with hot reload.
            dev: { type: 'boolean', default: false },
            // For the jobhunter that the site starts by itself.
            attached: { type: 'boolean', default: false },
            version: { type: 'boolean', short: 'v' },
            help: { type: 'boolean', short: 'h' }
        }
    });
}

/** What to do about the errors someone will run into. */
function explain(err: unknown, port?: string): string {
    const { code, message } = err as NodeJS.ErrnoException;
    switch (code) {
        case 'EADDRINUSE':
            return `Port ${port} is in use. Is it already running? `
                + 'Otherwise pick another one: --port for the site, '
                + 'JOBHUNTER_HTTP_PORT for the jobhunter.';
        case 'ECONNREFUSED':
            return 'PostgreSQL is not answering. Start it, or point to '
                + `another one with --db or ${DB_ENV}. Run "pitjob" in a `
                + 'terminal, without --db, to get help with it.';
        case '28P01':
        case '28000':
            return `PostgreSQL refused the login: ${message}\n`
                + 'Use --db postgres://user:password@localhost/pitjob';
        case 'ERR_INVALID_URL':
            return 'That is not the address of a database. It looks like '
                + 'postgres://user:password@localhost/pitjob';
        case 'ERR_SOCKET_BAD_PORT':
            return `"${port}" is not a port. Use a number, like `
                + '--port 6000.';
        case 'noProfile':
            return 'pitjob does not know you yet. Run "pitjob" and give it '
                + 'your resume first.';
        default:
            return message;
    }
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
        if (given || !process.stdin.isTTY || !isFixable(err)) {
            throw err;
        }
        const fixed = await setUpDatabase(err, url);
        return { db: await openDatabase(fixed), url: fixed };
    }
}

/** `pitjob hunt`: the same search as the button, in the terminal. */
async function hunt(
    db: Knex, jobhunter: Jobhunter, web: boolean
): Promise<void> {
    const { provider } = await new SettingsModel(db).get();
    const { id } = await jobhunter.start({
        sources: true, web, score: provider !== 'none'
    });
    process.once('SIGINT', () => {
        jobhunter.stop(id).catch(err => {
            console.error(err.message);
            process.exit(1);
        });
    });

    const hunts = new HuntModel(db);
    for (let shown = 0; ;) {
        const { status, log } = await hunts.get(id);
        for (const { text } of log.slice(shown)) {
            console.log(`  ${text}`);
        }
        shown = log.length;
        if (status !== 'running') {
            return;
        }
        if (!await jobhunter.health()) {
            throw new Error('The jobhunter stopped in the middle.');
        }
        await wait(1000);
    }
}

async function main(): Promise<void> {
    const { values: flags, positionals: [command] } = readFlags();
    if (flags.help) {
        console.log(HELP);
        return;
    }
    if (flags.version) {
        console.log(VERSION);
        return;
    }

    // Before the database: a typo should not create one.
    if (command && !COMMANDS.includes(command)) {
        throw new Error(`Unknown command "${command}". Try --help.`);
    }

    try {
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
        const isMissing = command === 'hunt'
            && provider === 'none'
            && process.stdin.isTTY;
        if (command === 'setup' || isMissing) {
            await askForAi(db);
        }
        if (command === 'setup' || command === 'hunt') {
            if (command === 'hunt') {
                await keeper.ensure();
                await hunt(db, jobhunter, flags.web);
            }
            await db.destroy();
            return;
        }

        const { port } = await startApi({
            db, jobhunter, port: Number(flags.port), dev: flags.dev
        });
        if (command !== 'site') {
            void keeper.watch();
        }
        const address = `http://localhost:${port}`;

        console.log('');
        console.log(`  ${styleText('bold', 'pitjob')}`);
        console.log(`  ${styleText('cyan', address)}`);
        console.log(`  ${styleText('dim', 'Ctrl+C to stop')}`);
        console.log('');
        if (flags.open) {
            await open(address);
        }
    } catch (err) {
        if (env.debug) {
            console.error(err);
        }
        console.error(styleText('red', explain(err, flags.port)));
        process.exit(1);
    }
}

main().catch(err => {
    // Unknown commands and flags end up here.
    console.error(styleText('red', err.message));
    process.exit(1);
});
