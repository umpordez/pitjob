import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { CLICKS, HISTORY_GROUP_NAMES } from '#shared/history.js';
import { HistoryModel } from '#core/models/history.js';
import { JobModel } from '#core/models/jobs.js';
import { Work } from '#core/jobs/work.js';

const filters = z.object({
    group: z.enum(HISTORY_GROUP_NAMES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(500).default(50)
});

const click = z.object({
    job_id: z.uuid(),
    kind: z.enum(CLICKS),
    url: z.url({ protocol: /^https?$/ }).max(2000)
});

export function historyRoutes(db: Knex): Router {
    const router = Router();
    const history = new HistoryModel(db);
    const jobs = new JobModel(db);
    const work = new Work(db);

    router.get('/', async (req, res) => {
        const page = await history.list(filters.parse(req.query));
        res.json({ ok: true, ...page });
    });

    router.post('/', async (req, res) => {
        const { job_id, kind, url } = click.parse(req.body);
        const job = await jobs.get(job_id);
        await history.add(job_id, kind, { url });
        if (kind === 'opened' && !job.utc_closed_on) {
            work.checkLinks([job]).catch(err => {
                console.error('[history] link check failed', err);
            });
        }
        res.status(201).json({ ok: true });
    });

    return router;
}
