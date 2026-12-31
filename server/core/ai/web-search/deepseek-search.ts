import { z } from 'zod';
import { optionalText, SearchApi, type Hit } from './base-search-api.js';

const MAX_QUERY_CHARS = 128;

const answer = z.object({
    results: z.array(z.object({
        title: optionalText,
        url: z.string(),
        snippet: optionalText,
        date: optionalText
    }))
});

export class DeepSeekSearch extends SearchApi {
    protected readonly name = 'DeepSeek search';
    protected readonly url = 'https://api.deepseek.com/v1/tools/search';

    protected bodyFor(query: string): object {
        return {
            query: query.slice(0, MAX_QUERY_CHARS), count: this.maxResults
        };
    }

    protected parse(data: unknown): Hit[] {
        return answer.parse(data).results.map(found => ({
            title: found.title,
            url: found.url,
            text: found.snippet,
            date: found.date
        }));
    }
}
