import { Router } from 'express';
import type { Knex } from 'knex';
import { practiceSetInput } from '../../../core/tools.js';
import { Work } from '../../../core/work.js';

export function practiceRoutes(db: Knex): Router {
    const router = Router();
    const work = new Work(db);

    router.post('/set', async (req, res) => {
        const set = await work.practiceSet(practiceSetInput.parse(req.body));
        res.json({ ok: true, set });
    });

    router.post('/request', async (req, res) => {
        const text = await work.practiceRequest(
            practiceSetInput.parse(req.body)
        );
        res.json({ ok: true, text });
    });

    return router;
}
