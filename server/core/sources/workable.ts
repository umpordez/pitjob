import { z } from 'zod';
import type { Profile } from '../../../shared/profile.js';
import { queries } from './fits.js';
import { getJson, pause, unique, valid } from './http.js';
import { toDate, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

const SEARCH = 'https://jobs.workable.com/api/v1/jobs';
// 20 jobs a page.
const PAGES = 3;

const job = z.object({
    id: z.string(),
    title: z.string(),
    url: z.string(),
    description: z.string().nullish(),
    requirementsSection: z.string().nullish(),
    benefitsSection: z.string().nullish(),
    employmentType: z.string().nullish(),
    workplace: z.string().nullish(),
    locations: z.array(z.string()).nullish(),
    created: z.string().nullish(),
    company: z.object({ title: z.string() }).nullish()
});

const page = z.object({
    jobs: z.unknown(), nextPageToken: z.string().nullish()
});

export function parse(data: unknown): FoundJob[] {
    return valid(job, page.parse(data).jobs).map(found => ({
        external_id: found.id,
        url: found.url,
        title: found.title.trim(),
        company: found.company?.title.trim() ?? '',
        location: [
            found.workplace === 'remote' && 'Remote',
            ...(found.locations ?? []).filter(one => one !== 'TELECOMMUTE')
        ].filter(Boolean).join(', '),
        salary: '',
        // "Contract" or "Full-time" is nowhere else.
        description: [
            found.employmentType && `Employment: ${found.employmentType}`,
            ...[
                found.description, found.requirementsSection,
                found.benefitsSection
            ].map(part => toText(part ?? ''))
        ].filter(Boolean).join('\n\n').slice(0, 12_000),
        posted_on: toDate(found.created)
    }));
}

/** "Brazil, UTC-3" → "Brazil" */
const country = (profile: Profile) => profile.location.split(',')[0].trim();

export const workable: Source = {
    id: 'workable',
    label: 'Workable (every company on it)',
    url: 'https://jobs.workable.com',
    async find(profile, signal) {
        const jobs: FoundJob[] = [];
        for (const query of queries(profile)) {
            let token = '';
            for (let at = 0; at < PAGES; at++) {
                const search = new URLSearchParams({
                    query, workplace: 'remote',
                    ...country(profile) && { location: country(profile) },
                    ...token && { pageToken: token }
                });
                const data = await getJson(`${SEARCH}?${search}`, signal);
                jobs.push(...parse(data));
                token = page.parse(data).nextPageToken ?? '';
                await pause(signal, 1000);
                if (!token) {
                    break;
                }
            }
        }
        return unique(jobs);
    }
};
