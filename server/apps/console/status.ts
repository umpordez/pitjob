import type { Knex } from 'knex';
import { type Hunt, lastUpdate } from '#shared/hunts.js';
import type { Jobhunter } from '#core/apps/jobhunter.js';
import { HuntModel } from '#core/models/hunts.js';
import { JobModel, type Summary } from '#core/models/jobs.js';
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
        new JobModel(db).summary(),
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
