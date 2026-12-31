import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import type { JobhunterClient } from '#core/jobhunter-client.js';
import { HuntModel } from '#core/models/hunts.js';
import { idOf } from '#apps/shared/http-app.js';

const huntInput = z.object({
    sources: z.boolean().default(true),
    web: z.boolean().default(false),
    score: z.boolean().default(true)
});

export function huntRoutes(db: Knex, jobhunter: JobhunterClient): Router {
    const router = Router();
    const hunts = new HuntModel(db);

    router.get('/', async (_req, res) => {
        const [rows, health] = await Promise.all([
            hunts.list(20), jobhunter.healthIfUp()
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
        const id = idOf(req);
        res.json({ ok: true, hunt: await hunts.get(id) });
    });

    router.post('/:id/stop', async (req, res) => {
        const id = idOf(req);
        await jobhunter.stop(id);
        res.json({ ok: true, hunt: await hunts.get(id) });
    });

    return router;
}
