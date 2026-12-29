import type { Knex } from 'knex';
import { type Hunt, lastUpdate } from '../../shared/hunts.js';
import type { Jobhunter } from '../../core/jobhunter.js';
import { HuntModel } from '../../core/models/hunts.js';
import { first } from '../../core/util.js';
import { ago, bold, count, dim, paint } from './terminal.js';

interface Counts {
    good: number;
    maybe: number;
    unscored: number;
    favorites: number;
    applied: number;
    interview: number;
    offer: number;
    follow_ups: number;
}

export interface Status extends Counts {
    last: Pick<Hunt, 'created' | 'utc_finished_on'> | null;
    searching: boolean;
    up: boolean;
}

export async function readStatus(
    db: Knex, jobhunter: Jobhunter
): Promise<Status> {
    const isNew = "status = 'new' AND";
    const [{ rows }, hunts, health] = await Promise.all([
        db.raw<{ rows: Counts[] }>(`
            SELECT
                (count(*) FILTER (WHERE ${isNew} verdict = 'go'))::int AS good,
                (count(*) FILTER (WHERE ${isNew} verdict = 'maybe'))::int
                    AS maybe,
                (count(*) FILTER (WHERE ${isNew} verdict IS NULL))::int
                    AS unscored,
                (count(*) FILTER (WHERE ${isNew} favorite))::int
                    AS favorites,
                (count(*) FILTER (WHERE status = 'applied'))::int AS applied,
                (count(*) FILTER (WHERE status = 'interview'))::int
                    AS interview,
                (count(*) FILTER (WHERE status = 'offer'))::int AS offer,
                (count(*) FILTER (
                    WHERE follow_up_on <= now() AND status
                        IN ('new', 'applied', 'interview', 'offer')
                ))::int AS follow_ups
            FROM jobs
        `),
        new HuntModel(db).list(10),
        jobhunter.health()
    ]);
    const last = lastUpdate(hunts);
    return {
        ...first(rows),
        last: last
            ? { created: last.created, utc_finished_on: last.utc_finished_on }
            : null,
        searching: hunts[0]?.status === 'running',
        up: !!health
    };
}

function some(parts: [number, string, string?][], none: string): string {
    return parts.filter(([n]) => n)
        .map(([n, one, many]) => count(n, one, many)).join(', ') || none;
}

export function statusLines(status: Status): string[] {
    const { last, good, follow_ups: followUps } = status;
    const when = last?.utc_finished_on
        ? `${ago(last.utc_finished_on)}, ${last.created} new`
        : 'never ran. Start one in Find jobs, or: pitjob hunt';
    const line = (name: string, text: string): string =>
        `  ${dim(name.padEnd(9))}${text}`;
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
        ...followUps ? [line('Today', paint(
            'yellow', `${count(followUps, 'reminder')} due`
        ))] : [],
        line('Search', status.searching ? bold('running now') : when)
    ];
}
