import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { AnswerModel } from '#core/models/answers.js';
import { idOf } from '#apps/shared/http-app.js';

const answerInput = z.object({
    question: z.string().trim().min(1).max(1000),
    answer: z.string().trim().min(1).max(10_000)
});

export function answerRoutes(db: Knex): Router {
    const router = Router();
    const answers = new AnswerModel(db);

    router.get('/', async (_req, res) => {
        res.json({ ok: true, rows: await answers.list() });
    });

    router.post('/', async (req, res) => {
        const answer = await answers.create(answerInput.parse(req.body));
        res.status(201).json({ ok: true, answer });
    });

    router.patch('/:id', async (req, res) => {
        const id = idOf(req);
        const changes = answerInput.partial().parse(req.body);
        res.json({ ok: true, answer: await answers.update(id, changes) });
    });

    router.delete('/:id', async (req, res) => {
        await answers.remove(idOf(req));
        res.json({ ok: true });
    });

    return router;
}
