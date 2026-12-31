import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import express, {
    type ErrorRequestHandler, type Express, type RequestHandler
} from 'express';
import { prettifyError, ZodError } from 'zod';
import { HttpError } from '#core/errors.js';
import { requestLogger, routeOf, type Area } from './request-log.js';

const LOCAL_HOSTS = ['localhost', '127.0.0.1'];
const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

export interface Guests {
    host: string;
    origins: string[];
    forms: string[];
    door: RequestHandler;
}

function onlyHere(anyLocalPage: boolean, guests?: Guests): RequestHandler {
    return (req, res, next) => {
        res.set({
            'X-Content-Type-Options': 'nosniff',
            'X-Frame-Options': 'DENY',
            'Referrer-Policy': 'no-referrer',
            'Cross-Origin-Resource-Policy': 'same-origin'
        });
        const isOutside = !!req.hostname && req.hostname === guests?.host;
        if (!LOCAL_HOSTS.includes(req.hostname) && !isOutside) {
            throw new HttpError('forbidden', 403);
        }
        const origin = req.get('Origin');
        const page = origin === undefined ? undefined : URL.parse(origin);
        const isOurs = anyLocalPage
            ? LOCAL_HOSTS.includes(page?.hostname ?? '')
            : page?.host === req.get('Host');
        const isGuest = guests?.origins.includes(origin ?? '');
        if (origin !== undefined && !isOurs && !isGuest) {
            throw new HttpError('forbidden', 403, 'Another site asked');
        }
        const hasBody = req.get('Transfer-Encoding') !== undefined
            || Number(req.get('Content-Length') ?? 0) > 0;
        const type = guests?.forms.includes(req.path) ? 'urlencoded' : 'json';
        if (!READ_METHODS.includes(req.method) && hasBody && !req.is(type)) {
            throw new HttpError('invalid', 415, `The body must be ${type}`);
        }
        next();
    };
}

export function makeApp(
    area: Area, { limit = '2mb', anyLocalPage = false, guests }: {
        limit?: string;
        anyLocalPage?: boolean;
        guests?: Guests;
    } = {}
): Express {
    const app = express();
    app.disable('x-powered-by');
    app.use(requestLogger(area));
    app.use(onlyHere(anyLocalPage, guests));
    if (guests) {
        app.use(guests.door);
    }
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
    const invalid = err instanceof ZodError
        || [400, 413].includes((err as { status?: number }).status ?? 0);
    return invalid
        ? new HttpError('invalid', 400)
        : new HttpError('internal', 500);
}

export function handleError(area: Area): ErrorRequestHandler {
    return (err, req, res, _next) => {
        const { code, status, detail } = toHttpError(err);
        const route = `[${area}] ${routeOf(area, req)}`;
        if (status === 500) {
            console.error(route, err);
        } else {
            const reason = err instanceof ZodError
                ? prettifyError(err)
                : err instanceof SyntaxError
                    ? 'the body is not JSON'
                    : (err as Error).message;
            console.warn(`${route}: ${reason}`);
        }
        res.status(status).json({ ok: false, code, detail });
    };
}

export async function listen(
    server: http.Server, port: number
): Promise<number> {
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', resolve);
    });
    return (server.address() as AddressInfo).port;
}
