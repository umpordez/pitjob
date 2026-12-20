import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import os from 'node:os';
import { setTimeout } from 'node:timers/promises';
import pg from 'pg';
import { saveConfig } from '../../core/config.js';
import {
    ask, bold, choose, confirm, dim, mark, paint, spin
} from './terminal.js';

// When PostgreSQL does not answer, the first run ends before it starts.
// This looks at what the computer has, offers the ways to fix it, shows
// each command, and runs only the one that was picked.

const CONTAINER = 'pitjob-db';
// Not the usual 5432, so it does not fight with another PostgreSQL.
const DOCKER_PORT = 54329;
const VERSION = 18;
const SOCKET = 'postgres:///pitjob?host=/var/run/postgresql';
const READY_TRIES = 60;

/** What there is on this computer to work with. */
export interface Found {
    platform: NodeJS.Platform;
    user: string;
    brew: boolean;
    /** "postgresql@18", when Homebrew has installed one. */
    formula: string;
    apt: boolean;
    /** A PostgreSQL server is installed, on Linux. */
    server: boolean;
    docker: 'running' | 'stopped' | 'missing';
    /** The container made by an earlier run is there. */
    container: boolean;
}

export interface Fix {
    label: string;
    /** The commands, as shown and as run. */
    commands: string[][];
    /** Where the database is after it, when not the usual place. */
    db?: string;
    env?: Record<string, string>;
    /** One that may fail because it was done before. */
    optional?: number;
}

function output(command: string, args: string[]): Promise<string | null> {
    return new Promise(resolve => {
        execFile(command, args, { timeout: 15_000 }, (err, stdout) => {
            resolve(err ? null : stdout.trim());
        });
    });
}

async function look(): Promise<Found> {
    const { platform } = process;
    const linux = platform === 'linux';
    const [brewed, apt, server, docker] = await Promise.all([
        platform === 'darwin' ? output('brew', ['list', '--formula']) : null,
        linux ? output('apt-get', ['--version']) : null,
        linux ? output('ls', ['/usr/lib/postgresql']) : null,
        output('docker', ['--version'])
    ]);
    const containers = docker === null
        ? null
        : await output('docker', ['ps', '-a', '--format', '{{.Names}}']);
    return {
        platform,
        user: os.userInfo().username,
        brew: brewed !== null,
        // The newest, when there is more than one.
        formula: (brewed ?? '').split('\n')
            .filter(name => /^postgresql(@\d+)?$/.test(name))
            .sort().pop() ?? '',
        apt: apt !== null,
        server: !!server,
        docker: docker === null
            ? 'missing'
            : containers === null ? 'stopped' : 'running',
        container: !!containers?.split('\n').includes(CONTAINER)
    };
}

/**
 * The ways to have a PostgreSQL, the least work first.
 *
 * @param refused - it answers, and does not let this user in
 */
export function fixesFor(
    found: Found, refused: boolean, password: string
): Fix[] {
    const { platform, user, brew, formula, apt, server } = found;
    const linux = platform === 'linux';
    const fixes: Fix[] = [];
    // On Linux only the user "postgres" gets in at first.
    const role = [
        'sudo', '-u', 'postgres', 'createuser', '--createdb', user
    ];

    if (refused) {
        if (linux) {
            fixes.push({
                label: `Let your user "${user}" create databases`,
                commands: [role], db: SOCKET, optional: 0
            });
        }
    } else if (formula) {
        fixes.push({
            label: 'Start the PostgreSQL you have',
            commands: [['brew', 'services', 'start', formula]]
        });
    } else if (brew) {
        fixes.push({
            label: 'Install PostgreSQL with Homebrew',
            commands: [
                ['brew', 'install', `postgresql@${VERSION}`],
                ['brew', 'services', 'start', `postgresql@${VERSION}`]
            ]
        });
    } else if (linux && server) {
        fixes.push({
            label: 'Start the PostgreSQL you have',
            commands: [['sudo', 'systemctl', 'start', 'postgresql'], role],
            db: SOCKET, optional: 1
        });
    } else if (linux && apt) {
        fixes.push({
            label: 'Install PostgreSQL with apt',
            commands: [
                ['sudo', 'apt-get', 'install', '-y', 'postgresql'],
                ['sudo', 'systemctl', 'enable', '--now', 'postgresql'],
                role
            ],
            db: SOCKET, optional: 2
        });
    }

    if (found.docker === 'running') {
        if (found.container) {
            // It was picked before, so it goes over the others.
            fixes.unshift({
                label: 'Start the one pitjob made in Docker',
                commands: [['docker', 'start', CONTAINER]]
            });
        } else {
            fixes.push({
                label: 'Run PostgreSQL in Docker',
                commands: [[
                    'docker', 'run', '-d', '--name', CONTAINER,
                    '--restart', 'unless-stopped',
                    '-p', `127.0.0.1:${DOCKER_PORT}:5432`,
                    '-v', 'pitjob-data:/var/lib/postgresql',
                    // With no value here, Docker takes it from `env`, and
                    // the password stays out of the screen.
                    '-e', 'POSTGRES_PASSWORD',
                    `postgres:${VERSION}`
                ]],
                env: { POSTGRES_PASSWORD: password },
                db: `postgres://postgres:${password}`
                    + `@127.0.0.1:${DOCKER_PORT}/pitjob`
            });
        }
    }
    return fixes;
}

/** Where to get it by hand, when nothing here can install it. */
function byHand({ platform, docker }: Found): string {
    const site = platform === 'darwin'
        ? 'Postgres.app, from https://postgresapp.com,'
        : `PostgreSQL, from https://www.postgresql.org/download/${
            platform === 'win32' ? 'windows/' : ''},`;
    return docker === 'stopped'
        ? 'Docker is installed but not running: open it, then try again.'
        : `You can also install ${site} and try again.`;
}

function run(
    [command, ...args]: string[], env?: Record<string, string>
): Promise<void> {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, {
            stdio: 'inherit', env: { ...process.env, ...env }
        });
        child.on('error', reject);
        child.on('close', code => code
            ? reject(new Error(`"${command}" ended with code ${code}`))
            : resolve());
    });
}

/** What is wrong with the connection, or null when it works. */
async function problem(url?: string): Promise<unknown> {
    const client = new pg.Client({
        ...url ? { connectionString: url } : { database: 'pitjob' },
        connectionTimeoutMillis: 5000
    });
    // A server that is still starting closes the connection later.
    client.on('error', err => console.warn('[db]', err.message));
    try {
        await client.connect();
        return null;
    } catch (err) {
        // The database does not exist yet: the server is fine.
        return (err as { code?: string }).code === '3D000' ? null : err;
    } finally {
        await client.end().catch(err => console.warn('[db]', err.message));
    }
}

/** The server answers, and does not like who is asking. */
export function isRefused(err: unknown): boolean {
    const { code = '', message = '' } = err as NodeJS.ErrnoException;
    return /^28/.test(code)
        // What pg says when the server wants a password and has none.
        || /password must be a string/.test(message);
}

/** The kind of error this can help with. */
export function isFixable(err: unknown): boolean {
    const { code = '' } = err as NodeJS.ErrnoException;
    return isRefused(err)
        || ['ECONNREFUSED', 'ENOENT', 'ENOTFOUND', 'ETIMEDOUT'].includes(code);
}

/** Just installed or just started takes some seconds to answer. */
async function waitFor(url: string | undefined): Promise<unknown> {
    let last = await problem(url);
    for (let at = 1; at < READY_TRIES && last && !isRefused(last); at++) {
        await setTimeout(1000);
        last = await problem(url);
    }
    return last;
}

/**
 * Goes on until there is a database to use, and gives its address, or
 * undefined for the usual place. Saved, so it asks only once.
 */
export async function setUpDatabase(
    first: unknown, saved?: string
): Promise<string | undefined> {
    console.log('');
    console.log(`${bold('pitjob')} keeps your jobs in PostgreSQL,`
        + ' a database on this computer.');
    let err = first;
    let url = saved;

    for (;;) {
        const refused = isRefused(err);
        console.log(`${mark('warn')} ${refused
            ? `It is running, but did not let you in: ${(err as Error).message}`
            : 'It is not answering.'}`);

        const found = await look();
        const fixes = fixesFor(
            found, refused, crypto.randomBytes(18).toString('hex')
        );
        if (!fixes.length) {
            console.log(byHand(found));
        }
        const picked = await choose('What should I do?', [
            ...fixes.map(fix => ({
                label: fix.label,
                hint: fix.commands.map(one => one.join(' ')).join(' && '),
                starts: true,
                act: async () => {
                    for (const [at, command] of fix.commands.entries()) {
                        console.log(dim(`$ ${command.join(' ')}`));
                        try {
                            await run(command, fix.env);
                        } catch (error) {
                            if (at !== fix.optional) {
                                throw error;
                            }
                        }
                    }
                    return fix.db ?? url;
                }
            })),
            {
                label: 'Use another one: type its address',
                hint: 'postgres://user:password@localhost/pitjob',
                starts: false,
                act: async () => await ask('Address: ') || url
            },
            {
                label: 'Try again', hint: '', starts: false,
                act: async () => url
            },
            {
                label: 'Leave', hint: '', starts: false,
                act: async () => process.exit(1)
            }
        ]);

        // Enter picks the first of the list, and it may install: what
        // is about to run is said again, and waits for a yes.
        if (picked.starts) {
            console.log('');
            console.log('This runs on your computer:');
            for (const line of picked.hint.split(' && ')) {
                console.log(`  ${paint('cyan', `$ ${line}`)}`);
            }
            if (!await confirm('Go ahead?')) {
                continue;
            }
        }

        try {
            const next = await picked.act();
            // An address with a typo will not start to work later.
            const waiting = spin('Waiting for it to answer');
            try {
                err = await (picked.starts ? waitFor(next) : problem(next));
            } finally {
                waiting.stop();
            }
            url = next;
        } catch (error) {
            // The command already said why, right above.
            console.log(paint('red', (error as Error).message));
            continue;
        }
        if (!err) {
            if (url !== saved) {
                const file = saveConfig({ db: url });
                console.log(dim(`Address saved in ${file}`));
            }
            console.log(`${mark('ok')} PostgreSQL is answering.`);
            return url;
        }
    }
}
