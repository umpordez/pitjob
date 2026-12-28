import { z } from 'zod';
import { toText } from '../../web/text.js';
import { toDate, valid } from '../items.js';
import type { Board, FoundJob } from '../types.js';

const workableJob = z.object({
    shortcode: z.string(),
    title: z.string(),
    url: z.string(),
    telecommuting: z.boolean().nullish(),
    employment_type: z.string().nullish(),
    published_on: z.string().nullish(),
    created_at: z.string().nullish(),
    description: z.string().nullish(),
    locations: z.array(z.object({
        country: z.string().nullish(), city: z.string().nullish()
    })).nullish()
});

export function parseWorkable(data: unknown, slug: string): FoundJob[] {
    const { name, jobs } = z.object({
        name: z.string().nullish(), jobs: z.unknown()
    }).parse(data);
    return valid(workableJob, jobs).map(found => ({
        external_id: found.shortcode,
        url: found.url,
        title: found.title.trim(),
        company: name?.trim() || slug,
        location: [
            found.telecommuting && 'Remote',
            ...(found.locations ?? []).map(place =>
                [place.city, place.country].filter(Boolean).join(', '))
        ].filter(Boolean).join(', '),
        salary: '',
        description: [
            found.employment_type && `Employment: ${found.employment_type}`,
            toText(found.description ?? '')
        ].filter(Boolean).join('\n\n').slice(0, 12_000),
        posted_on: toDate(found.published_on ?? found.created_at)
    }));
}

export const workable: Board = {
    api: slug => 'https://apply.workable.com/api/v1/widget/'
        + `accounts/${slug}?details=true`,
    parse: parseWorkable
};
