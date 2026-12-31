import type { Knex } from 'knex';
import { type Hunt, lastUpdate } from '#shared/hunts.js';
import { Jobhunter } from '#core/apps/jobhunter.js';
import { HuntModel } from '#core/models/hunts.js';
import { StatsModel, type Summary } from '#core/models/stats.js';
import type { StoredSettings } from '#core/models/settings.js';
import { env } from '#core/system/env.js';
import { readConfig } from '#core/system/config.js';
import { openUnchecked } from './database.js';
import { codedError, databaseError } from './errors.js';
import { ago, bold, count, dim } from './terminal.js';

export interface Status extends Summary {
    last: Pick<Hunt, 'created' | 'utc_finished_on'> | null;
    searching: boolean;
    up: boolean;
}

export async function readStatus(
    db: Knex, jobhunter: Jobhunter
): Promise<Status> {
    const [summary, hunts, up] = await Promise.all([
        new StatsModel(db).readSummary(),
        new HuntModel(db).list(10),
        jobhunter.isUp()
    ]);
    const last = lastUpdate(hunts);
    return {
        ...summary,
        last: last
            ? { created: last.created, utc_finished_on: last.utc_finished_on }
            : null,
        searching: hunts[0]?.status === 'running',
        up
    };
}

function some(parts: [number, string, string?][], none: string): string {
    return parts.filter(([n]) => n)
        .map(([n, one, many]) => count(n, one, many)).join(', ') || none;
}

const line = (name: string, text: string): string =>
    `  ${dim(name.padEnd(9))}${text}`;

export function statusLines(status: Status): string[] {
    const { last, good } = status;
    const when = last?.utc_finished_on
        ? `${ago(last.utc_finished_on)}, ${last.created} new`
        : 'never ran. Start one in Find jobs, or: pitjob hunt';
    return [
        line('Inbox', some([
            [good, 'good fit'], [status.maybe, 'maybe', 'maybe'],
            [status.unscored, 'not scored', 'not scored']
        ], 'nothing new')),
        line('Applied', some([
            [status.applied, 'waiting for an answer', 'waiting for an answer'],
            [status.interview, 'interview'], [status.offer, 'offer'],
            [status.favorites, 'favorite to apply', 'favorites to apply']
        ], 'none yet')),
        line('Search', status.searching ? bold('running now') : when)
    ];
}

async function readFrom(db: Knex): Promise<Status> {
    try {
        const settings = await db<StoredSettings>('settings').first('id');
        if (!settings) {
            throw codedError('notSetUp');
        }
        return await readStatus(
            db, new Jobhunter(Number(env.jobhunterPort), settings.id)
        );
    } catch (err) {
        throw databaseError(err);
    } finally {
        await db.destroy();
    }
}

export async function showStatus(
    { db, json }: { db?: string; json: boolean }
): Promise<void> {
    const status = await readFrom(openUnchecked(db || readConfig().db));
    if (json) {
        console.log(JSON.stringify(status, null, 4));
        return;
    }
    console.log(['', ...statusLines(status), '', dim(status.up
        ? '  The jobhunter is up. To search now: pitjob hunt'
        : '  The jobhunter is off: pitjob starts it.'), ''].join('\n'));
}
