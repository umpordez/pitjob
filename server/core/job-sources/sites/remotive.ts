import { z } from 'zod';
import { getJson } from '../../web/http.js';
import { valid, toDate } from '../items.js';
import { toText } from '../../web/text.js';
import type { FoundJob, Source } from '../types.js';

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
    find: async (_profile, signal) => parse(await getJson(
        'https://remotive.com/api/remote-jobs?category=software-dev', signal
    ))
};
