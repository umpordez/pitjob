import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import type { Express } from 'express';
import { HttpApp, type Guests } from '../shared/http-app.js';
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

const BODY_LIMIT = '16mb';

export class McpHttpApp extends HttpApp {
    protected readonly name = 'mcp';
    protected readonly about = 'The tools of pitjob for an AI app of this '
        + 'computer, over MCP, at /mcp.';
    protected override readonly bodyLimit = BODY_LIMIT;
    protected override readonly anyLocalPage = true;

    constructor(
        private readonly mcp: Mcp,
        private readonly health: () => Promise<{ database: string }>
    ) {
        super();
    }

    protected addRoutes(app: Express): void {
        const handle = handlerOf(this.mcp);

        app.get('/health', async (_req, res) => {
            res.json({ ok: true, ...await this.health() });
        });

        app.all('/mcp', (req, res) => handle(req, res, req.body));
    }
}

export class ShareHttpApp extends HttpApp {
    protected readonly name = 'tunnel';
    protected readonly about = 'The same tools, from outside, with a token.';
    protected override readonly bodyLimit = BODY_LIMIT;
    protected override readonly guests: Guests;

    constructor(
        private readonly tools: { reads: Mcp; all: Mcp }, share: Share
    ) {
        super();
        this.guests = guestsOf(share);
    }

    protected override introduce(): void {}

    protected addRoutes(app: Express): void {
        const handleReads = handlerOf(this.tools.reads);
        const handleAll = handlerOf(this.tools.all);

        app.all('/mcp', (req, res) => {
            const handle = res.locals.write === true ? handleAll : handleReads;
            return handle(req, res, req.body);
        });
    }
}
