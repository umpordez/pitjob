import { randomUUID } from 'node:crypto';
import type { Express, RequestHandler } from 'express';
import { HttpError } from '../../core/errors.js';
import { handleError, makeApp, notFound } from '../shared/http.js';
import { VERSIONS, type Mcp } from './server.js';

const HERE = ['localhost', '127.0.0.1'];

/**
 * A page of another site, open in the browser of this computer, could
 * post here. The browser says where a request comes from, and only a
 * page of this computer gets in. An AI app is not a page and sends none.
 */
const fromHere: RequestHandler = (req, _res, next) => {
    const origin = req.get('Origin');
    if (origin && !HERE.includes(URL.parse(origin)?.hostname ?? '')) {
        throw new HttpError('forbidden', 403);
    }
    next();
};

/**
 * MCP for the AI apps that connect to an address ("Streamable HTTP"):
 * each message is a POST to /mcp, answered with JSON. Nothing is kept
 * between two of them, so it has no stream to open and no session to
 * end. `health`: who answers on the port, for the site to tell.
 */
export function makeMcpHttp(
    mcp: Mcp, health: () => Promise<object>
): Express {
    // An AI app sends what it was given whole, as the export of SayK.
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
        // The id is only a name for who asks, given on the first
        // message: with it a call can be cancelled by who made it.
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

    // GET would open a stream and DELETE end a session: there is neither.
    app.all('/mcp', (_req, res) => {
        res.set('Allow', 'POST').status(405)
            .json({ ok: false, code: 'invalid', detail: 'Only POST' });
    });

    app.use(notFound);
    app.use(handleError('mcp'));
    return app;
}
