import { z } from 'zod';
import { valid, toDate, toSalary } from '../items.js';
import { toText } from '#core/crawler/text.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

const job = z.object({
    id: z.string(),
    url: z.string(),
    position: z.string(),
    company: z.string(),
    location: z.string().nullish(),
    description: z.string().nullish(),
    date: z.string().nullish(),
    salary_min: z.number().nullish(),
    salary_max: z.number().nullish()
});

export class RemoteOk extends JobSite {
    readonly id = 'remoteok';
    readonly label = 'Remote OK';
    readonly url = 'https://remoteok.com';

    protected pageUrls(): string[] {
        return ['https://remoteok.com/api'];
    }

    parse(data: unknown): FoundJob[] {
        return valid(job, data).map(found => ({
            external_id: found.id,
            url: found.url,
            title: found.position.trim(),
            company: found.company.trim(),
            location: found.location ?? '',
            salary: toSalary(found.salary_min, found.salary_max, 'USD', 'year'),
            description: toText(found.description ?? ''),
            posted_on: toDate(found.date)
        }));
    }
}
