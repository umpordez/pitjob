import { z } from 'zod';
import { toDate, valid } from '../items.js';
import type { FoundJob } from '../types.js';
import { CompanyBoard } from './base-board.js';

const ashbyJob = z.object({
    id: z.string(),
    jobUrl: z.string(),
    title: z.string(),
    isListed: z.boolean().default(true),
    location: z.string().nullish(),
    secondaryLocations: z.array(z.object({
        location: z.string().nullish()
    })).default([]),
    workplaceType: z.string().nullish(),
    employmentType: z.string().nullish(),
    descriptionPlain: z.string().nullish(),
    compensation: z.object({
        compensationTierSummary: z.string().nullish()
    }).nullish(),
    publishedAt: z.string().nullish()
});

export class AshbyBoard extends CompanyBoard {
    readonly kind = 'ashby';

    protected listUrl(slug: string): string {
        return 'https://api.ashbyhq.com/posting-api/'
            + `job-board/${slug}?includeCompensation=true`;
    }

    parse(data: unknown, slug: string): FoundJob[] {
        const { jobs } = z.object({ jobs: z.unknown() }).parse(data);
        return valid(ashbyJob, jobs)
            .filter(found => found.isListed)
            .map(found => ({
                external_id: found.id,
                url: found.jobUrl,
                title: found.title.trim(),
                company: slug,
                location: [...new Set([
                    found.location,
                    ...found.secondaryLocations.map(place => place.location),
                    found.workplaceType, found.employmentType
                ])].filter(Boolean).join(', '),
                salary: found.compensation?.compensationTierSummary ?? '',
                description: (found.descriptionPlain ?? '').trim()
                    .slice(0, 12_000),
                posted_on: toDate(found.publishedAt)
            }));
    }
}
