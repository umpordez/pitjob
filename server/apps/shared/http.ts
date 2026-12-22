import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express, {
    type ErrorRequestHandler, type Express, type RequestHandler
} from 'express';
import { prettifyError, ZodError } from 'zod';
import { HttpError } from '../../core/errors.js';

// What the apps have in common: who gets in, how an error is answered,
// where they listen.

/**
 * There is no login, so only this computer gets in: the apps listen on
 * 127.0.0.1, and a website that points its own domain here (DNS
 * rebinding) stops at this check.
 */
const onlyHere: RequestHandler = (req, _res, next) => {
    if (!['localhost', '127.0.0.1'].includes(req.hostname)) {
        throw new HttpError('forbidden', 403);
    }
    next();
};

/** `limit`: of a body. A resume or a posting is long. */
export function makeApp(limit = '2mb'): Express {
    const app = express();
    app.use(onlyHere);
    app.use(express.json({ limit }));
    return app;
}

export const notFound: RequestHandler = () => {
    throw new HttpError('notFound', 404);
};

function toHttpError(err: unknown): HttpError {
    if (err instanceof HttpError) {
        return err;
    }
    // The others are express.json(), on a malformed body or one too long.
    const invalid = err instanceof ZodError
        || [400, 413].includes((err as { status?: number }).status ?? 0);
    return invalid
        ? new HttpError('invalid', 400)
        : new HttpError('internal', 500);
}

/** `app`: its name in the log. */
export function handleError(app: string): ErrorRequestHandler {
    return (err, req, res, _next) => {
        const { code, status, detail } = toHttpError(err);
        const route = `[${app}] ${req.method} ${req.originalUrl}`;
        if (status === 500) {
            console.error(route, err);
        } else {
            const reason = err instanceof ZodError
                ? prettifyError(err)
                : (err as Error).message;
            console.warn(`${route}: ${reason}`);
        }
        res.status(status).json({ ok: false, code, detail });
    };
}

/** Says the port it got: 0 asks for any that is free. */
export async function listen(
    server: http.Server, port: number
): Promise<number> {
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', resolve);
    });
    return (server.address() as AddressInfo).port;
}
