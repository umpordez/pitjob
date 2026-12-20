import { z } from 'zod';
import { getJson, getText, pause, valid } from './http.js';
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

const FIREBASE = 'https://hacker-news.firebaseio.com/v0';
// They stay up for months; the list is newest first.
const YC_JOBS = 40;

const ycJob = z.object({
    id: z.number(),
    title: z.string(),
    url: z.string().nullish(),
    text: z.string().nullish(),
    time: z.number().nullish()
});

/** "Acme (YC W25) Is Hiring a Founding Engineer (Remote)" */
export function parseYc(items: unknown[]): FoundJob[] {
    return valid(ycJob, items).map(found => {
        const [, company, role] = /^(.+?)\s+(?:is|are)\s+hiring\s*(.*)$/i
            .exec(found.title) ?? [];
        const page = `https://news.ycombinator.com/item?id=${found.id}`;
        return {
            external_id: String(found.id),
            url: found.url || page,
            title: (role || found.title).replace(/^(?:an?|for)\s+/i, '')
                .trim(),
            company: (company ?? '').replace(/\s*\(YC [^)]*\)/i, '').trim(),
            location: /remote/i.test(found.title) ? 'Remote' : '',
            salary: '',
            description: `${found.title}\n\n${toText(found.text ?? '')}`
                .trim(),
            posted_on: toDate(found.time)
        };
    });
}

export const ycombinator: Source = {
    id: 'ycombinator',
    label: 'Y Combinator startups (Hacker News jobs)',
    url: 'https://news.ycombinator.com/jobs',
    async find(_profile, signal) {
        const ids = z.array(z.number())
            .parse(await getJson(`${FIREBASE}/jobstories.json`, signal));
        const jobs = parseYc(await Promise.all(
            ids.slice(0, YC_JOBS).map(id =>
                getJson(`${FIREBASE}/item/${id}.json`, signal))
        )).filter(job => ROLE.test(job.title));
        // The story is one line and a link: the text is behind it.
        for (const job of jobs) {
            const page = await getText(job.url, signal).catch(err => {
                // The line of the story is still a job to read.
                console.warn(`[ycombinator] ${job.url}`, err);
                return '';
            });
            const text = toText(page).slice(0, 12_000);
            if (text.length > job.description.length) {
                job.description = text;
            }
            await pause(signal);
        }
        return jobs;
    }
};
