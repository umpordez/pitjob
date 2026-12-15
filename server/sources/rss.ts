import { z } from 'zod';
import { getText, pause, unique, valid } from './http.js';
import { toDate, toText, xmlItems } from './text.js';
import type { FoundJob, Source } from './types.js';

const item = z.object({
    title: z.string().min(1),
    link: z.string().min(1),
    guid: z.string().optional(),
    description: z.string().optional(),
    pubDate: z.string().optional(),
    region: z.string().optional(),
    author: z.string().optional()
});

/**
 * An RSS feed of jobs. The company is in the title: "Acme: Engineer"
 * on We Work Remotely, "Engineer at Acme" on Real Work From Anywhere.
 */
export function parse(xml: string, companyFirst: boolean): FoundJob[] {
    return valid(item, xmlItems(xml)).map(found => {
        const split = companyFirst
            ? /^(?<company>[^:]+): (?<title>.+)$/s.exec(found.title)
            : /^(?<title>.+) at (?<company>.+)$/s.exec(found.title);
        return {
            external_id: found.guid || found.link,
            url: found.link,
            title: (split?.groups?.title ?? found.title).trim(),
            company: (found.author || split?.groups?.company || '').trim(),
            location: found.region ?? '',
            salary: '',
            description: toText(found.description ?? ''),
            posted_on: toDate(found.pubDate)
        };
    });
}

const WWR = 'https://weworkremotely.com/categories';

export const weworkremotely: Source = {
    id: 'weworkremotely',
    label: 'We Work Remotely',
    url: 'https://weworkremotely.com',
    async find(_profile, signal) {
        const jobs: FoundJob[] = [];
        for (const category of ['full-stack', 'back-end', 'front-end']) {
            const url = `${WWR}/remote-${category}-programming-jobs.rss`;
            jobs.push(...parse(await getText(url, signal), true));
            await pause(signal);
        }
        // Each feed keeps years of pinned ads: newest first.
        jobs.sort((a, b) =>
            (b.posted_on ?? '').localeCompare(a.posted_on ?? ''));
        return unique(jobs);
    }
};

export const realworkfromanywhere: Source = {
    id: 'realworkfromanywhere',
    label: 'Real Work From Anywhere',
    url: 'https://www.realworkfromanywhere.com',
    find: async (_profile, signal) => unique(parse(
        await getText('https://www.realworkfromanywhere.com/rss.xml', signal),
        false
    ))
};
