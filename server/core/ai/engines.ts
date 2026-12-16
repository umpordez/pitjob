import { z } from 'zod';
import { HttpError } from '../errors.js';

export interface Hit {
    title: string;
    url: string;
    text: string;
    /** When it was published, as the engine writes it, or "". */
    date: string;
}

/** Looks one query up on the web. */
export type Engine = (query: string, signal?: AbortSignal) => Promise<Hit[]>;

const RESULTS = 10;
const TEXT = 400;

async function post(
    name: string, url: string, key: string, body: object, signal?: AbortSignal
): Promise<unknown> {
    const timeout = AbortSignal.timeout(30_000);
    const response = await fetch(url, {
        method: 'POST',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: {
            'Content-Type': 'application/json', Authorization: `Bearer ${key}`
        },
        body: JSON.stringify(body)
    });
    if (!response.ok) {
        throw new HttpError('aiFailed', 502, `${name}: ${response.status} `
            + (await response.text()).slice(0, 200));
    }
    return response.json();
}

const text = z.string().nullish().transform(value => value ?? '');

const tavilyResults = z.object({
    results: z.array(z.object({
        title: text, url: z.string(), content: text, published_date: text
    }))
});

/** tavily.com: free up to a monthly limit, made for programs. */
export const tavily = (key: string): Engine => async (query, signal) => {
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

// Their limit for one query.
const DEEPSEEK_QUERY = 128;

/** The search engine of DeepSeek itself, on the same key. */
export const deepseekSearch = (key: string): Engine =>
    async (query, signal) => {
        const { results } = deepseekResults.parse(await post(
            'DeepSeek search', 'https://api.deepseek.com/v1/tools/search', key,
            { query: query.slice(0, DEEPSEEK_QUERY), count: RESULTS }, signal
        ));
        return results.map(({ title, url, snippet, date }) => ({
            title, url, text: snippet.slice(0, TEXT), date
        }));
    };
