import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import type { Jobhunter } from '../../../core/jobhunter.js';
import { HuntModel } from '../../../core/models/hunts.js';

const params = z.object({ id: z.uuid() });

const huntInput = z.object({
    sources: z.boolean().default(true),
    web: z.boolean().default(false),
    score: z.boolean().default(true)
});

/**
 * Mounted on /api/hunts. To start and to stop one it asks the jobhunter;
 * how it goes is in the database, with the jobhunter there or not.
 */
export function huntRoutes(db: Knex, jobhunter: Jobhunter): Router {
    const router = Router();
    const hunts = new HuntModel(db);

    router.get('/', async (_req, res) => {
        const [rows, health] = await Promise.all([
            hunts.list(20), jobhunter.health()
        ]);
        res.json({
            ok: true, rows, running: !!health?.running, up: !!health
        });
    });

    router.post('/', async (req, res) => {
        const hunt = await jobhunter.start(huntInput.parse(req.body));
        res.status(201).json({ ok: true, hunt });
    });

    router.get('/:id', async (req, res) => {
        const { id } = params.parse(req.params);
        res.json({ ok: true, hunt: await hunts.get(id) });
    });

    router.post('/:id/stop', async (req, res) => {
        const { id } = params.parse(req.params);
        await jobhunter.stop(id);
        res.json({ ok: true, hunt: await hunts.get(id) });
    });

    return router;
}
