import { Router } from 'express';
import type { Knex } from 'knex';
import { JobModel } from '../../../core/models/jobs.js';

/** Mounted on /api/stats: how the search is going, in a few numbers. */
export function statsRoutes(db: Knex): Router {
    const router = Router();
    const jobs = new JobModel(db);

    router.get('/', async (_req, res) => {
        res.json({ ok: true, stats: await jobs.stats() });
    });

    return router;
}
