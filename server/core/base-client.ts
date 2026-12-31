import { z } from 'zod';
import { ERROR_CODES, type ErrorCode } from '#shared/errors.js';
import { HttpError } from './errors.js';

const failure = z.object({
    code: z.enum(ERROR_CODES).catch('internal'),
    detail: z.string().default('')
}).catch({ code: 'internal', detail: '' });

export abstract class BaseClient<Health extends { database: string }> {
    protected abstract readonly name: string;
    protected abstract readonly healthShape: z.ZodType<Health>;
    protected abstract readonly downCode: ErrorCode;
    protected readonly timeout: number = 10_000;

    constructor(
        readonly port: number,
        private readonly database: string
    ) {}

    protected get(path: string): Promise<unknown> {
        return this.call('GET', path);
    }

    protected post(path: string, body: object = {}): Promise<unknown> {
        return this.call('POST', path, body);
    }

    protected down(why: string): HttpError {
        return new HttpError(this.downCode, 503, why);
    }

    async readHealth(): Promise<Health | null> {
        const answer = await this.get('/health').catch(err => {
            if (err instanceof HttpError && err.code === this.downCode) {
                return null;
            }
            throw err;
        });
        if (answer === null) {
            return null;
        }
        const { success, data } = this.healthShape.safeParse(answer);
        if (!success) {
            throw this.portTaken('another program');
        }
        if (data.database !== this.database) {
            throw this.portTaken(`the ${this.name} of another database`);
        }
        return data;
    }

    async healthIfUp(): Promise<Health | null> {
        return this.readHealth().catch(() => null);
    }

    async isUp(): Promise<boolean> {
        return !!await this.healthIfUp();
    }

    private async call(
        method: 'GET' | 'POST', path: string, body?: object
    ): Promise<unknown> {
        const url = `http://127.0.0.1:${this.port}${path}`;
        let response: Response;
        let data: unknown;
        try {
            response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: body && JSON.stringify(body),
                signal: AbortSignal.timeout(this.timeout)
            });
            data = await response.json();
        } catch (err) {
            throw this.down(`${method} ${url}: ${(err as Error).message}`);
        }
        if (!response.ok) {
            const { code, detail } = failure.parse(data);
            throw new HttpError(code, response.status, detail
                || `The ${this.name} answered ${response.status} to `
                + `${method} ${path}`);
        }
        return data;
    }

    private portTaken(by: string): HttpError {
        const variable = `${this.name.toUpperCase()}_HTTP_PORT`;
        return this.down(`Port ${this.port} is taken by ${by}. Two databases `
            + `at once need a ${variable} each; for the same one, give this `
            + 'the same --db.');
    }
}
