import { z } from 'zod';
import { ERROR_CODES } from '#shared/errors.js';
import type { Hunt, HuntInput } from '#shared/hunts.js';
import { HttpError } from '../errors.js';

const health = z.object({
    build: z.string(),
    database: z.string(),
    running: z.boolean(),
    attached: z.boolean()
});

export type Health = z.infer<typeof health>;

const failure = z.object({
    code: z.enum(ERROR_CODES).catch('internal'),
    detail: z.string().default('')
}).catch({ code: 'internal', detail: '' });

const TIMEOUT = 10_000;

export class Jobhunter {
    private readonly url: string;

    constructor(
        readonly port: number,
        private readonly database: string
    ) {
        this.url = `http://127.0.0.1:${port}`;
    }

    private async callJobhunter<T>(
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

    async readHealth(): Promise<Health | null> {
        let answer: unknown;
        try {
            answer = await this.callJobhunter('GET', '/health');
        } catch (err) {
            if (err instanceof HttpError && err.code === 'hunterDown') {
                return null;
            }
            throw err;
        }
        const { success, data } = health.safeParse(answer);
        if (!success) {
            throw this.portTaken('another program');
        }
        if (data.database !== this.database) {
            throw this.portTaken('the jobhunter of another database');
        }
        return data;
    }

    private portTaken(by: string): HttpError {
        return new HttpError('hunterDown', 503, `Port ${this.port} is taken `
            + `by ${by}. Two databases at once need a JOBHUNTER_HTTP_PORT `
            + 'each; for the same one, give this the same --db.');
    }

    async health(): Promise<Health | null> {
        return this.readHealth().catch(() => null);
    }

    async start(input: HuntInput): Promise<Hunt> {
        if (!await this.readHealth()) {
            throw new HttpError('hunterDown', 503, 'It is not running');
        }
        const { hunt } = await this.callJobhunter<{ hunt: Hunt }>(
            'POST', '/hunts', input
        );
        return hunt;
    }

    async stop(id: string): Promise<void> {
        await this.callJobhunter('POST', `/hunts/${id}/stop`, {});
    }

    async quit(): Promise<void> {
        await this.callJobhunter('POST', '/quit', {});
    }
}
