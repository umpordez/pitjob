import type { Knex } from 'knex';
import { type Hunt, lastUpdate } from '../../../shared/hunts.js';
import type { Jobhunter } from '../../core/jobhunter.js';
import { HuntModel } from '../../core/models/hunts.js';
import { ago, bold, count, dim, paint } from './terminal.js';

export interface Status {
    good: number;
    maybe: number;
    unscored: number;
    saved: number;
    applied: number;
    interview: number;
    offer: number;
    follow_ups: number;
    last: Pick<Hunt, 'created' | 'utc_finished_on'> | null;
    searching: boolean;
    up: boolean;
}

export async function readStatus(
    db: Knex, jobhunter: Jobhunter
): Promise<Status> {
    const isNew = "status = 'new' AND";
    const [{ rows: [jobs] }, hunts, health] = await Promise.all([
        db.raw<{ rows: Record<string, number>[] }>(`
            SELECT
                (count(*) FILTER (WHERE ${isNew} verdict = 'go'))::int AS good,
                (count(*) FILTER (WHERE ${isNew} verdict = 'maybe'))::int
                    AS maybe,
                (count(*) FILTER (WHERE ${isNew} verdict IS NULL))::int
                    AS unscored,
                (count(*) FILTER (WHERE status = 'saved'))::int AS saved,
                (count(*) FILTER (WHERE status = 'applied'))::int AS applied,
                (count(*) FILTER (WHERE status = 'interview'))::int
                    AS interview,
                (count(*) FILTER (WHERE status = 'offer'))::int AS offer,
                (count(*) FILTER (
                    WHERE follow_up_on <= now() AND status
                        IN ('saved', 'applied', 'interview', 'offer')
                ))::int AS follow_ups
            FROM jobs
        `),
        new HuntModel(db).list(10),
        jobhunter.health()
    ]);
    const last = lastUpdate(hunts);
    return {
        good: jobs.good,
        maybe: jobs.maybe,
        unscored: jobs.unscored,
        saved: jobs.saved,
        applied: jobs.applied,
        interview: jobs.interview,
        offer: jobs.offer,
        follow_ups: jobs.follow_ups,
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
            [status.saved, 'saved to apply', 'saved to apply']
        ], 'none yet')),
        ...followUps ? [line('Today', paint(
            'yellow', `${count(followUps, 'reminder')} due`
        ))] : [],
        line('Search', status.searching ? bold('running now') : when)
    ];
}
