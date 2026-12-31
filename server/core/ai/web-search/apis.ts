import { z } from 'zod';
import { HttpError } from '../../errors.js';
import { withoutKey } from '../../util.js';
import { request } from '../../web/request.js';

export interface Hit {
    title: string;
    url: string;
    text: string;
    date: string;
}

export type WebSearch = (query: string, signal?: AbortSignal) => Promise<Hit[]>;

const RESULTS = 10;
const TEXT = 400;

async function post(
    name: string, url: string, key: string, body: object, signal?: AbortSignal
): Promise<unknown> {
    const clean = (text: string) => withoutKey(text, key);
    const timeout = AbortSignal.timeout(30_000);
    const { ok, status, body: answer } = await request(url, {
        method: 'POST',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: {
            'Content-Type': 'application/json', Authorization: `Bearer ${key}`
        },
        body: JSON.stringify(body)
    }, { source: name.toLowerCase(), event: 'WebSearchRequest', clean });
    if (!ok) {
        throw new HttpError('aiFailed', 502, `${name}: ${status} `
            + clean(answer.toString()).slice(0, 200));
    }
    return JSON.parse(answer.toString());
}

const text = z.string().nullish().transform(value => value ?? '');

const tavilyResults = z.object({
    results: z.array(z.object({
        title: text, url: z.string(), content: text, published_date: text
    }))
});

export const tavily = (key: string): WebSearch => async (query, signal) => {
    const { results } = tavilyResults.parse(await post(
        'Tavily', 'https://api.tavily.com/search', key, {
            query, max_results: RESULTS, include_published_date: true
        }, signal
    ));
    return results.map(({ title, url, content, published_date }) => ({
        title, url, text: content.slice(0, TEXT), date: published_date
    }));
};

const deepseekResults = z.object({
    results: z.array(z.object({
        title: text, url: z.string(), snippet: text, date: text
    }))
});

const DEEPSEEK_QUERY = 128;

export const deepseekSearch = (key: string): WebSearch =>
    async (query, signal) => {
        const { results } = deepseekResults.parse(await post(
            'DeepSeek search', 'https://api.deepseek.com/v1/tools/search', key,
            { query: query.slice(0, DEEPSEEK_QUERY), count: RESULTS }, signal
        ));
        return results.map(({ title, url, snippet, date }) => ({
            title, url, text: snippet.slice(0, TEXT), date
        }));
    };
