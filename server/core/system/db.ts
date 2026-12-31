import fs from 'node:fs';
import path from 'node:path';
import knex, { type Knex } from 'knex';
import pg from 'pg';
import { ROOT } from './root.js';
import { first } from '../util.js';

const MIGRATIONS = path.join(ROOT, 'migrations');
const MIGRATION_LOCK = 5858;
const JOBHUNTER_LOCK = 5859;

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

async function createIfMissing(url?: string): Promise<void> {
    const client = new pg.Client(connectionTo(url));
    try {
        await client.connect();
    } catch (err) {
        if ((err as { code?: string }).code !== '3D000') {
            throw err;
        }
        const name = client.database;
        if (!name) {
            throw err;
        }
        const admin = new pg.Client(connectionTo(url, 'postgres'));
        await admin.connect();
        try {
            await admin.query(
                `CREATE DATABASE ${pg.escapeIdentifier(name)}`
            );
        } catch (err) {
            if (!['42P04', '23505'].includes(
                (err as { code?: string }).code ?? ''
            )) {
                throw err;
            }
        } finally {
            await admin.end();
        }
        console.log(`Created the database "${client.database}"`);
        return;
    }
    await client.end();
}

export async function takePlace(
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

export async function isUpToDate(db: Knex): Promise<boolean> {
    const ran = await db<{ name: string }>('knex_migrations').pluck('name');
    return migrationFiles().every(file => ran.includes(file));
}

export async function openDatabase(url?: string): Promise<Knex> {
    await createIfMissing(url);
    const db = knex({ client: 'pg', connection: connectionTo(url) });
    const turn = new pg.Client(connectionTo(url));
    await turn.connect();
    try {
        await turn.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK]);
        await db.migrate.latest({ migrationSource });
    } catch (err) {
        await db.destroy();
        throw err;
    } finally {
        await turn.end();
    }
    return db;
}
