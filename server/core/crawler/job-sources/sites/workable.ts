import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { firstPlaceOf, queries } from '../fits.js';
import { getJson } from '#core/crawler/http.js';
import { joinParagraphs, pause, unique, valid, toDate } from '../items.js';
import { toText } from '#core/crawler/text.js';
import type { FoundJob, Source } from '../types.js';

const SEARCH = 'https://jobs.workable.com/api/v1/jobs';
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

export class Workable implements Source {
    readonly id = 'workable';
    readonly label = 'Workable (every company on it)';
    readonly url = 'https://jobs.workable.com';

    async find(
        profile: Profile, signal: AbortSignal
    ): Promise<FoundJob[]> {
        const jobs: FoundJob[] = [];
        const location = firstPlaceOf(profile);
        for (const query of queries(profile)) {
            let token = '';
            for (let at = 0; at < PAGES; at++) {
                const search = new URLSearchParams({
                    query, workplace: 'remote',
                    ...location && { location },
                    ...token && { pageToken: token }
                });
                const data = await getJson(`${SEARCH}?${search}`, signal);
                jobs.push(...this.parse(data));
                token = page.parse(data).nextPageToken ?? '';
                await pause(signal, 1000);
                if (!token) {
                    break;
                }
            }
        }
        return unique(jobs);
    }

    parse(data: unknown): FoundJob[] {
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
            description: joinParagraphs([
                found.employmentType && `Employment: ${found.employmentType}`,
                ...[
                    found.description, found.requirementsSection,
                    found.benefitsSection
                ].map(part => toText(part ?? ''))
            ]),
            posted_on: toDate(found.created)
        }));
    }
}
