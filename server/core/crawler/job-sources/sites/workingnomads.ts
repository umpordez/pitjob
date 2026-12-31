import { z } from 'zod';
import { valid, toDate } from '../items.js';
import { toText } from '#core/crawler/text.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

const job = z.object({
    url: z.string(),
    title: z.string(),
    company_name: z.string(),
    location: z.string().nullish(),
    description: z.string().nullish(),
    pub_date: z.string().nullish()
});

export class WorkingNomads extends JobSite {
    readonly id = 'workingnomads';
    readonly label = 'Working Nomads';
    readonly url = 'https://www.workingnomads.com';

    protected pageUrls(): string[] {
        return ['https://www.workingnomads.com/api/exposed_jobs/'];
    }

    parse(data: unknown): FoundJob[] {
        return valid(job, data).map(found => ({
            external_id: found.url,
            url: found.url,
            title: found.title.trim(),
            company: found.company_name.trim(),
            location: found.location ?? '',
            salary: '',
            description: toText(found.description ?? ''),
            posted_on: toDate(found.pub_date)
        }));
    }
}
