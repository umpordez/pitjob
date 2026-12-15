import fs from 'node:fs';
import path from 'node:path';
import knex, { type Knex } from 'knex';
import pg from 'pg';
import { ROOT } from './root.js';

const MIGRATIONS = path.join(ROOT, 'migrations');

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
        } finally {
            await admin.end();
        }
        console.log(`Created the database "${client.database}"`);
        return;
    }
    await client.end();
}

/** Connects, creating the database and its tables when needed. */
export async function openDatabase(url?: string): Promise<Knex> {
    await createIfMissing(url);
    const db = knex({ client: 'pg', connection: connectionTo(url) });
    await db.migrate.latest({ migrationSource });
    return db;
}
