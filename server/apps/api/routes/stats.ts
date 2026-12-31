import { Router } from 'express';
import type { Knex } from 'knex';
import { StatsModel } from '#core/models/stats.js';

export function statsRoutes(db: Knex): Router {
    const router = Router();
    const stats = new StatsModel(db);

    router.get('/', async (_req, res) => {
        res.json({ ok: true, stats: await stats.read() });
    });

    return router;
}
