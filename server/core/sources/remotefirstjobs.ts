import { z } from 'zod';
import { getJson, pause, unique, valid } from './http.js';
import { toDate, toSalary, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

// They ask for a link back and the credit: the job keeps their address
// and the app names the site. 100 jobs a page, a day late.
const API = 'https://remotefirstjobs.com/api/search-jobs'
    + '?category=software_development';

const job = z.object({
    id: z.string(),
    url: z.string(),
    title: z.string(),
    company_name: z.string().nullish(),
    description: z.string().nullish(),
    locations: z.array(z.string()).nullish(),
    salary_min: z.number().nullish(),
    salary_max: z.number().nullish(),
    published_at: z.string().nullish()
});

export function parse(data: unknown): FoundJob[] {
    const { jobs } = z.object({ jobs: z.unknown() }).parse(data);
    return valid(job, jobs).map(found => ({
        external_id: found.id,
        url: found.url,
        title: found.title.trim(),
        company: found.company_name?.trim() ?? '',
        location: ['Remote', ...found.locations ?? []].join(', '),
        salary: toSalary(found.salary_min, found.salary_max, '', 'year'),
        description: toText(found.description ?? ''),
        posted_on: toDate(found.published_at)
    }));
}

export const remotefirstjobs: Source = {
    id: 'remotefirstjobs',
    label: 'Remote First Jobs',
    url: 'https://remotefirstjobs.com',
    async find(profile, signal) {
        // It searches the places too.
        const country = profile.location.split(',')[0].trim();
        const jobs: FoundJob[] = [];
        const region = profile.known.regions.includes('latam')
            ? 'latin america'
            : '';
        for (const query of [country, region, 'worldwide']) {
            if (query) {
                jobs.push(...parse(await getJson(
                    `${API}&query=${encodeURIComponent(query)}&page=0`, signal
                )));
                await pause(signal);
            }
        }
        return unique(jobs);
    }
};
