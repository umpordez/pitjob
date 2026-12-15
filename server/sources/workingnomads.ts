import { z } from 'zod';
import { getJson, valid } from './http.js';
import { toDate, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

const job = z.object({
    url: z.string(),
    title: z.string(),
    company_name: z.string(),
    location: z.string().nullish(),
    description: z.string().nullish(),
    pub_date: z.string().nullish()
});

export function parse(data: unknown): FoundJob[] {
    return valid(job, data).map(found => ({
        external_id: found.url,
        url: found.url,
        title: found.title.trim(),
        company: found.company_name.trim(),
        location: found.location ?? '',
        salary: '',
        description: toText(found.description ?? ''),
        posted_on: toDate(found.pub_date)
    }));
}

export const workingnomads: Source = {
    id: 'workingnomads',
    label: 'Working Nomads',
    url: 'https://www.workingnomads.com',
    find: async (_profile, signal) => parse(await getJson(
        'https://www.workingnomads.com/api/exposed_jobs/', signal
    ))
};
