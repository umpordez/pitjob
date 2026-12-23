import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import type { Express } from 'express';
import { handleError, makeApp, notFound } from '../shared/http.js';
import type { Mcp } from './server.js';

const logged = (err: Error) => console.error(`[mcp] ${err.message}`);

export function makeMcpHttp(
    mcp: Mcp, health: () => Promise<object>
): Express {
    const app = makeApp({ limit: '16mb', anyLocalPage: true });
    const handle = toNodeHandler(
        createMcpHandler(() => mcp.server(), { onerror: logged })
    );

    app.get('/health', async (_req, res) => {
        res.json({ ok: true, ...await health() });
    });

    app.all('/mcp', (req, res) => handle(req, res, req.body));

    app.use(notFound);
    app.use(handleError('mcp'));
    return app;
}
