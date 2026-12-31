import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { AUDIT_KINDS } from '#shared/audit.js';
import { HttpError } from '#core/errors.js';
import { AuditModel } from '#core/models/audit.js';

const params = z.object({ id: z.uuid() });

const filters = z.object({
    kind: z.enum(AUDIT_KINDS).optional(),
    search: z.string().trim().max(300).default(''),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(2000).default(100)
});

export function auditRoutes(db: Knex): Router {
    const router = Router();
    const audit = new AuditModel(db);

    router.use(async (_req, _res, next) => {
        if (!await audit.isOn()) {
            throw new HttpError('forbidden', 403, 'Dev mode is off');
        }
        next();
    });

    router.get('/', async (req, res) => {
        const page = await audit.list(filters.parse(req.query));
        res.json({ ok: true, ...page });
    });

    router.get('/:id', async (req, res) => {
        const entry = await audit.get(params.parse(req.params).id);
        res.json({ ok: true, entry });
    });

    router.delete('/', async (_req, res) => {
        await audit.clear();
        res.json({ ok: true });
    });

    return router;
}
