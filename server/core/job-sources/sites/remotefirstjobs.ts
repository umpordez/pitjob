import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { valid, toDate, toSalary } from '../items.js';
import { toText } from '#core/web/text.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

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

export class RemoteFirstJobs extends JobSite {
    readonly id = 'remotefirstjobs';
    readonly label = 'Remote First Jobs';
    readonly url = 'https://remotefirstjobs.com';

    protected pageUrls({ location, known }: Profile): string[] {
        return [
            (location.split(',')[0] ?? '').trim(),
            known.regions.includes('latam') ? 'latin america' : '',
            'worldwide'
        ].filter(Boolean).map(query =>
            `${API}&query=${encodeURIComponent(query)}&page=0`);
    }

    parse(data: unknown): FoundJob[] {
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
}
