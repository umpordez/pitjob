import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { countryCode } from '#shared/posting/country.js';
import { range, valid, toDate } from '../items.js';
import { toText } from '#core/web/text.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

const API = 'https://remotejobs.org/api/v1/jobs?category=programming';
const PER_PAGE = 50;
const PAGES = 6;

const job = z.object({
    id: z.string(),
    title: z.string(),
    url: z.string(),
    company: z.object({ name: z.string().nullish() }).nullish(),
    location: z.string().nullish(),
    salary_text: z.string().nullish(),
    type: z.string().nullish(),
    description: z.string().nullish(),
    posted_at: z.string().nullish()
});

export class RemoteJobs extends JobSite {
    readonly id = 'remotejobs';
    readonly label = 'RemoteJobs.org';
    readonly url = 'https://remotejobs.org';

    protected override readonly pauseBetweenPages = 1000;

    protected pageUrls(profile: Profile): string[] {
        const country = countryCode(profile.location);
        const where = country && `&country=${country}`;
        return range(PAGES).map(at =>
            `${API}${where}&limit=${PER_PAGE}&offset=${at * PER_PAGE}`);
    }

    protected override isLastPage(found: FoundJob[]): boolean {
        return found.length < PER_PAGE;
    }

    parse(data: unknown): FoundJob[] {
        const { data: jobs } = z.object({ data: z.unknown() }).parse(data);
        return valid(job, jobs).map(found => ({
            external_id: found.id,
            url: found.url,
            title: toText(found.title),
            company: toText(found.company?.name ?? ''),
            location: ['Remote', found.location?.trim()]
                .filter(Boolean).join(', '),
            salary: found.salary_text ?? '',
            description: [
                found.type && `Employment: ${found.type}`,
                toText(found.description ?? '')
            ].filter(Boolean).join('\n\n'),
            posted_on: toDate(found.posted_at)
        }));
    }
}
