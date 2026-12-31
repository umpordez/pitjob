import { z } from 'zod';
import { valid, toDate } from '../items.js';
import { toText } from '#core/web/text.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

const job = z.object({
    id: z.number(),
    url: z.string(),
    title: z.string(),
    company_name: z.string(),
    candidate_required_location: z.string().nullish(),
    salary: z.string().nullish(),
    description: z.string().nullish(),
    publication_date: z.string().nullish()
});

export class Remotive extends JobSite {
    readonly id = 'remotive';
    readonly label = 'Remotive';
    readonly url = 'https://remotive.com';

    protected pageUrls(): string[] {
        return ['https://remotive.com/api/remote-jobs?category=software-dev'];
    }

    parse(data: unknown): FoundJob[] {
        const { jobs } = z.object({ jobs: z.unknown() }).parse(data);
        return valid(job, jobs).map(found => ({
            external_id: String(found.id),
            url: found.url,
            title: found.title.trim(),
            company: found.company_name.trim(),
            location: found.candidate_required_location ?? '',
            salary: found.salary ?? '',
            description: toText(found.description ?? ''),
            posted_on: toDate(found.publication_date)
        }));
    }
}
