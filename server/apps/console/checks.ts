import fs from 'node:fs';
import path from 'node:path';
import knex, { type Knex } from 'knex';
import pg from 'pg';
import type { Hunt } from '#shared/hunts.js';
import { KEYED } from '#shared/settings.js';
import { hasClaudeCode, keyOf } from '#core/ai/index.js';
import { fileFor, readConfig } from '#core/system/config.js';
import { Jobhunter } from '#core/apps/jobhunter.js';
import { HuntModel } from '#core/models/hunts.js';
import { isFilled } from '#core/models/profile.js';
import type { StoredSettings } from '#core/models/settings.js';
import { HOW_TO_UPDATE, ROOT, VERSION } from '#core/system/root.js';
import type { Profile } from '#shared/profile.js';
import { first } from '#core/util.js';
import { connectionOf, isRefused } from './database-setup.js';
import { ago, mark, dim, type State } from './terminal.js';
import { isNewer, latestVersion } from './update.js';

export interface Check {
    name: string;
    state: State;
    text: string;
    fix?: string;
}

export const NODE = [22, 12] as const;

const AI_NAMES = {
    none: 'none', claudeCode: 'Claude Code', anthropic: 'Claude',
    openai: 'ChatGPT', gemini: 'Gemini', deepseek: 'DeepSeek',
    custom: 'your own server'
};

export function nodeCheck(version = process.versions.node): Check {
    const [major = 0, minor = 0] = version.split('.').map(Number);
    const isEnough = major > NODE[0] || (major === NODE[0] && minor >= NODE[1]);
    return {
        name: 'Node.js',
        state: isEnough ? 'ok' : 'fail',
        text: version,
        ...!isEnough && {
            fix: `pitjob needs ${NODE.join('.')} or newer: https://nodejs.org`
        }
    };
}

export function whereIs(url?: string): string {
    if (!url) {
        return `"pitjob" on ${process.env.PGHOST || 'localhost'}`;
    }
    try {
        const { hostname, port, pathname, searchParams } = new URL(url);
        const host = hostname || searchParams.get('host') || 'localhost';
        return `"${decodeURIComponent(pathname.slice(1)) || 'pitjob'}" on `
            + host + (port ? `:${port}` : '');
    } catch {
        return 'an address that cannot be read';
    }
}

async function noAiCheck(): Promise<Check> {
    const [key] = KEYED.filter(one => keyOf({} as StoredSettings, one))
        .map(one => `a key of ${AI_NAMES[one]} is set`);
    const found = await hasClaudeCode()
        ? 'Claude Code is on this computer'
        : key;
    return {
        name: 'AI', state: 'off',
        text: found
            ? `none picked yet. ${found}: the browser offers it`
            : 'none picked yet. Without one there are no scores',
        fix: 'Pick it in the browser, or: pitjob setup'
    };
}

export async function aiCheck(
    settings: StoredSettings | undefined
): Promise<Check> {
    if (!settings || settings.provider === 'none') {
        return noAiCheck();
    }
    const name = 'AI';
    const { provider, model } = settings;
    const text = AI_NAMES[provider] + (model ? `, ${model}` : '');
    if (provider === 'claudeCode' && !await hasClaudeCode()) {
        return {
            name, state: 'fail',
            text: `${text}, but the "claude" command does not answer`,
            fix: 'Install Claude Code, or pick another one: pitjob setup'
        };
    }
    if (
        provider !== 'claudeCode' && provider !== 'custom'
        && !keyOf(settings, provider)
    ) {
        return {
            name, state: 'fail', text: `${text}, with no key`,
            fix: 'Give it one: pitjob setup'
        };
    }
    return { name, state: 'ok', text };
}

export function profileCheck(profile: Profile | undefined): Check {
    return profile && isFilled(profile)
        ? {
            name: 'Resume', state: 'ok',
            text: profile.resume.trim() ? 'in place' : 'titles and skills'
        }
        : {
            name: 'Resume', state: 'off', text: 'not yet',
            fix: 'Open pitjob and give it your resume'
        };
}

export function searchCheck(last: Hunt | undefined): Check {
    const name = 'Last search';
    if (!last) {
        return { name, state: 'off', text: 'none yet' };
    }
    if (last.status === 'running') {
        return { name, state: 'ok', text: 'running now' };
    }
    const when = ago(last.utc_finished_on ?? last.utc_created_on);
    return last.status === 'failed'
        ? {
            name, state: 'warn', text: `failed ${when}: ${last.error}`,
            fix: 'Try again: pitjob hunt'
        }
        : {
            name, state: 'ok',
            text: `${when}, ${last.created} new`
                + (last.status === 'stopped' ? ', stopped before the end' : '')
        };
}

async function migrationsCheck(db: Knex): Promise<Check> {
    const name = 'Tables';
    const files = fs.readdirSync(path.join(ROOT, 'migrations'))
        .filter(file => file.endsWith('.sql'));
    let ran: string[];
    try {
        ran = await db('knex_migrations').pluck('name');
    } catch (err) {
        if ((err as { code?: string }).code !== '42P01') {
            throw err;
        }
        return {
            name, state: 'off', text: 'none yet: the next start creates them'
        };
    }
    const waiting = files.filter(file => !ran.includes(file)).length;
    if (ran.some(file => !files.includes(file))) {
        return {
            name, state: 'fail',
            text: 'made by a newer pitjob than this one',
            fix: HOW_TO_UPDATE
        };
    }
    return waiting
        ? {
            name, state: 'warn',
            text: `${waiting} of ${files.length} changes to apply`,
            fix: 'The next start applies them: pitjob'
        }
        : { name, state: 'ok', text: `up to date, ${files.length} migrations` };
}

async function siteCheck(port: number): Promise<Check> {
    const name = 'Site';
    const address = `http://localhost:${port}`;
    try {
        const response = await fetch(`http://127.0.0.1:${port}/api/setup`, {
            signal: AbortSignal.timeout(2000)
        });
        const { ok } = await response.json() as { ok?: boolean };
        if (ok) {
            return { name, state: 'ok', text: `open at ${address}` };
        }
    } catch (err) {
        const { code } = (err as { cause?: { code?: string } }).cause ?? {};
        if (code === 'ECONNREFUSED') {
            return { name, state: 'off', text: 'closed. To open it: pitjob' };
        }
    }
    return {
        name, state: 'warn',
        text: `port ${port} is taken by another program`,
        fix: 'Use another one: pitjob --port 6000'
    };
}

async function jobhunterCheck(port: number, id: string): Promise<Check> {
    const name = 'Jobhunter';
    try {
        const health = await new Jobhunter(port, id).readHealth();
        return health
            ? {
                name, state: 'ok',
                text: `up on port ${port}, `
                    + (health.running ? 'searching now' : 'waiting')
            }
            : { name, state: 'off', text: 'off. pitjob starts it' };
    } catch (err) {
        return { name, state: 'warn', text: (err as Error).message };
    }
}

async function versionCheck(isOffline: boolean): Promise<Check> {
    const latest = isOffline ? null : await latestVersion();
    return latest && isNewer(latest, VERSION)
        ? {
            name: 'pitjob', state: 'warn',
            text: `${VERSION}, and ${latest} is out`,
            fix: HOW_TO_UPDATE
        }
        : {
            name: 'pitjob', state: 'ok',
            text: VERSION + (latest ? ', the newest' : '')
        };
}

function originOf(given: string | undefined, saved?: string): string {
    if (given) {
        return 'from --db or the environment';
    }
    return saved ? `from ${fileFor('config.json')}` : 'the usual place';
}

function configCheck(given?: string): Check {
    const name = 'Database';
    try {
        const { db: saved } = readConfig();
        return {
            name, state: 'ok',
            text: `${whereIs(given || saved)}, ${originOf(given, saved)}`
        };
    } catch (err) {
        return { name, state: 'fail', text: (err as Error).message };
    }
}

async function serverCheck(url: string | undefined): Promise<Check> {
    const name = 'PostgreSQL';
    const client = new pg.Client({
        ...connectionOf(url), connectionTimeoutMillis: 5000
    });
    try {
        await client.connect();
        const { rows } = await client.query<{
            version: string;
        }>("SELECT current_setting('server_version') AS version");
        const [version] = first(rows).version.split(' ');
        return { name, state: 'ok', text: `answers, version ${version}` };
    } catch (err) {
        const { code, message } = err as NodeJS.ErrnoException;
        if (code === '3D000') {
            return {
                name, state: 'off',
                text: 'answers, and the database is not there yet',
                fix: 'The next start creates it: pitjob'
            };
        }
        return {
            name, state: 'fail',
            text: isRefused(err)
                ? `did not let you in: ${message}`
                : `is not answering (${code || message})`,
            fix: 'Run "pitjob" in a terminal: it helps to start or '
                + 'install one'
        };
    } finally {
        await client.end().catch(err => console.warn('[db]', err.message));
    }
}

interface Examined {
    given?: string;
    sitePort: number;
    jobhunterPort: number;
    isOffline: boolean;
}

async function dataChecks(
    db: Knex, { sitePort, jobhunterPort }: Examined
): Promise<Check[]> {
    const tables = await migrationsCheck(db);
    if (tables.state === 'off' || tables.state === 'fail') {
        return [tables];
    }
    const settings = await db<StoredSettings>('settings').first();
    const profile = await db<Profile>('profile').first();
    const [last] = await new HuntModel(db).list(1);
    return [
        tables,
        await aiCheck(settings),
        profileCheck(profile),
        searchCheck(last),
        await siteCheck(sitePort),
        settings
            ? await jobhunterCheck(jobhunterPort, settings.id)
            : { name: 'Jobhunter', state: 'off', text: 'off' }
    ];
}

export async function examine(asked: Examined): Promise<Check[]> {
    const config = configCheck(asked.given);
    const checks = [nodeCheck(), await versionCheck(asked.isOffline), config];
    if (config.state === 'fail') {
        return checks;
    }

    const url = asked.given || readConfig().db;
    const server = await serverCheck(url);
    checks.push(server);
    if (server.state !== 'ok') {
        return checks;
    }

    const db = knex({ client: 'pg', connection: connectionOf(url) });
    try {
        return [...checks, ...await dataChecks(db, asked)];
    } finally {
        await db.destroy();
    }
}

export function checkLines(checks: Check[]): string[] {
    const wide = Math.max(...checks.map(({ name }) => name.length));
    return checks.flatMap(({ name, state, text, fix }) => [
        `  ${mark(state)} ${name.padEnd(wide)}  ${text}`,
        ...fix ? [dim(`    ${' '.repeat(wide)}  ${fix}`)] : []
    ]);
}
