import { z } from 'zod';
import { getJson, valid } from './http.js';
import { toDate, toSalary, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

const job = z.object({
    id: z.string(),
    url: z.string(),
    position: z.string(),
    company: z.string(),
    location: z.string().nullish(),
    description: z.string().nullish(),
    date: z.string().nullish(),
    salary_min: z.number().nullish(),
    salary_max: z.number().nullish()
});

// The first item of the list is their terms of use: it has no
// `position`, so it is dropped with the invalid ones.
export function parse(data: unknown): FoundJob[] {
    return valid(job, data).map(found => ({
        external_id: found.id,
        url: found.url,
        title: found.position.trim(),
        company: found.company.trim(),
        location: found.location ?? '',
        salary: toSalary(found.salary_min, found.salary_max, 'USD', 'year'),
        description: toText(found.description ?? ''),
        posted_on: toDate(found.date)
    }));
}

export const remoteok: Source = {
    id: 'remoteok',
    label: 'Remote OK',
    url: 'https://remoteok.com',
    find: async (_profile, signal) => parse(
        await getJson('https://remoteok.com/api', signal)
    )
};
