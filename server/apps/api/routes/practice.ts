import { Router } from 'express';
import type { Knex } from 'knex';
import { trainingInput } from '#core/ai/commands/index.js';
import { Work } from '#core/jobs/work.js';

export function practiceRoutes(db: Knex): Router {
    const router = Router();
    const work = new Work(db);

    router.post('/training', async (req, res) => {
        const training = await work.makeTraining(trainingInput.parse(req.body));
        res.json({ ok: true, training });
    });

    router.post('/request', async (req, res) => {
        const text = await work.practiceRequest(
            trainingInput.parse(req.body)
        );
        res.json({ ok: true, text });
    });

    return router;
}
