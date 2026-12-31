import { z } from 'zod';
import { toText } from '#core/web/text.js';
import { toDate, valid } from '../items.js';
import type { FoundJob } from '../types.js';
import { CompanyBoard } from './base-board.js';

const breezyPlace = z.object({
    name: z.string().nullish(),
    is_remote: z.boolean().nullish()
});

const breezyJob = z.object({
    id: z.string(),
    name: z.string(),
    url: z.string(),
    published_date: z.string().nullish(),
    type: z.object({ name: z.string().nullish() }).nullish(),
    location: breezyPlace.nullish(),
    locations: z.array(breezyPlace).nullish(),
    salary: z.string().nullish(),
    company: z.object({ name: z.string().nullish() }).nullish(),
    description: z.string().nullish()
});

export class BreezyBoard extends CompanyBoard {
    readonly kind = 'breezy';

    protected listUrl(slug: string): string {
        return `https://${slug}.breezy.hr/json?verbose=true`;
    }

    parse(data: unknown, slug: string): FoundJob[] {
        return valid(breezyJob, data).map(found => {
            const places = found.locations?.length
                ? found.locations
                : [found.location];
            return {
                external_id: found.id,
                url: found.url,
                title: found.name.trim(),
                company: found.company?.name?.trim() || slug,
                location: [...new Set([
                    places.some(place => place?.is_remote) && 'Remote',
                    ...places.map(place => place?.name),
                    found.type?.name
                ])].filter(Boolean).join(', '),
                salary: found.salary ?? '',
                description: toText(found.description ?? '').slice(0, 12_000),
                posted_on: toDate(found.published_date)
            };
        });
    }
}
