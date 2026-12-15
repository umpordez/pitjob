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
import { itemRoutes } from './routes/items.js';

/** The API, without the web app. */
export function makeApi(db: Knex): Express {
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
    app.use(express.json());

    app.use('/api/items', itemRoutes(db));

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
    const { code, status } = toHttpError(err);
    const route = `[api] ${req.method} ${req.originalUrl}`;
    if (status === 500) {
        console.error(route, err);
    } else {
        const reason = err instanceof ZodError
            ? prettifyError(err)
            : (err as Error).message;
        console.warn(`${route}: ${reason}`);
    }
    res.status(status).json({ ok: false, code });
}

export async function startServer({ db, port, dev = false }: {
    db: Knex;
    port: number;
    dev?: boolean;
}): Promise<{ port: number; server: http.Server }> {
    const app = makeApi(db);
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
    return { server, port: (server.address() as AddressInfo).port };
}
