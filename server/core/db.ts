import fs from 'node:fs';
import path from 'node:path';
import knex, { type Knex } from 'knex';
import pg from 'pg';
import { ROOT } from './root.js';

const MIGRATIONS = path.join(ROOT, 'migrations');
// Any two numbers, the same in every app.
const MIGRATING = 5858;
const HUNTING = 5859;

// A DATE has no time zone: keep "2026-12-31" instead of a Date that
// can land on the day before.
pg.types.setTypeParser(pg.types.builtins.DATE, value => value);

// Each .sql file of migrations/ runs once, in name order.
const migrationSource: Knex.MigrationSource<string> = {
    getMigrations: async () => fs.readdirSync(MIGRATIONS)
        .filter(file => file.endsWith('.sql')).sort(),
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

/** Without a url, PGHOST, PGUSER, PGPASSWORD… apply, as in `psql`. */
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
        // 3D000: the database does not exist.
        if ((err as { code?: string }).code !== '3D000') {
            throw err;
        }
        const admin = new pg.Client(connectionTo(url, 'postgres'));
        await admin.connect();
        try {
            await admin.query(
                `CREATE DATABASE ${pg.escapeIdentifier(client.database!)}`
            );
        } catch (err) {
            // 42P04, 23505: another app was faster.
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

/**
 * Only one jobhunter per database, whatever its port: two would search
 * the same sites, and each would close the search of the other. The
 * place is kept while the connection is open.
 */
export async function takePlace(
    url: string | undefined, onLost: (err: Error) => void
): Promise<pg.Client | null> {
    const client = new pg.Client(connectionTo(url));
    client.on('error', onLost);
    await client.connect();
    const { rows: [{ isMine }] } = await client.query<{ isMine: boolean }>(
        'SELECT pg_try_advisory_lock($1) AS "isMine"', [HUNTING]
    );
    if (!isMine) {
        await client.end();
        return null;
    }
    return client;
}

/** Connects, creating the database and its tables when needed. */
export async function openDatabase(url?: string): Promise<Knex> {
    await createIfMissing(url);
    const db = knex({ client: 'pg', connection: connectionTo(url) });
    // The apps can start together: the second waits for the first.
    const turn = new pg.Client(connectionTo(url));
    await turn.connect();
    try {
        await turn.query('SELECT pg_advisory_lock($1)', [MIGRATING]);
        await db.migrate.latest({ migrationSource });
    } catch (err) {
        await db.destroy();
        throw err;
    } finally {
        await turn.end();
    }
    return db;
}
