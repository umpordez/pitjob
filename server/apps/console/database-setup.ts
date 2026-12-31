import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import os from 'node:os';
import { setTimeout } from 'node:timers/promises';
import type { Knex } from 'knex';
import { auditTo } from '#core/audit.js';
import { readConfig, saveConfig } from '#core/config.js';
import {
    isMissingDatabase, openDatabase, readServerVersion
} from '#core/db.js';
import {
    ask, bold, canAsk, choose, confirm, dim, mark, paint, spin
} from './terminal.js';

const CONTAINER = 'pitjob-db';
const DOCKER_PORT = 54329;
const VERSION = 18;
const SOCKET = 'postgres:///pitjob?host=/var/run/postgresql';
const READY_TRIES = 60;

export interface Found {
    platform: NodeJS.Platform;
    user: string;
    brew: boolean;
    formula: string;
    apt: boolean;
    server: boolean;
    docker: 'running' | 'stopped' | 'missing';
    container: boolean;
}

interface Fix {
    label: string;
    commands: string[][];
    db?: string;
    env?: Record<string, string>;
    optional?: number;
}

function output(command: string, args: string[]): Promise<string | null> {
    return new Promise(resolve => {
        execFile(command, args, { timeout: 15_000 }, (err, stdout) => {
            resolve(err ? null : stdout.trim());
        });
    });
}

function dockerState(
    version: string | null, containers: string | null
): Found['docker'] {
    if (version === null) {
        return 'missing';
    }
    return containers === null ? 'stopped' : 'running';
}

async function inspectSystem(): Promise<Found> {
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
        formula: (brewed ?? '').split('\n')
            .filter(name => /^postgresql(@\d+)?$/.test(name))
            .sort().pop() ?? '',
        apt: apt !== null,
        server: !!server,
        docker: dockerState(docker, containers),
        container: !!containers?.split('\n').includes(CONTAINER)
    };
}

function installedFix(
    { platform, user, brew, formula, apt, server }: Found, refused: boolean
): Fix | undefined {
    const linux = platform === 'linux';
    const role = [
        'sudo', '-u', 'postgres', 'createuser', '--createdb', user
    ];

    if (refused) {
        return linux ? {
            label: `Let your user "${user}" create databases`,
            commands: [role], db: SOCKET, optional: 0
        } : undefined;
    }
    if (formula) {
        return {
            label: 'Start the PostgreSQL you have',
            commands: [['brew', 'services', 'start', formula]]
        };
    }
    if (brew) {
        return {
            label: 'Install PostgreSQL with Homebrew',
            commands: [
                ['brew', 'install', `postgresql@${VERSION}`],
                ['brew', 'services', 'start', `postgresql@${VERSION}`]
            ]
        };
    }
    if (linux && server) {
        return {
            label: 'Start the PostgreSQL you have',
            commands: [['sudo', 'systemctl', 'start', 'postgresql'], role],
            db: SOCKET, optional: 1
        };
    }
    return linux && apt ? {
        label: 'Install PostgreSQL with apt',
        commands: [
            ['sudo', 'apt-get', 'install', '-y', 'postgresql'],
            ['sudo', 'systemctl', 'enable', '--now', 'postgresql'],
            role
        ],
        db: SOCKET, optional: 2
    } : undefined;
}

const START_CONTAINER: Fix = {
    label: 'Start the one pitjob made in Docker',
    commands: [['docker', 'start', CONTAINER]]
};

const containerFix = (password: string): Fix => ({
    label: 'Run PostgreSQL in Docker',
    commands: [[
        'docker', 'run', '-d', '--name', CONTAINER,
        '--restart', 'unless-stopped',
        '-p', `127.0.0.1:${DOCKER_PORT}:5432`,
        '-v', 'pitjob-data:/var/lib/postgresql',
        '-e', 'POSTGRES_PASSWORD',
        `postgres:${VERSION}`
    ]],
    env: { POSTGRES_PASSWORD: password },
    db: `postgres://postgres:${password}@127.0.0.1:${DOCKER_PORT}/pitjob`
});

export function fixesFor(
    found: Found, refused: boolean, password: string
): Fix[] {
    const installed = installedFix(found, refused);
    const fixes = installed ? [installed] : [];
    if (found.docker !== 'running') {
        return fixes;
    }
    return found.container
        ? [START_CONTAINER, ...fixes]
        : [...fixes, containerFix(password)];
}

function installHint({ platform, docker }: Found): string {
    const site = platform === 'darwin'
        ? 'Postgres.app, from https://postgresapp.com,'
        : `PostgreSQL, from https://www.postgresql.org/download/${
            platform === 'win32' ? 'windows/' : ''},`;
    return docker === 'stopped'
        ? 'Docker is installed but not running: open it, then try again.'
        : `You can also install ${site} and try again.`;
}

function run(
    [command = '', ...args]: string[], env?: Record<string, string>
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

async function findProblem(url?: string): Promise<unknown> {
    try {
        await readServerVersion(url);
        return null;
    } catch (err) {
        return isMissingDatabase(err) ? null : err;
    }
}

export function isRefused(err: unknown): boolean {
    const { code = '', message = '' } = err as NodeJS.ErrnoException;
    return /^28/.test(code)
        || /password must be a string/.test(message);
}

export function isFixable(err: unknown): boolean {
    const { code = '' } = err as NodeJS.ErrnoException;
    return isRefused(err)
        || ['ECONNREFUSED', 'ENOENT', 'ENOTFOUND', 'ETIMEDOUT'].includes(code);
}

async function waitUntilReady(url: string | undefined): Promise<unknown> {
    let last = await findProblem(url);
    for (let at = 1; at < READY_TRIES && last && !isRefused(last); at++) {
        await setTimeout(1000);
        last = await findProblem(url);
    }
    return last;
}

async function runFix({ commands, env, optional }: Fix): Promise<void> {
    for (const [at, command] of commands.entries()) {
        console.log(dim(`$ ${command.join(' ')}`));
        try {
            await run(command, env);
        } catch (err) {
            if (at !== optional) {
                throw err;
            }
        }
    }
}

function confirmFix({ commands }: Fix): Promise<boolean> {
    console.log('');
    console.log('This runs on your computer:');
    for (const command of commands) {
        console.log(`  ${paint('cyan', `$ ${command.join(' ')}`)}`);
    }
    return confirm('Go ahead?');
}

interface Way {
    label: string;
    hint?: string;
    fix?: Fix;
    act(): Promise<string | undefined>;
}

class DatabaseSetup {
    private url: string | undefined;

    constructor(
        private problem: unknown, private readonly saved: string | undefined
    ) {
        this.url = saved;
    }

    async run(): Promise<string | undefined> {
        console.log('');
        console.log(`${bold('pitjob')} keeps your jobs in PostgreSQL,`
            + ' a database on this computer.');
        while (this.problem) {
            await this.tryOnce();
        }
        if (this.url !== this.saved) {
            const file = saveConfig({ db: this.url });
            console.log(dim(`Address saved in ${file}`));
        }
        console.log(`${mark('ok')} PostgreSQL is answering.`);
        return this.url;
    }

    private async tryOnce(): Promise<void> {
        const refused = isRefused(this.problem);
        console.log(`${mark('warn')} ${refused
            ? 'It is running, but did not let you in: '
                + (this.problem as Error).message
            : 'It is not answering.'}`);

        const { fix, act } = await choose(
            'What should I do?', await this.findWays(refused)
        );
        if (fix && !await confirmFix(fix)) {
            return;
        }
        try {
            const url = await act();
            const waiting = spin('Waiting for it to answer');
            this.problem = await (fix ? waitUntilReady(url) : findProblem(url))
                .finally(() => waiting.stop());
            this.url = url;
        } catch (err) {
            console.log(paint('red', (err as Error).message));
        }
    }

    private async findWays(refused: boolean): Promise<Way[]> {
        const found = await inspectSystem();
        const password = crypto.randomBytes(18).toString('hex');
        const fixes = fixesFor(found, refused, password);
        if (!fixes.length) {
            console.log(installHint(found));
        }
        return [
            ...fixes.map(fix => ({
                label: fix.label,
                hint: fix.commands.map(one => one.join(' ')).join(' && '),
                fix,
                act: async () => {
                    await runFix(fix);
                    return fix.db ?? this.url;
                }
            })),
            {
                label: 'Use another one: type its address',
                hint: 'postgres://user:password@localhost/pitjob',
                act: async () => await ask('Address: ') || this.url
            },
            { label: 'Try again', act: async () => this.url },
            { label: 'Leave', act: async () => process.exit(1) }
        ];
    }
}

interface Connected {
    db: Knex;
    url: string | undefined;
}

async function connect(url: string | undefined): Promise<Connected> {
    const db = await openDatabase(url);
    auditTo(db);
    return { db, url };
}

export async function connectOrSetUp(given?: string): Promise<Connected> {
    const url = given || readConfig().db;
    try {
        return await connect(url);
    } catch (err) {
        if (given || !canAsk() || !isFixable(err)) {
            throw err;
        }
        return connect(await new DatabaseSetup(err, url).run());
    }
}
