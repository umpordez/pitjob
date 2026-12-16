#!/usr/bin/env node

import { parseArgs, styleText } from 'node:util';
import type { Knex } from 'knex';
import open from 'open';
import { readConfig } from './server/config.js';
import { isFixable, setUpDatabase } from './server/database-setup.js';
import { openDatabase } from './server/db.js';
import { VERSION } from './server/root.js';
import { startServer } from './server/app.js';
import { Hunter } from './server/hunt.js';
import { SettingsModel } from './server/models/settings.js';
import { askForAi } from './server/setup.js';

const DB_ENV = 'PITJOB_DATABASE_URL';
const COMMANDS = ['setup', 'hunt'];

const HELP = `pitjob

Usage: pitjob [command] [options]

  pitjob          open the cockpit in the browser
  pitjob setup    pick the AI (Claude, ChatGPT, Gemini...) and its key
  pitjob hunt     search for jobs now, without the browser

  --web           with hunt: also let the AI search the web
  --port <port>   default 5858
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
            port: { type: 'string', default: '5858' },
            db: { type: 'string', default: process.env[DB_ENV] },
            open: { type: 'boolean', default: true },
            // Serves web/ through Vite, with hot reload.
            dev: { type: 'boolean', default: false },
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
                + 'Otherwise pick another one with --port.';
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
async function connect(given?: string): Promise<Knex> {
    const url = given || readConfig().db;
    try {
        return await openDatabase(url);
    } catch (err) {
        if (given || !process.stdin.isTTY || !isFixable(err)) {
            throw err;
        }
        return openDatabase(await setUpDatabase(err, url));
    }
}

/** `pitjob hunt`: the same search as the button, in the terminal. */
async function hunt(db: Knex, web: boolean): Promise<void> {
    const hunter = new Hunter(db);
    const { provider } = await new SettingsModel(db).get();
    const { done } = await hunter.start(
        { sources: true, web, score: provider !== 'none' },
        line => console.log(`  ${line}`)
    );
    await done;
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
        const db = await connect(flags.db);
        const { provider } = await new SettingsModel(db).get();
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
                await hunt(db, flags.web);
            }
            await db.destroy();
            return;
        }

        const { port, hunter } = await startServer({
            db, port: Number(flags.port), dev: flags.dev
        });
        hunter.watch();
        const url = `http://localhost:${port}`;

        console.log('');
        console.log(`  ${styleText('bold', 'pitjob')}`);
        console.log(`  ${styleText('cyan', url)}`);
        console.log(`  ${styleText('dim', 'Ctrl+C to stop')}`);
        console.log('');
        if (flags.open) {
            await open(url);
        }
    } catch (err) {
        if (process.env.DEBUG) {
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
