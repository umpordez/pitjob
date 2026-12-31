import http from 'node:http';
import path from 'node:path';
import express, { type Express } from 'express';
import type { Knex } from 'knex';
import { type Jobhunter } from '#core/system/jobhunter.js';
import { ROOT } from '#core/system/root.js';
import { handleError, listen, makeApp, notFound } from '../shared/http.js';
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

export function makeApi(
    db: Knex, jobhunter: Jobhunter, url?: string
): Express {
    const app = makeApp('api');

    app.use('/api/jobs', jobRoutes(db));
    app.use('/api/profile', profileRoutes(db));
    app.use('/api/settings', settingsRoutes(db));
    app.use('/api/hunts', huntRoutes(db, jobhunter));
    app.use('/api/setup', setupRoutes(db));
    app.use('/api/answers', answerRoutes(db));
    app.use('/api/replies', replyRoutes(db));
    app.use('/api/practice', practiceRoutes(db));
    app.use('/api/stats', statsRoutes(db));
    app.use('/api/history', historyRoutes(db));
    app.use('/api/audit', auditRoutes(db));
    app.use('/api/chats', chatRoutes(db, jobhunter));
    app.use('/api/mcp', mcpRoutes(db, jobhunter, url));

    app.use('/api', notFound);
    app.use('/api', handleError('api'));
    return app;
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
    const app = makeApi(db, jobhunter, url);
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
