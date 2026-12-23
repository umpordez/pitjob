import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { REPLY_KINDS } from '../../../../shared/replies.js';
import { Work } from '../../../core/work.js';

const day = z.iso.date().nullable().default(null);

const readInput = z.object({ text: z.string().trim().min(10).max(30_000) });

const replyInput = z.object({
    job_id: z.uuid().nullable().default(null),
    company: z.string().trim().max(200).default(''),
    title: z.string().trim().max(300).default(''),
    kind: z.enum(REPLY_KINDS),
    summary: z.string().trim().max(1000).default(''),
    message: z.string().trim().max(30_000).default(''),
    received_on: day,
    applied_on: day,
    follow_up_on: day
}).refine(input => input.job_id || input.title, {
    path: ['title'], message: 'A job that is not here needs a title'
});

export function replyRoutes(db: Knex): Router {
    const router = Router();
    const work = new Work(db);

    router.post('/read', async (req, res) => {
        const { text } = readInput.parse(req.body);
        res.json({ ok: true, ...await work.readReply(text) });
    });

    router.post('/', async (req, res) => {
        const saved = await work.saveReply(replyInput.parse(req.body));
        res.status(201).json({ ok: true, ...saved });
    });

    return router;
}
