import http from 'node:http';
import path from 'node:path';
import express, { type Express } from 'express';
import type { Knex } from 'knex';
import type { Jobhunter } from '#core/apps/jobhunter.js';
import { ROOT } from '#core/system/root.js';
import { HttpApp, listen } from '../shared/http-app.js';
import { answerRoutes } from './routes/answers.js';
import { auditRoutes } from './routes/audit.js';
import { chatRoutes } from './routes/chats.js';
import { historyRoutes } from './routes/history.js';
import { huntRoutes } from './routes/hunts.js';
import { jobRoutes } from './routes/jobs.js';
import { mcpRoutes } from './routes/mcp.js';
import { practiceRoutes } from './routes/practice.js';
import { profileRoutes } from './routes/profile.js';
import { replyRoutes } from './routes/replies.js';
import { settingsRoutes } from './routes/settings.js';
import { setupRoutes } from './routes/setup.js';
import { statsRoutes } from './routes/stats.js';

export class ApiApp extends HttpApp {
    protected readonly name = 'api';
    protected readonly about = 'What the pages of pitjob ask.';
    protected override readonly root = '/api';

    constructor(
        private readonly db: Knex,
        private readonly jobhunter: Jobhunter,
        private readonly url?: string
    ) {
        super();
    }

    protected addRoutes(app: Express): void {
        app.use('/api/jobs', jobRoutes(this.db));
        app.use('/api/profile', profileRoutes(this.db));
        app.use('/api/settings', settingsRoutes(this.db));
        app.use('/api/hunts', huntRoutes(this.db, this.jobhunter));
        app.use('/api/setup', setupRoutes(this.db));
        app.use('/api/answers', answerRoutes(this.db));
        app.use('/api/replies', replyRoutes(this.db));
        app.use('/api/practice', practiceRoutes(this.db));
        app.use('/api/stats', statsRoutes(this.db));
        app.use('/api/history', historyRoutes(this.db));
        app.use('/api/audit', auditRoutes(this.db));
        app.use('/api/chats', chatRoutes(this.db, this.jobhunter));
        app.use('/api/mcp', mcpRoutes(this.db, this.jobhunter, this.url));
    }
}

const PAGE_POLICY = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'"
].join('; ');

export function servePages(app: Express, root: string): void {
    app.use((_req, res, next) => {
        res.set('Content-Security-Policy', PAGE_POLICY);
        next();
    });
    app.use(express.static(root));
    app.get('/{*path}', (_req, res) => {
        res.sendFile('index.html', { root });
    });
}

export async function startApi({ db, url, port, jobhunter, dev = false }: {
    db: Knex;
    url?: string;
    port: number;
    jobhunter: Jobhunter;
    dev?: boolean;
}): Promise<{ port: number }> {
    const app = new ApiApp(db, jobhunter, url).toExpress();
    const server = http.createServer(app);

    if (dev) {
        const { createServer } = await import('vite');
        const vite = await createServer({
            configFile: path.join(ROOT, '../ui/web/vite.config.ts'),
            server: { middlewareMode: true, ws: { server } }
        });
        app.use(vite.middlewares);
    } else {
        servePages(app, path.join(ROOT, 'dist/web'));
    }
    return { port: await listen(server, port) };
}
