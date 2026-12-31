import { z } from 'zod';
import { toText } from '#core/web/text.js';
import { toDate, valid } from '../items.js';
import type { FoundJob } from '../types.js';
import { CompanyBoard } from './base-board.js';

const leverJob = z.object({
    id: z.string(),
    hostedUrl: z.string(),
    text: z.string(),
    categories: z.object({
        location: z.string().nullish(),
        allLocations: z.array(z.string()).nullish(),
        commitment: z.string().nullish()
    }).default({}),
    workplaceType: z.string().nullish(),
    descriptionPlain: z.string().nullish(),
    lists: z.array(z.object({
        text: z.string(), content: z.string()
    })).default([]),
    additionalPlain: z.string().nullish(),
    salaryDescriptionPlain: z.string().nullish(),
    salaryRange: z.object({
        min: z.number().nullish(),
        max: z.number().nullish(),
        currency: z.string().nullish(),
        interval: z.string().nullish()
    }).nullish(),
    createdAt: z.number().nullish()
});

export class LeverBoard extends CompanyBoard {
    readonly kind = 'lever';

    protected listUrl(slug: string): string {
        return `https://api.lever.co/v0/postings/${slug}?mode=json`;
    }

    parse(data: unknown, slug: string): FoundJob[] {
        return valid(leverJob, data).map(found => {
            const { categories, salaryRange: pay } = found;
            const places = categories.allLocations?.length
                ? categories.allLocations
                : [categories.location];
            return {
                external_id: found.id,
                url: found.hostedUrl,
                title: found.text.trim(),
                company: slug,
                location: [
                    ...places, found.workplaceType, categories.commitment
                ].filter(Boolean).join(', '),
                salary: pay?.min || pay?.max
                    ? [pay.currency, pay.min, pay.max && `- ${pay.max}`,
                        pay.interval].filter(Boolean).join(' ')
                    : '',
                description: [
                    found.descriptionPlain,
                    ...found.lists.map(list =>
                        `${list.text}\n${toText(list.content)}`),
                    found.additionalPlain,
                    found.salaryDescriptionPlain
                ].filter(Boolean).join('\n\n').trim().slice(0, 12_000),
                posted_on: toDate(found.createdAt)
            };
        });
    }
}
