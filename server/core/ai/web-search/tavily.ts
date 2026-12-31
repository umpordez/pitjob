import { z } from 'zod';
import { optionalText, SearchApi, type Hit } from './base-search-api.js';

const answer = z.object({
    results: z.array(z.object({
        title: optionalText,
        url: z.string(),
        content: optionalText,
        published_date: optionalText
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
            text: found.content,
            date: found.published_date
        }));
    }
}
