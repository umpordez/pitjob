import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { livesInBrazil } from '../fits.js';
import { range, valid, toDate, toSalary } from '../items.js';
import { toText } from '#core/web/text.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

const API = 'https://api.remotar.com.br/jobs?categoryId=13';
const PAGES = 4;

const job = z.object({
    id: z.number(),
    title: z.string(),
    subtitle: z.string().nullish(),
    description: z.string().nullish(),
    type: z.string().nullish(),
    externalLink: z.string().nullish(),
    createdAt: z.string().nullish(),
    companyDisplayName: z.string().nullish(),
    company: z.object({ name: z.string() }).nullish(),
    jobSalary: z.object({
        from: z.number().nullish(),
        to: z.number().nullish(),
        currency: z.string().nullish()
    }).nullish(),
    jobRequirements: z.array(z.object({
        description: z.string().nullish()
    })).nullish(),
    jobTags: z.array(z.object({
        tag: z.object({ name: z.string() }).nullish()
    })).nullish()
});

export class Remotar extends JobSite {
    readonly id = 'remotar';
    readonly label = 'Remotar (Brazil)';
    readonly url = 'https://remotar.com.br';

    protected pageUrls(profile: Profile): string[] {
        return livesInBrazil(profile)
            ? range(PAGES).map(at => `${API}&page=${at + 1}`)
            : [];
    }

    parse(data: unknown): FoundJob[] {
        const { data: jobs } = z.object({ data: z.unknown() }).parse(data);
        return valid(job, jobs)
            .filter(found => found.type === 'remote')
            .map(found => {
                const pay = found.jobSalary;
                const tags = (found.jobTags ?? [])
                    .flatMap(({ tag }) => tag?.name ?? []).join(', ');
                return {
                    external_id: String(found.id),
                    url: found.externalLink
                        || `https://remotar.com.br/job/${found.id}`,
                    title: found.title.trim(),
                    company: (found.companyDisplayName
                        || found.company?.name || '').trim(),
                    location: 'Remote, Brazil',
                    salary: toSalary(pay?.from, pay?.to, pay?.currency, 'month'),
                    description: [
                        tags && `Tags: ${tags}`,
                        found.subtitle,
                        toText(found.description ?? ''),
                        ...(found.jobRequirements ?? []).map(one =>
                            toText(one.description ?? ''))
                    ].filter(Boolean).join('\n\n').slice(0, 12_000),
                    posted_on: toDate(found.createdAt)
                };
            });
    }
}
