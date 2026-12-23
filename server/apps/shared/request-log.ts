import { stripVTControlCharacters } from 'node:util';
import type { Request, RequestHandler } from 'express';
import { env } from '../../core/env.js';

export type Area = 'api' | 'jobhunter' | 'mcp' | 'tunnel';

const PATH_ONLY: Area[] = ['mcp', 'tunnel'];
const LONGEST = 500;
const PARTS_OF_A_PAGE = [
    'script', 'style', 'image', 'font', 'manifest', 'worker'
];

const pathOf = ({ originalUrl }: Request): string =>
    originalUrl.replace(/\?.*$/s, '');

export function routeOf(area: Area, req: Request): string {
    const url = PATH_ONLY.includes(area) ? pathOf(req) : req.originalUrl;
    const shown = url.replace(/\?$/, '').replace(/[^\x21-\x7e]/g, '?')
        .slice(0, LONGEST);
    return `${req.method} ${shown}`;
}

export function logStep(area: Area, text: string): void {
    const line = stripVTControlCharacters(text).replace(/\s+/g, ' ');
    console.log(`${new Date().toISOString()} [${area}] ${line}`);
}

export function logRequest(
    area: Area, what: string,
    { status, since }: { status: number | undefined; since: number }
): void {
    const line = `${new Date().toISOString()} [${area}] ${what} : `
        + `${status === undefined ? 'closed' : `http=${status}`} `
        + `${Math.round(performance.now() - since)}ms`;
    if (status !== undefined && status >= 500) {
        console.error(line);
    } else if (status !== undefined && status >= 400) {
        console.warn(line);
    } else {
        console.log(line);
    }
}

function isNoise(req: Request): boolean {
    return (req.method === 'GET' && pathOf(req) === '/health')
        || PARTS_OF_A_PAGE.includes(req.get('Sec-Fetch-Dest') ?? '');
}

export function requestLogger(area: Area): RequestHandler {
    return (req, res, next) => {
        const since = performance.now();
        const route = routeOf(area, req);
        const isQuiet = !env.debug && isNoise(req);
        res.once('close', () => {
            const isDone = res.writableFinished;
            if (!isQuiet || !isDone || res.statusCode >= 400) {
                logRequest(area, route, {
                    status: isDone ? res.statusCode : undefined, since
                });
            }
        });
        next();
    };
}
