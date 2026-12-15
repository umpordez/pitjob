import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import express, {
    type Express,
    type NextFunction,
    type Request,
    type Response
} from 'express';
import type { Knex } from 'knex';
import { prettifyError, ZodError } from 'zod';
import { HttpError } from './errors.js';
import { ROOT } from './root.js';
import { Hunter } from './hunt.js';
import { JobModel } from './models/jobs.js';
import { ProfileModel } from './models/profile.js';
import { answerRoutes } from './routes/answers.js';
import { chatRoutes } from './routes/chats.js';
import { huntRoutes } from './routes/hunts.js';
import { jobRoutes } from './routes/jobs.js';
import { profileRoutes } from './routes/profile.js';
import { settingsRoutes } from './routes/settings.js';
import { setupRoutes } from './routes/setup.js';
import { statsRoutes } from './routes/stats.js';

/** The API, without the web app. */
export function makeApi(db: Knex, hunter = new Hunter(db)): Express {
    const app = express();

    // There is no login, so only this computer gets in: the server
    // listens on 127.0.0.1, and a website that points its own domain
    // here (DNS rebinding) stops at this check.
    app.use((req, _res, next) => {
        if (!['localhost', '127.0.0.1'].includes(req.hostname)) {
            throw new HttpError('forbidden', 403);
        }
        next();
    });
    // A resume or a posting is long.
    app.use(express.json({ limit: '2mb' }));

    app.use('/api/jobs', jobRoutes(db));
    app.use('/api/profile', profileRoutes(db));
    app.use('/api/settings', settingsRoutes(db));
    app.use('/api/hunts', huntRoutes(db, hunter));
    app.use('/api/setup', setupRoutes(db));
    app.use('/api/answers', answerRoutes(db));
    app.use('/api/stats', statsRoutes(db));
    app.use('/api/chats', chatRoutes(db, hunter));

    app.use('/api', () => {
        throw new HttpError('notFound', 404);
    });
    app.use('/api', handleError);
    return app;
}

function toHttpError(err: unknown): HttpError {
    if (err instanceof HttpError) {
        return err;
    }
    // The second is express.json() on a malformed body.
    const invalid = err instanceof ZodError
        || (err as { status?: number }).status === 400;
    return invalid
        ? new HttpError('invalid', 400)
        : new HttpError('internal', 500);
}

function handleError(
    err: unknown, req: Request, res: Response, _next: NextFunction
): void {
    const { code, status, detail } = toHttpError(err);
    const route = `[api] ${req.method} ${req.originalUrl}`;
    if (status === 500) {
        console.error(route, err);
    } else {
        const reason = err instanceof ZodError
            ? prettifyError(err)
            : (err as Error).message;
        console.warn(`${route}: ${reason}`);
    }
    res.status(status).json({ ok: false, code, detail });
}

export async function startServer({ db, port, dev = false }: {
    db: Knex;
    port: number;
    dev?: boolean;
}): Promise<{ port: number; server: http.Server; hunter: Hunter }> {
    const hunter = new Hunter(db);
    const app = makeApi(db, hunter);
    await new JobModel(db).fillFacts(
        (await new ProfileModel(db).get()).known
    );
    const server = http.createServer(app);

    if (dev) {
        const { createServer } = await import('vite');
        const vite = await createServer({
            configFile: path.join(ROOT, 'web/vite.config.ts'),
            server: { middlewareMode: true, ws: { server } }
        });
        app.use(vite.middlewares);
    } else {
        const root = path.join(ROOT, 'dist/web');
        app.use(express.static(root));
        app.get('/{*path}', (_req, res) => {
            res.sendFile('index.html', { root });
        });
    }

    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', resolve);
    });
    const { port: listening } = server.address() as AddressInfo;
    return { server, hunter, port: listening };
}
