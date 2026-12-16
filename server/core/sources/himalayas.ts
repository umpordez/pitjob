import { z } from 'zod';
import { queries } from './fits.js';
import { getJson, pause, unique, valid } from './http.js';
import { toDate, toSalary, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

const SEARCH = 'https://himalayas.app/jobs/api/search';
// 20 jobs a page.
const PAGES = 2;

const job = z.object({
    guid: z.string(),
    title: z.string(),
    companyName: z.string(),
    applicationLink: z.string().nullish(),
    locationRestrictions: z.array(z.string()).nullish(),
    minSalary: z.number().nullish(),
    maxSalary: z.number().nullish(),
    currency: z.string().nullish(),
    salaryPeriod: z.string().nullish(),
    description: z.string().nullish(),
    pubDate: z.number().nullish()
});

export function parse(data: unknown): FoundJob[] {
    const { jobs } = z.object({ jobs: z.unknown() }).parse(data);
    return valid(job, jobs).map(found => {
        const countries = found.locationRestrictions ?? [];
        return {
            external_id: found.guid,
            url: found.guid,
            title: found.title.trim(),
            company: found.companyName.trim(),
            // Some jobs list every country of a continent.
            location: countries.length > 12
                ? `${countries.slice(0, 12).join(', ')}…`
                : countries.join(', ') || 'Worldwide',
            salary: toSalary(
                found.minSalary, found.maxSalary,
                found.currency, found.salaryPeriod
            ),
            description: toText(found.description ?? ''),
            posted_on: toDate(found.pubDate)
        };
    });
}

export const himalayas: Source = {
    id: 'himalayas',
    label: 'Himalayas',
    url: 'https://himalayas.app',
    // More than 100,000 jobs: search for what the profile does and
    // read the newest of each search.
    async find(profile, signal) {
        const jobs: FoundJob[] = [];
        for (const query of queries(profile)) {
            for (let page = 1; page <= PAGES; page++) {
                const url = `${SEARCH}?sort=recent&page=${page}`
                    + `&q=${encodeURIComponent(query)}`;
                jobs.push(...parse(await getJson(url, signal)));
                await pause(signal);
            }
        }
        return unique(jobs);
    }
};
