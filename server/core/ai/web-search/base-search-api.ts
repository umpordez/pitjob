import { HttpError } from '#core/errors.js';
import { withoutKey } from '#core/util.js';
import { request } from '#core/web/request.js';

export interface Hit {
    title: string;
    url: string;
    text: string;
    date: string;
}

export interface WebSearch {
    search(query: string, signal?: AbortSignal): Promise<Hit[]>;
}

const TIMEOUT = 30_000;

export abstract class SearchApi implements WebSearch {
    protected abstract readonly name: string;
    protected abstract readonly url: string;

    protected readonly maxResults = 10;
    protected readonly maxTextLength = 400;

    constructor(private readonly key: string) {}

    protected abstract bodyFor(query: string): object;
    protected abstract parse(data: unknown): Hit[];

    async search(query: string, signal?: AbortSignal): Promise<Hit[]> {
        const timeout = AbortSignal.timeout(TIMEOUT);
        const { ok, status, body } = await request(this.url, {
            method: 'POST',
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${this.key}`
            },
            body: JSON.stringify(this.bodyFor(query))
        }, {
            source: this.name.toLowerCase(),
            event: 'WebSearchRequest',
            clean: text => this.clean(text)
        });
        if (!ok) {
            const why = this.clean(body.toString()).slice(0, 200);
            throw new HttpError(
                'aiFailed', 502, `${this.name}: ${status} ${why}`
            );
        }
        return this.parse(JSON.parse(body.toString()));
    }

    private clean(text: string): string {
        return withoutKey(text, this.key);
    }
}
