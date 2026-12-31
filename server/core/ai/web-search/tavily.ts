import { z } from 'zod';
import { SearchApi, type Hit } from './base-search-api.js';

const text = z.string().nullish().transform(value => value ?? '');

const answer = z.object({
    results: z.array(z.object({
        title: text, url: z.string(), content: text, published_date: text
    }))
});

export class Tavily extends SearchApi {
    protected readonly name = 'Tavily';
    protected readonly url = 'https://api.tavily.com/search';

    protected bodyFor(query: string): object {
        return {
            query, max_results: this.maxResults, include_published_date: true
        };
    }

    protected parse(data: unknown): Hit[] {
        return answer.parse(data).results.map(found => ({
            title: found.title,
            url: found.url,
            text: found.content.slice(0, this.maxTextLength),
            date: found.published_date
        }));
    }
}
