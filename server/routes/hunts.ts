import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import type { Hunter } from '../hunt.js';
import { HuntModel } from '../models/hunts.js';

const params = z.object({ id: z.uuid() });

const huntInput = z.object({
    sources: z.boolean().default(true),
    web: z.boolean().default(false),
    score: z.boolean().default(true)
});

/** Mounted on /api/hunts. */
export function huntRoutes(db: Knex, hunter: Hunter): Router {
    const router = Router();
    const hunts = new HuntModel(db);

    router.get('/', async (_req, res) => {
        res.json({
            ok: true, rows: await hunts.list(20), running: hunter.running
        });
    });

    router.post('/', async (req, res) => {
        const { hunt } = await hunter.start(huntInput.parse(req.body));
        res.status(201).json({ ok: true, hunt });
    });

    router.get('/:id', async (req, res) => {
        const { id } = params.parse(req.params);
        res.json({ ok: true, hunt: await hunts.get(id) });
    });

    router.post('/:id/stop', async (req, res) => {
        const { id } = params.parse(req.params);
        hunter.stop(id);
        res.json({ ok: true, hunt: await hunts.get(id) });
    });

    return router;
}
