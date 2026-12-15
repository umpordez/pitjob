#!/usr/bin/env node

import { parseArgs, styleText } from 'node:util';
import open from 'open';
import { openDatabase } from './server/db.js';
import { VERSION } from './server/root.js';
import { startServer } from './server/app.js';

const DB_ENV = 'JOBPIT_DATABASE_URL';

const HELP = `Jobpit

Usage: jobpit [options]

  --port <port>   default 5858
  --db <url>      PostgreSQL to use, also read from ${DB_ENV}
                  default: "jobpit" on localhost, created if missing
  --no-open       don't open the browser
  --version
  --help
`;

function readFlags() {
    return parseArgs({
        allowNegative: true,
        options: {
            port: { type: 'string', default: '5858' },
            db: { type: 'string', default: process.env[DB_ENV] },
            open: { type: 'boolean', default: true },
            // Serves web/ through Vite, with hot reload.
            dev: { type: 'boolean', default: false },
            version: { type: 'boolean', short: 'v' },
            help: { type: 'boolean', short: 'h' }
        }
    }).values;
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
                + `another one with --db or ${DB_ENV}.`;
        case '28P01':
        case '28000':
            return `PostgreSQL refused the login: ${message}\n`
                + 'Use --db postgres://user:password@localhost/jobpit';
        default:
            return message;
    }
}

async function main(): Promise<void> {
    const flags = readFlags();
    if (flags.help) {
        console.log(HELP);
        return;
    }
    if (flags.version) {
        console.log(VERSION);
        return;
    }

    try {
        const db = await openDatabase(flags.db);
        const { port } = await startServer({
            db, port: Number(flags.port), dev: flags.dev
        });
        const url = `http://localhost:${port}`;

        console.log('');
        console.log(`  ${styleText('bold', 'Jobpit')}`);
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
    // Unknown flags end up here.
    console.error(styleText('red', err.message));
    process.exit(1);
});
