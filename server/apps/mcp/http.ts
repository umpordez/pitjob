import { randomUUID } from 'node:crypto';
import type { Express, RequestHandler } from 'express';
import { HttpError } from '../../core/errors.js';
import { handleError, makeApp, notFound } from '../shared/http.js';
import { VERSIONS, type Mcp } from './server.js';

const HERE = ['localhost', '127.0.0.1'];

const fromHere: RequestHandler = (req, _res, next) => {
    const origin = req.get('Origin');
    if (origin && !HERE.includes(URL.parse(origin)?.hostname ?? '')) {
        throw new HttpError('forbidden', 403);
    }
    next();
};

export function makeMcpHttp(
    mcp: Mcp, health: () => Promise<object>
): Express {
    const app = makeApp('16mb');
    app.use(fromHere);

    app.get('/health', async (_req, res) => {
        res.json({ ok: true, ...await health() });
    });

    app.post('/mcp', async (req, res) => {
        const version = req.get('MCP-Protocol-Version');
        if (version && !VERSIONS.includes(version)) {
            throw new HttpError('invalid', 400, `MCP ${version} is unknown`);
        }
        const isFirst = req.body?.method === 'initialize';
        const client = isFirst
            ? randomUUID()
            : req.get('Mcp-Session-Id') ?? '';
        const reply = await mcp.receive(req.body, client);
        if (!reply) {
            res.status(202).end();
            return;
        }
        if (isFirst) {
            res.set('Mcp-Session-Id', client);
        }
        res.json(reply);
    });

    app.all('/mcp', (_req, res) => {
        res.set('Allow', 'POST').status(405)
            .json({ ok: false, code: 'invalid', detail: 'Only POST' });
    });

    app.use(notFound);
    app.use(handleError('mcp'));
    return app;
}
