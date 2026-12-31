import knex, { type Knex } from 'knex';
import { auditTo } from '#core/audit.js';
import { readConfig } from '#core/system/config.js';
import { isUpToDate, openDatabase } from '#core/system/db.js';
import { connectionOf, isFixable, setUpDatabase } from './database-setup.js';
import { codedError, databaseError } from './errors.js';
import { canAsk } from './terminal.js';

interface Connected {
    db: Knex;
    url: string | undefined;
}

async function openAudited(url: string | undefined): Promise<Connected> {
    const db = await openDatabase(url);
    auditTo(db);
    return { db, url };
}

export async function connect(given?: string): Promise<Connected> {
    const url = given || readConfig().db;
    try {
        return await openAudited(url);
    } catch (err) {
        if (given || !canAsk() || !isFixable(err)) {
            throw err;
        }
        return openAudited(await setUpDatabase(err, url));
    }
}

export function openUnchecked(url: string | undefined): Knex {
    return knex({
        client: 'pg',
        connection: connectionOf(url),
        log: { warn() {}, error() {} }
    });
}

export async function openReady(url: string | undefined): Promise<Knex> {
    const db = openUnchecked(url);
    try {
        await db('settings').first('id');
        if (!await isUpToDate(db)) {
            throw codedError('notSetUp');
        }
        auditTo(db);
        return db;
    } catch (err) {
        await db.destroy();
        throw databaseError(err, url);
    }
}
