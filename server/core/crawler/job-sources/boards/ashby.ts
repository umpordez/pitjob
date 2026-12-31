import { z } from 'zod';
import {
    joinParagraphs, joinPlaces, toDate, validIn
} from '../items.js';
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
        return validIn(ashbyJob, data, 'jobs')
            .filter(found => found.isListed)
            .map(found => ({
                external_id: found.id,
                url: found.jobUrl,
                title: found.title.trim(),
                company: slug,
                location: joinPlaces([
                    found.location,
                    ...found.secondaryLocations.map(place => place.location),
                    found.workplaceType, found.employmentType
                ]),
                salary: found.compensation?.compensationTierSummary ?? '',
                description: joinParagraphs([found.descriptionPlain?.trim()]),
                posted_on: toDate(found.publishedAt)
            }));
    }
}
