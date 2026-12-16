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
    location: z.string().optional(),
    'media:location': z.string().optional(),
    author: z.string().optional(),
    company: z.string().optional(),
    'dc:creator': z.string().optional()
});

/**
 * An RSS feed of jobs. The company is in the title: "Acme: Engineer"
 * on We Work Remotely, "Engineer at Acme" on Real Work From Anywhere.
 */
export function parse(xml: string, companyFirst: boolean): FoundJob[] {
    return valid(item, xmlItems(xml)).map(found => {
        const split = companyFirst
            ? /^(?<company>[^:]+): (?<title>.+)$/s.exec(found.title.trim())
            : /^(?<title>.+) at (?<company>.+)$/s.exec(found.title.trim());
        return {
            external_id: (found.guid || found.link).trim(),
            url: found.link.trim(),
            // "Remote Platform Engineer": the same job is elsewhere
            // without the word.
            title: (split?.groups?.title ?? found.title).trim()
                .replace(/^remote\s+(?=\S)/i, ''),
            company: (found.company || found.author || found['dc:creator']
                || split?.groups?.company || '').trim(),
            location: (found.region || found.location
                || found['media:location'] || '').trim(),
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
        for (const category of [
            'full-stack-programming', 'back-end-programming',
            'front-end-programming',
            // Platform and backend jobs end up here too.
            'devops-sysadmin'
        ]) {
            const url = `${WWR}/remote-${category}-jobs.rss`;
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

/** Feeds with "Role at Company" and nothing particular to do. */
const feed = (
    id: string, label: string, url: string, rss: string
): Source => ({
    id,
    label,
    url,
    find: async (_profile, signal) =>
        unique(parse(await getText(rss, signal), false))
});

export const FEEDS: Source[] = [
    feed('remoteyeah', 'RemoteYeah', 'https://remoteyeah.com',
        'https://remoteyeah.com/rss.xml'),
    feed('cryptojobslist', 'Crypto Jobs List', 'https://cryptojobslist.com',
        'https://api.cryptojobslist.com/jobs.rss'),
    feed('cryptocurrencyjobs', 'Cryptocurrency Jobs',
        'https://cryptocurrencyjobs.co',
        'https://cryptocurrencyjobs.co/index.xml'),
    feed('trulyremotework', 'TrulyRemoteWork', 'https://trulyremotework.com',
        'https://trulyremotework.com/rss.xml?category=engineering')
];
