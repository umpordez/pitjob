import { z } from 'zod';
import { toText } from '#core/web/text.js';
import { writtenDay } from '#core/util.js';
import { toDate, valid } from '../items.js';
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
        const { offers } = z.object({ offers: z.unknown() }).parse(data);
        const countries = new Map<string, Set<string>>();
        const jobs = valid(recruiteeJob, offers);
        for (const { title, locations } of jobs) {
            const known = countries.get(title) ?? new Set<string>();
            locations?.forEach(one => one.country && known.add(one.country));
            countries.set(title, known);
        }
        const titles = new Set<string>();
        return jobs
            .filter(({ title }) => !titles.has(title) && titles.add(title))
            .map(found => ({
                external_id: String(found.id),
                url: found.careers_url,
                title: found.title.trim(),
                company: found.company_name?.trim() || slug,
                location: [...new Set([
                    found.remote && 'Remote',
                    found.location?.replace(/^remote job$/i, ''),
                    ...countries.get(found.title) ?? []
                ])].filter(Boolean).join(', '),
                salary: found.salary?.min || found.salary?.max
                    ? [found.salary.currency, found.salary.min,
                        found.salary.max && `- ${found.salary.max}`,
                        found.salary.period].filter(Boolean).join(' ')
                    : '',
                description: toText(
                    `${found.description ?? ''}\n${found.requirements ?? ''}`
                ).slice(0, 12_000),
                posted_on: toDate(found.published_at),
                apply_by: writtenDay(found.close_at)
            }));
    }
}
