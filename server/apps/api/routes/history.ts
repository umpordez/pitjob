import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { CLICKS, HISTORY_GROUP_NAMES } from '../../../../shared/history.js';
import { HistoryModel } from '../../../core/models/history.js';
import { JobModel } from '../../../core/models/jobs.js';
import { Work } from '../../../core/work.js';

const filters = z.object({
    group: z.enum(HISTORY_GROUP_NAMES).optional(),
    limit: z.coerce.number().int().min(1).max(500).default(50)
});

const click = z.object({
    job_id: z.uuid(),
    kind: z.enum(CLICKS),
    url: z.url({ protocol: /^https?$/ }).max(2000)
});

/** Mounted on /api/history. */
export function historyRoutes(db: Knex): Router {
    const router = Router();
    const history = new HistoryModel(db);
    const jobs = new JobModel(db);
    const work = new Work(db);

    router.get('/', async (req, res) => {
        const page = await history.list(filters.parse(req.query));
        res.json({ ok: true, ...page });
    });

    // A link that leads out of the app. The page opens it itself: this
    // only keeps that it did.
    router.post('/', async (req, res) => {
        const { job_id, kind, url } = click.parse(req.body);
        const job = await jobs.get(job_id);
        await history.add(job_id, kind, { url });
        // Whoever opens a posting is the first to find it gone: the app
        // looks too, and the job says so when they come back.
        if (kind === 'opened' && !job.utc_closed_on) {
            work.checkLinks([job]).catch(err => {
                console.error('[history] link check failed', err);
            });
        }
        res.status(201).json({ ok: true });
    });

    return router;
}
