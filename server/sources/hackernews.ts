import { z } from 'zod';
import { getJson, valid } from './http.js';
import { toDate, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

const API = 'https://hn.algolia.com/api/v1/search_by_date';

const ROLE = new RegExp(
    'engineer|developer|program|full.?stack|back.?end|front.?end'
    + '|founding|sre|devops',
    'i'
);

const story = z.object({ objectID: z.string(), title: z.string() });

const comment = z.object({
    objectID: z.string(),
    comment_text: z.string().min(1),
    parent_id: z.coerce.string(),
    story_id: z.coerce.string(),
    created_at: z.string().nullish()
});

/** The newest "Who is hiring?": the same user posts two other threads. */
export function latestThread(data: unknown): string | undefined {
    const { hits } = z.object({ hits: z.unknown() }).parse(data);
    return valid(story, hits)
        .find(hit => hit.title.startsWith('Ask HN: Who is hiring?'))
        ?.objectID;
}

/**
 * One job per top-level comment. People write the first line as
 * "Company | Role | Place | Pay", in no fixed order.
 */
export function parse(data: unknown): FoundJob[] {
    const { hits } = z.object({ hits: z.unknown() }).parse(data);
    return valid(comment, hits)
        // Replies are questions to the company, not jobs.
        .filter(hit => hit.parent_id === hit.story_id)
        .map(hit => {
            const description = toText(hit.comment_text);
            const parts = description.split('\n')[0].split('|')
                .map(part => part.trim()).filter(Boolean);
            const role = parts.slice(1).find(part => ROLE.test(part));
            return {
                external_id: hit.objectID,
                url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
                title: (role ?? parts[1] ?? parts[0] ?? '').slice(0, 200),
                company: parts.length > 1 ? parts[0].slice(0, 100) : '',
                location: parts.slice(1).find(part =>
                    /remote|onsite|on-site|hybrid/i.test(part)) ?? '',
                salary: parts.slice(1).find(part =>
                    /[$€£]\s?\d/.test(part)) ?? '',
                description,
                posted_on: toDate(hit.created_at)
            };
        })
        .filter(job => job.title);
}

export const hackernews: Source = {
    id: 'hackernews',
    label: 'Hacker News: Who is hiring?',
    url: 'https://news.ycombinator.com/submitted?id=whoishiring',
    async find(_profile, signal) {
        const thread = latestThread(await getJson(
            `${API}?tags=story,author_whoishiring&hitsPerPage=6`, signal
        ));
        if (!thread) {
            throw new Error('No "Who is hiring?" thread found');
        }
        return parse(await getJson(
            `${API}?tags=comment,story_${thread}&hitsPerPage=1000`, signal
        )).slice(0, 300);
    }
};
