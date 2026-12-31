import fs from 'node:fs';
import path from 'node:path';
import knex, { type Knex } from 'knex';
import pg from 'pg';
import { ROOT } from './root.js';
import { first } from './util.js';

const MIGRATIONS = path.join(ROOT, 'migrations');
const MIGRATION_LOCK = 5858;
const JOBHUNTER_LOCK = 5859;
const NO_DATABASE = '3D000';
const NO_TABLE = '42P01';
const NO_COLUMN = '42703';
const CREATED_BY_ANOTHER = ['42P04', '23505'];
const SERVER_TIMEOUT = 5000;

pg.types.setTypeParser(pg.types.builtins.DATE, value => value);

const migrationFiles = (): string[] => fs.readdirSync(MIGRATIONS)
    .filter(file => file.endsWith('.sql')).sort();

const migrationSource: Knex.MigrationSource<string> = {
    getMigrations: async () => migrationFiles(),
    getMigrationName: file => file,
    getMigration: async file => ({
        up: db => db.raw(
            fs.readFileSync(path.join(MIGRATIONS, file), 'utf8')
        ),
        down: () => {
            throw new Error('Migrations only go forward');
        }
    })
};

function connectionTo(
    url: string | undefined, database?: string
): { database: string } | { connectionString: string } {
    if (!url) {
        return { database: database ?? 'pitjob' };
    }
    const target = new URL(url);
    if (database) {
        target.pathname = database;
    }
    return { connectionString: target.href };
}

const codeOf = (err: unknown): string | undefined =>
    (err as { code?: string }).code;

export const isMissingDatabase = (err: unknown): boolean =>
    codeOf(err) === NO_DATABASE;

export const notSetUp = (): Error =>
    Object.assign(new Error('notSetUp'), { code: 'notSetUp' });

export function asNotSetUp(err: unknown): unknown {
    const code = codeOf(err) ?? '';
    return [NO_DATABASE, NO_TABLE, NO_COLUMN].includes(code)
        ? notSetUp()
        : err;
}

export async function readServerVersion(url?: string): Promise<string> {
    const client = new pg.Client({
        ...connectionTo(url), connectionTimeoutMillis: SERVER_TIMEOUT
    });
    client.on('error', err => console.warn('[db]', err.message));
    try {
        await client.connect();
        const { rows } = await client.query<{ version: string }>(
            "SELECT current_setting('server_version') AS version"
        );
        return first(first(rows).version.split(' '));
    } finally {
        await client.end().catch(err => console.warn('[db]', err.message));
    }
}

async function createDatabase(
    url: string | undefined, name: string
): Promise<void> {
    const admin = new pg.Client(connectionTo(url, 'postgres'));
    await admin.connect();
    try {
        await admin.query(`CREATE DATABASE ${pg.escapeIdentifier(name)}`);
    } catch (err) {
        if (!CREATED_BY_ANOTHER.includes(codeOf(err) ?? '')) {
            throw err;
        }
    } finally {
        await admin.end();
    }
    console.log(`Created the database "${name}"`);
}

async function createIfMissing(url?: string): Promise<void> {
    const client = new pg.Client(connectionTo(url));
    try {
        await client.connect();
    } catch (err) {
        if (!isMissingDatabase(err) || !client.database) {
            throw err;
        }
        await createDatabase(url, client.database);
        return;
    }
    await client.end();
}

export async function lockJobhunter(
    url: string | undefined, onLost: (err: Error) => void
): Promise<pg.Client | null> {
    const client = new pg.Client(connectionTo(url));
    client.on('error', onLost);
    await client.connect();
    const { rows } = await client.query<{ isMine: boolean }>(
        'SELECT pg_try_advisory_lock($1) AS "isMine"', [JOBHUNTER_LOCK]
    );
    const { isMine } = first(rows);
    if (!isMine) {
        await client.end();
        return null;
    }
    return client;
}

interface Migrations {
    files: string[];
    ran: string[];
}

export async function readMigrations(db: Knex): Promise<Migrations> {
    const files = migrationFiles();
    try {
        const ran = await db<{ name: string }>('knex_migrations')
            .pluck('name');
        return { files, ran };
    } catch (err) {
        if (codeOf(err) !== NO_TABLE) {
            throw err;
        }
        return { files, ran: [] };
    }
}

export function openUnchecked(url?: string): Knex {
    return knex({
        client: 'pg',
        connection: async () => connectionTo(url),
        log: { warn() {}, error() {} }
    });
}

export async function openReady(url?: string): Promise<Knex> {
    const db = openUnchecked(url);
    try {
        const { files, ran } = await readMigrations(db);
        if (files.some(file => !ran.includes(file))) {
            throw notSetUp();
        }
        return db;
    } catch (err) {
        await db.destroy();
        throw asNotSetUp(err);
    }
}

export async function openDatabase(url?: string): Promise<Knex> {
    await createIfMissing(url);
    const db = knex({ client: 'pg', connection: connectionTo(url) });
    const lock = new pg.Client(connectionTo(url));
    await lock.connect();
    try {
        await lock.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK]);
        await db.migrate.latest({ migrationSource });
    } catch (err) {
        await db.destroy();
        throw err;
    } finally {
        await lock.end();
    }
    return db;
}
