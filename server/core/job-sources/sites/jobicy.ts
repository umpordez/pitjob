import { z } from 'zod';
import { valid, toDate, toSalary } from '../items.js';
import { toText } from '#core/web/text.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

const API = 'https://jobicy.com/api/v2/remote-jobs?count=100&industry=dev';

const job = z.object({
    id: z.number(),
    url: z.string(),
    jobTitle: z.string(),
    companyName: z.string(),
    jobGeo: z.string().nullish(),
    jobDescription: z.string().nullish(),
    pubDate: z.string().nullish(),
    salaryMin: z.number().nullish(),
    salaryMax: z.number().nullish(),
    salaryCurrency: z.string().nullish(),
    salaryPeriod: z.string().nullish()
});

export class Jobicy extends JobSite {
    readonly id = 'jobicy';
    readonly label = 'Jobicy';
    readonly url = 'https://jobicy.com';

    protected pageUrls(): string[] {
        return [`${API}&geo=latam`, API];
    }

    parse(data: unknown): FoundJob[] {
        const { jobs } = z.object({ jobs: z.unknown() }).parse(data);
        return valid(job, jobs).map(found => ({
            external_id: String(found.id),
            url: found.url,
            title: toText(found.jobTitle),
            company: toText(found.companyName),
            location: (found.jobGeo ?? '').replace(/,\s+/g, ', '),
            salary: toSalary(
                found.salaryMin, found.salaryMax,
                found.salaryCurrency, found.salaryPeriod
            ),
            description: toText(found.jobDescription ?? ''),
            posted_on: toDate(found.pubDate)
        }));
    }
}
