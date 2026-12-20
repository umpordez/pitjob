import fs from 'node:fs';
import path from 'node:path';
import knex, { type Knex } from 'knex';
import pg from 'pg';
import type { Hunt } from '../../../shared/hunts.js';
import { KEYED, type Keyed } from '../../../shared/settings.js';
import { hasClaudeCode } from '../../core/ai/claude-code.js';
import { keyOf } from '../../core/ai/index.js';
import { fileFor, readConfig } from '../../core/config.js';
import { Jobhunter } from '../../core/jobhunter.js';
import { HuntModel } from '../../core/models/hunts.js';
import { isFilled } from '../../core/models/profile.js';
import type { StoredSettings } from '../../core/models/settings.js';
import { ROOT, VERSION } from '../../core/root.js';
import type { Profile } from '../../../shared/profile.js';
import { isRefused } from './database-setup.js';
import { ago, mark, dim, type State } from './terminal.js';
import { isNewer, latestVersion } from './update.js';

// `pitjob doctor`: looks at everything a run needs and changes nothing.
// So it does not go through openDatabase() or the models that create
// their row when it is missing: it reads what is there.

/** One thing looked at, and what to do when it is not fine. */
export interface Check {
    name: string;
    state: State;
    text: string;
    fix?: string;
}

/** The oldest Node it runs on: the same as `engines` in package.json. */
export const NODE = [22, 12];

const AI_NAMES = {
    none: 'none', claudeCode: 'Claude Code', anthropic: 'Claude',
    openai: 'ChatGPT', gemini: 'Gemini', deepseek: 'DeepSeek',
    custom: 'your own server'
};

const isKeyed = (provider: string): provider is Keyed =>
    (KEYED as readonly string[]).includes(provider);

export function nodeCheck(version = process.versions.node): Check {
    const [major, minor] = version.split('.').map(Number);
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

/** Where the database is, in words, with no password. */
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
        // Said when it fails to open, by explain() in cli.ts.
        return 'an address that cannot be read';
    }
}

/** The AI that reads the jobs, and whether it has what it needs. */
export async function aiCheck(
    settings: StoredSettings | undefined
): Promise<Check> {
    const name = 'AI';
    const provider = settings?.provider ?? 'none';
    if (!settings || provider === 'none') {
        const found = await hasClaudeCode()
            ? 'Claude Code is on this computer'
            : KEYED.filter(one => keyOf({} as StoredSettings, one))
                .map(one => `a key of ${AI_NAMES[one]} is set`)[0];
        return {
            name, state: 'off',
            text: found
                ? `none picked yet. ${found}: the browser offers it`
                : 'none picked yet. Without one there are no scores',
            fix: 'Pick it in the browser, or: pitjob setup'
        };
    }
    const model = settings.model ? `, ${settings.model}` : '';
    const text = AI_NAMES[provider] + model;
    if (provider === 'claudeCode' && !await hasClaudeCode()) {
        return {
            name, state: 'fail',
            text: `${text}, but the "claude" command does not answer`,
            fix: 'Install Claude Code, or pick another one: pitjob setup'
        };
    }
    // A server of your own may take no key.
    if (
        isKeyed(provider) && provider !== 'custom'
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

/** Without an address, PGHOST and the like apply, as in `psql`. */
export function connectionOf(
    url?: string
): { database: string } | { connectionString: string } {
    return url ? { connectionString: url } : { database: 'pitjob' };
}

/** The migrations of this version that the database does not have. */
async function migrationsCheck(db: Knex): Promise<Check> {
    const name = 'Tables';
    const files = fs.readdirSync(path.join(ROOT, 'migrations'))
        .filter(file => file.endsWith('.sql'));
    let ran: string[];
    try {
        ran = await db('knex_migrations').pluck('name');
    } catch (err) {
        // 42P01: there is no such table.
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
            fix: 'Update: npx pitjob@latest, or npm install -g pitjob'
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

/** Whether the site answers on its port. */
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
        const health = await new Jobhunter(port, id).look();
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
            fix: 'Update: npx pitjob@latest, or npm install -g pitjob'
        }
        : {
            name: 'pitjob', state: 'ok',
            text: VERSION + (latest ? ', the newest' : '')
        };
}

function configCheck(given?: string): Check & { url?: string } {
    const name = 'Database';
    try {
        const saved = readConfig().db;
        const url = given || saved;
        return {
            name, state: 'ok', url,
            text: `${whereIs(url)}, ${given
                ? 'from --db or the environment'
                : saved ? `from ${fileFor('config.json')}` : 'the usual place'}`
        };
    } catch (err) {
        return { name, state: 'fail', text: (err as Error).message };
    }
}

/**
 * Every check, in the order a run needs them. The ones that need the
 * database are left out when it cannot be opened.
 */
export async function examine({ given, sitePort, jobhunterPort, isOffline }: {
    /** The address from --db or the environment. */
    given?: string;
    sitePort: number;
    jobhunterPort: number;
    /** Do not ask npm for the newest version. */
    isOffline: boolean;
}): Promise<Check[]> {
    const config = configCheck(given);
    const { url, ...address } = config;
    const checks = [nodeCheck(), await versionCheck(isOffline), address];
    if (config.state === 'fail') {
        return checks;
    }

    const name = 'PostgreSQL';
    const client = new pg.Client({
        ...connectionOf(url), connectionTimeoutMillis: 5000
    });
    try {
        await client.connect();
        const { rows: [{ version }] } = await client.query<{
            version: string;
        }>("SELECT current_setting('server_version') AS version");
        checks.push({
            name, state: 'ok', text: `answers, version ${version.split(' ')[0]}`
        });
    } catch (err) {
        const { code, message } = err as NodeJS.ErrnoException;
        // 3D000: the server is fine, and has no such database.
        checks.push(code === '3D000'
            ? {
                name, state: 'off',
                text: 'answers, and the database is not there yet',
                fix: 'The next start creates it: pitjob'
            }
            : {
                name, state: 'fail',
                text: isRefused(err)
                    ? `did not let you in: ${message}`
                    : `is not answering (${code || message})`,
                fix: 'Run "pitjob" in a terminal: it helps to start or '
                    + 'install one'
            });
        return checks;
    } finally {
        await client.end().catch(err => console.warn('[db]', err.message));
    }

    const db = knex({ client: 'pg', connection: connectionOf(url) });
    try {
        const tables = await migrationsCheck(db);
        checks.push(tables);
        if (tables.state === 'off' || tables.state === 'fail') {
            return checks;
        }
        const settings = await db<StoredSettings>('settings').first();
        const profile = await db<Profile>('profile').first();
        const [last] = await new HuntModel(db).list(1);
        checks.push(
            await aiCheck(settings),
            profileCheck(profile),
            searchCheck(last),
            await siteCheck(sitePort),
            settings
                ? await jobhunterCheck(jobhunterPort, settings.id)
                : { name: 'Jobhunter', state: 'off', text: 'off' }
        );
        return checks;
    } finally {
        await db.destroy();
    }
}

/** The checks as lines, each fix under what it fixes. */
export function checkLines(checks: Check[]): string[] {
    const wide = Math.max(...checks.map(({ name }) => name.length));
    return checks.flatMap(({ name, state, text, fix }) => [
        `  ${mark(state)} ${name.padEnd(wide)}  ${text}`,
        ...fix ? [dim(`    ${' '.repeat(wide)}  ${fix}`)] : []
    ]);
}
