import type { Knex } from 'knex';
import { STATUSES, type Status } from '#shared/jobs.js';
import type { Stats, Week } from '#shared/stats.js';
import { first } from '../util.js';
import { emptyCounts, FAVORITES, NOT_CLOSED_IN_INBOX } from './job-list.js';

const WEEKS = 8;

export interface Summary {
    good: number;
    maybe: number;
    unscored: number;
    favorites: number;
    applied: number;
    interview: number;
    offer: number;
}

interface StatusCount {
    status: Status;
    count: string;
}

function countsOf(groups: StatusCount[]): Record<Status, number> {
    const counts = emptyCounts(STATUSES);
    for (const { status, count } of groups) {
        counts[status] = Number(count);
    }
    return counts;
}

export class StatsModel {
    constructor(private readonly db: Knex) {}

    async countByStatus(): Promise<Record<Status, number>> {
        const groups = await this.db('jobs').select('status')
            .count('* as count').groupBy('status') as
            unknown as StatusCount[];
        return countsOf(groups);
    }

    async readSummary(): Promise<Summary> {
        const isNew = "status = 'new' AND";
        const { rows } = await this.db.raw<{ rows: Summary[] }>(`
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
                (count(*) FILTER (WHERE status = 'offer'))::int AS offer
            FROM jobs
        `);
        return first(rows);
    }

    async read(): Promise<Stats> {
        const groups = await this.db('jobs')
            .select('status').groupBy('status').whereRaw(NOT_CLOSED_IN_INBOX)
            .select(this.db.raw(
                "CASE WHEN status <> 'new' OR count(verdict) = 0"
                + ' THEN count(*)'
                + " ELSE count(*) FILTER (WHERE verdict IN ('go', 'maybe'))"
                + ' END AS count'
            )) as unknown as StatusCount[];
        const [starred] = await this.db('jobs').whereRaw(FAVORITES)
            .count('* as count');

        const sent = first(await this.db('jobs').whereNotNull('applied_on')
            .whereNull('duplicate_of')
            .count('* as applied')
            .select(this.db.raw(
                "count(*) FILTER (WHERE status IN ('interview', 'offer'))"
                + ' AS answered'
            )) as unknown as { applied: string; answered: string }[]);

        const weeks = await this.db.raw<{ rows: Week[] }>(`
            SELECT to_char(week, 'YYYY-MM-DD') AS week,
                count(jobs.id)::int AS applied
            FROM generate_series(
                date_trunc('week', now()) - (? - 1) * interval '1 week',
                date_trunc('week', now()),
                interval '1 week'
            ) AS week
            LEFT JOIN jobs
                ON date_trunc('week', jobs.applied_on) = week
                AND jobs.duplicate_of IS NULL
            GROUP BY week ORDER BY week
        `, [WEEKS]);

        const replies = first((await this.db.raw<{
            rows: { replied: number; days: number | null }[];
        }>(`
            SELECT count(*)::int AS replied,
                round(percentile_cont(0.5) WITHIN GROUP (
                    ORDER BY came_on - applied_on
                ))::int AS days
            FROM (
                SELECT jobs.applied_on,
                    min((detail->>'received_on')::date) AS came_on
                FROM history JOIN jobs ON jobs.id = history.job_id
                WHERE history.kind = 'replied'
                    AND detail->>'reply' <> 'received'
                GROUP BY jobs.id
            ) AS firsts
            WHERE came_on >= applied_on
        `)).rows);

        return {
            counts: countsOf(groups),
            favorites: Number(starred?.count),
            applied: Number(sent.applied),
            answered: Number(sent.answered),
            replied: replies.replied,
            days_to_reply: replies.days,
            weeks: weeks.rows
        };
    }
}
