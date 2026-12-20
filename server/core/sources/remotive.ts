import { z } from 'zod';
import { getJson, valid } from './http.js';
import { toDate, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

const job = z.object({
    id: z.number(),
    url: z.string(),
    title: z.string(),
    company_name: z.string(),
    candidate_required_location: z.string().nullish(),
    salary: z.string().nullish(),
    description: z.string().nullish(),
    publication_date: z.string().nullish()
});

export function parse(data: unknown): FoundJob[] {
    const { jobs } = z.object({ jobs: z.unknown() }).parse(data);
    return valid(job, jobs).map(found => ({
        external_id: String(found.id),
        url: found.url,
        title: found.title.trim(),
        company: found.company_name.trim(),
        location: found.candidate_required_location ?? '',
        salary: found.salary ?? '',
        description: toText(found.description ?? ''),
        posted_on: toDate(found.publication_date)
    }));
}

export const remotive: Source = {
    id: 'remotive',
    label: 'Remotive',
    url: 'https://remotive.com',
    // The public feed is small, and they ask for few calls a day: one
    // request. Without the category half of it is sales and finance.
    find: async (_profile, signal) => parse(await getJson(
        'https://remotive.com/api/remote-jobs?category=software-dev', signal
    ))
};
