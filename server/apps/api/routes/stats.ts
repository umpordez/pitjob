import { Router } from 'express';
import type { Knex } from 'knex';
import { STATUSES, type Status } from '../../../../shared/jobs.js';
import type { Stats, Week } from '../../../../shared/stats.js';

const WEEKS = 8;

/** Mounted on /api/stats: how the search is going, in a few numbers. */
export function statsRoutes(db: Knex): Router {
    const router = Router();

    router.get('/', async (_req, res) => {
        const groups = await db('jobs')
            .select('status').groupBy('status')
            // The number next to the inbox is what is worth reading:
            // what the AI picked, or all of it while it read nothing.
            .select(db.raw(
                "CASE WHEN status <> 'new' OR count(verdict) = 0"
                + ' THEN count(*)'
                + " ELSE count(*) FILTER (WHERE verdict IN ('go', 'maybe'))"
                + ' END AS count'
            )) as
            unknown as { status: Status; count: string }[];
        const counts = Object.fromEntries(STATUSES.map(s => [
            s, Number(groups.find(g => g.status === s)?.count ?? 0)
        ])) as Record<Status, number>;

        const [sent] = await db('jobs').whereNotNull('applied_on')
            .count('* as applied')
            .select(db.raw(
                "count(*) FILTER (WHERE status IN ('interview', 'offer'))"
                + ' AS answered'
            )) as unknown as { applied: string; answered: string }[];

        // Every week shows, also the ones with nothing sent.
        const weeks = await db.raw<{ rows: Week[] }>(`
            SELECT to_char(week, 'YYYY-MM-DD') AS week,
                count(jobs.id)::int AS applied
            FROM generate_series(
                date_trunc('week', now()) - (? - 1) * interval '1 week',
                date_trunc('week', now()),
                interval '1 week'
            ) AS week
            LEFT JOIN jobs
                ON date_trunc('week', jobs.applied_on) = week
            GROUP BY week ORDER BY week
        `, [WEEKS]);

        const followUps = await db('jobs')
            .select('id', 'title', 'company', 'follow_up_on')
            .where({ status: 'applied' })
            .where('follow_up_on', '<=', db.fn.now())
            .orderBy('follow_up_on') as Stats['follow_ups'];

        const stats: Stats = {
            counts,
            applied: Number(sent.applied),
            answered: Number(sent.answered),
            weeks: weeks.rows,
            follow_ups: followUps
        };
        res.json({ ok: true, stats });
    });

    return router;
}
