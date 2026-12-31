import { z } from 'zod';
import { toText } from '#core/crawler/text.js';
import { writtenDay } from '#core/util.js';
import {
    joinPlaces, payAsWritten, toDate, uniqueBy, validIn
} from '../items.js';
import type { FoundJob } from '../types.js';
import { CompanyBoard } from './base-board.js';

const recruiteeJob = z.object({
    id: z.number(),
    title: z.string(),
    careers_url: z.string(),
    description: z.string().nullish(),
    requirements: z.string().nullish(),
    location: z.string().nullish(),
    locations: z.array(z.object({
        country: z.string().nullish()
    })).nullish(),
    remote: z.boolean().nullish(),
    company_name: z.string().nullish(),
    salary: z.object({
        min: z.string().or(z.number()).nullish(),
        max: z.string().or(z.number()).nullish(),
        currency: z.string().nullish(),
        period: z.string().nullish()
    }).nullish(),
    published_at: z.string().nullish(),
    close_at: z.string().nullish()
});

export class RecruiteeBoard extends CompanyBoard {
    readonly kind = 'recruitee';

    protected listUrl(slug: string): string {
        return `https://${slug}.recruitee.com/api/offers/`;
    }

    parse(data: unknown, slug: string): FoundJob[] {
        const jobs = validIn(recruiteeJob, data, 'offers');
        return uniqueBy(jobs, ({ title }) => title).map(found => {
            const sameTitle = jobs.filter(({ title }) => title === found.title);
            return {
                external_id: String(found.id),
                url: found.careers_url,
                title: found.title.trim(),
                company: found.company_name?.trim() || slug,
                location: joinPlaces([
                    found.remote && 'Remote',
                    found.location?.replace(/^remote job$/i, ''),
                    ...sameTitle.flatMap(({ locations }) => locations ?? [])
                        .map(({ country }) => country)
                ]),
                salary: payAsWritten(found.salary ?? {}),
                description: toText(
                    `${found.description ?? ''}\n${found.requirements ?? ''}`
                ),
                posted_on: toDate(found.published_at),
                apply_by: writtenDay(found.close_at)
            };
        });
    }
}
