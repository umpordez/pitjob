import { z } from 'zod';
import { ERROR_CODES } from '../../shared/errors.js';
import type { Hunt, HuntInput } from '../../shared/hunts.js';
import { HttpError } from './errors.js';

const health = z.object({
    build: z.string(),
    /** The id of the one row of `settings`: each database has its own. */
    database: z.string(),
    running: z.boolean(),
    /** Started by the site, which can also replace it. */
    attached: z.boolean()
});

/** Who answers on the port, and what it is doing. */
export type Health = z.infer<typeof health>;

const failure = z.object({
    code: z.enum(ERROR_CODES).catch('internal'),
    detail: z.string().default('')
}).catch({ code: 'internal', detail: '' });

const TIMEOUT = 10_000;

/** How the other apps talk to the one that searches. */
export class Jobhunter {
    private readonly url: string;

    constructor(
        readonly port: number,
        /** The id of `settings`: a search has to go to the same data. */
        private readonly database: string
    ) {
        this.url = `http://127.0.0.1:${port}`;
    }

    private async call<T>(
        method: 'GET' | 'POST', path: string, body?: object
    ): Promise<T> {
        let response: Response;
        let data: unknown;
        try {
            response = await fetch(this.url + path, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: body && JSON.stringify(body),
                signal: AbortSignal.timeout(TIMEOUT)
            });
            data = await response.json();
        } catch (err) {
            throw new HttpError(
                'hunterDown', 503, `${this.url}: ${(err as Error).message}`
            );
        }
        if (!response.ok) {
            const { code, detail } = failure.parse(data);
            throw new HttpError(code, response.status, detail);
        }
        return data as T;
    }

    /** null when nobody answers. Throws when it is not our jobhunter. */
    async look(): Promise<Health | null> {
        let answer: unknown;
        try {
            answer = await this.call('GET', '/health');
        } catch (err) {
            if (err instanceof HttpError && err.code === 'hunterDown') {
                return null;
            }
            throw err;
        }
        const { success, data } = health.safeParse(answer);
        if (!success) {
            throw this.taken('another program');
        }
        if (data.database !== this.database) {
            throw this.taken('the jobhunter of another database');
        }
        return data;
    }

    private taken(by: string): HttpError {
        return new HttpError('hunterDown', 503, `Port ${this.port} is taken `
            + `by ${by}. Set JOBHUNTER_HTTP_PORT to a free one.`);
    }

    /** The same for a page to show: whatever is wrong, it is off. */
    async health(): Promise<Health | null> {
        return this.look().catch(() => null);
    }

    /** Starts in the background: the search is followed in `hunts`. */
    async start(input: HuntInput): Promise<Hunt> {
        if (!await this.look()) {
            throw new HttpError('hunterDown', 503, 'It is not running');
        }
        const { hunt } = await this.call<{ hunt: Hunt }>(
            'POST', '/hunts', input
        );
        return hunt;
    }

    async stop(id: string): Promise<void> {
        await this.call('POST', `/hunts/${id}/stop`, {});
    }

    /** Only one that the site started, and only between searches. */
    async quit(): Promise<void> {
        await this.call('POST', '/quit', {});
    }
}
