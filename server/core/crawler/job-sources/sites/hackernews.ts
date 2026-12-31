import { z } from 'zod';
import { ON_SITE, REMOTE } from '#core/parser/words/places.js';
import type { Profile } from '#shared/profile.js';
import { isDigits } from '#shared/parser/clean.js';
import { AnyOf, Phrases, PlainText } from '#shared/parser/phrases.js';
import { getJson } from '#core/crawler/http.js';
import { toDate, validIn } from '../items.js';
import { toText } from '#core/crawler/text.js';
import type { FoundJob, Source } from '../types.js';

const API = 'https://hn.algolia.com/api/v1/search_by_date';

const ROLES = new Phrases([
    'engineer*', 'developer*', 'program*', 'full stack*', 'fullstack*',
    'back end*', 'backend*', 'front end*', 'frontend*', 'founding', 'sre',
    'devops'
]);
const WHERE = new AnyOf(REMOTE, ON_SITE);
const CURRENCIES = ['$', '€', '£'];

export const isRole = (part: string): boolean =>
    ROLES.areIn(new PlainText(part));

const isPay = (part: string): boolean => CURRENCIES.some(currency =>
    part.split(currency).slice(1).some(after => isDigits(after.trim()[0])));

const story = z.object({ objectID: z.string(), title: z.string() });

const comment = z.object({
    objectID: z.string(),
    comment_text: z.string().min(1),
    parent_id: z.coerce.string(),
    story_id: z.coerce.string(),
    created_at: z.string().nullish()
});

export function latestThread(data: unknown): string | undefined {
    return validIn(story, data, 'hits')
        .find(hit => hit.title.startsWith('Ask HN: Who is hiring?'))
        ?.objectID;
}

export class HackerNews implements Source {
    readonly id = 'hackernews';
    readonly label = 'Hacker News: Who is hiring?';
    readonly url = 'https://news.ycombinator.com/submitted?id=whoishiring';

    async find(
        _profile: Profile, signal: AbortSignal
    ): Promise<FoundJob[]> {
        const thread = latestThread(await getJson(
            `${API}?tags=story,author_whoishiring&hitsPerPage=6`, signal
        ));
        if (!thread) {
            throw new Error('No "Who is hiring?" thread found');
        }
        return this.parse(await getJson(
            `${API}?tags=comment,story_${thread}&hitsPerPage=1000`, signal
        )).slice(0, 300);
    }

    parse(data: unknown): FoundJob[] {
        return validIn(comment, data, 'hits')
            .filter(hit => hit.parent_id === hit.story_id)
            .map(hit => {
                const description = toText(hit.comment_text);
                const [line = ''] = description.split('\n');
                const [start = '', ...rest] = line.split('|')
                    .map(part => part.trim()).filter(Boolean);
                return {
                    external_id: hit.objectID,
                    url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
                    title: (rest.find(isRole) ?? rest[0] ?? start)
                        .slice(0, 200),
                    company: rest.length ? start.slice(0, 100) : '',
                    location: rest.find(part =>
                        WHERE.areIn(new PlainText(part))) ?? '',
                    salary: rest.find(isPay) ?? '',
                    description,
                    posted_on: toDate(hit.created_at)
                };
            })
            .filter(job => job.title);
    }
}
