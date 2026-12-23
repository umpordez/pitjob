import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import type { Express } from 'express';
import {
    handleError, makeApp, notFound, type Guests
} from '../shared/http.js';
import { FORMS, makeDoor, originsOf, type Share } from './door.js';
import type { Mcp } from './server.js';

const logged = (err: Error) => console.error(`[mcp] ${err.message}`);

const handlerOf = (mcp: Mcp) => toNodeHandler(
    createMcpHandler(() => mcp.server(), { onerror: logged })
);

const guestsOf = (share: Share): Guests => ({
    get host() {
        return URL.parse(share.address)?.hostname ?? '';
    },
    get origins() {
        return originsOf(share);
    },
    forms: FORMS,
    door: makeDoor(share)
});

export function makeMcpHttp(
    mcp: Mcp, health: () => Promise<object>
): Express {
    const app = makeApp('mcp', { limit: '16mb', anyLocalPage: true });
    const handle = handlerOf(mcp);

    app.get('/health', async (_req, res) => {
        res.json({ ok: true, ...await health() });
    });

    app.all('/mcp', (req, res) => handle(req, res, req.body));

    app.use(notFound);
    app.use(handleError('mcp'));
    return app;
}

export function makeShareHttp(
    { reads, all }: { reads: Mcp; all: Mcp }, share: Share
): Express {
    const app = makeApp('tunnel', {
        limit: '16mb', guests: guestsOf(share)
    });
    const handleReads = handlerOf(reads);
    const handleAll = handlerOf(all);

    app.all('/mcp', (req, res) => {
        const handle = res.locals.write === true ? handleAll : handleReads;
        return handle(req, res, req.body);
    });

    app.use(notFound);
    app.use(handleError('tunnel'));
    return app;
}
