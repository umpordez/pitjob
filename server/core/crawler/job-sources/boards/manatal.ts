import { z } from 'zod';
import { toText } from '#core/crawler/text.js';
import { toSalary, valid } from '../items.js';
import type { FoundJob } from '../types.js';
import { CompanyBoard } from './base-board.js';

const manatalJob = z.object({
    id: z.string(),
    is_hide_salary: z.boolean().nullish(),
    payment_frequency: z.string().nullish(),
    currency: z.string().nullish(),
    minimum_salary: z.coerce.number().nullish(),
    maximum_salary: z.coerce.number().nullish(),
    location: z.object({
        country: z.string().nullish(), city: z.string().nullish()
    }).nullish(),
    translations: z.tuple([z.object({
        name: z.string(), description: z.string().nullish()
    })], z.unknown())
});

const oldManatalJob = z.object({
    hash: z.string(),
    position_name: z.string(),
    description: z.string().nullish(),
    country: z.string().nullish(),
    city: z.string().nullish(),
    is_remote: z.boolean().nullish()
});

export class ManatalBoard extends CompanyBoard {
    readonly kind = 'manatal';

    protected listUrl(slug: string): string {
        return 'https://api.careers-page.com/open/v1/'
            + `career-pages/${slug}/job-posts?size=250`;
    }

    protected override async readList(
        slug: string, signal: AbortSignal
    ): Promise<unknown> {
        try {
            return await super.readList(slug, signal);
        } catch {
            signal.throwIfAborted();
            return this.readJson('https://api.manatal.com/open/v3/career-page/'
                + `${encodeURIComponent(slug)}/jobs/?page_size=100`,
            slug, signal);
        }
    }

    parse(data: unknown, slug: string): FoundJob[] {
        const { items, results } = z.object({
            items: z.unknown().optional(), results: z.unknown().optional()
        }).parse(data);
        const same = { company: slug, posted_on: null };
        return [
            ...valid(manatalJob, items).map(found => ({
                ...same,
                external_id: found.id,
                url: `https://${slug}.careers-page.com/jobs/${found.id}`,
                title: found.translations[0].name.trim(),
                location: [found.location?.city, found.location?.country]
                    .filter(Boolean).join(', '),
                salary: found.is_hide_salary ? '' : toSalary(
                    found.minimum_salary, found.maximum_salary,
                    found.currency, found.payment_frequency
                ),
                description: toText(found.translations[0].description ?? '')
            })),
            ...valid(oldManatalJob, results).map(found => ({
                ...same,
                external_id: found.hash,
                url: `https://www.careers-page.com/${slug}/job/${found.hash}`,
                title: found.position_name.trim(),
                location: [found.is_remote && 'Remote', found.city, found.country]
                    .filter(Boolean).join(', '),
                salary: '',
                description: toText(found.description ?? '')
            }))
        ];
    }
}
