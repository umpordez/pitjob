import { z } from 'zod';
import { getJson, pause, unique, valid } from './http.js';
import { toDate, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

// `country` leaves only jobs a person there can take, the ones open
// to the whole world too. No key; they ask for a link to their page.
const API = 'https://remotejobs.org/api/v1/jobs?category=programming';
const PER_PAGE = 50;
const PAGES = 6;

const job = z.object({
    id: z.string(),
    title: z.string(),
    url: z.string(),
    company: z.object({ name: z.string().nullish() }).nullish(),
    location: z.string().nullish(),
    salary_text: z.string().nullish(),
    type: z.string().nullish(),
    description: z.string().nullish(),
    posted_at: z.string().nullish()
});

export function parse(data: unknown): FoundJob[] {
    const { data: jobs } = z.object({ data: z.unknown() }).parse(data);
    return valid(job, jobs).map(found => ({
        external_id: found.id,
        url: found.url,
        // Names come with entities: "Ci&amp;t".
        title: toText(found.title),
        company: toText(found.company?.name ?? ''),
        location: ['Remote', found.location?.trim()]
            .filter(Boolean).join(', '),
        salary: found.salary_text ?? '',
        description: [
            found.type && `Employment: ${found.type}`,
            toText(found.description ?? '')
        ].filter(Boolean).join('\n\n'),
        posted_on: toDate(found.posted_at)
    }));
}

const NAMES = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

/** "Brazil, UTC-3" → "BR", or '' when it starts with no country. */
export function countryCode(location: string): string {
    const name = location.split(',')[0].trim().toLowerCase();
    return LETTERS.flatMap(a => LETTERS.map(b => a + b)).find(code =>
        NAMES.of(code)?.toLowerCase() === name) ?? '';
}

export const remotejobs: Source = {
    id: 'remotejobs',
    label: 'RemoteJobs.org',
    url: 'https://remotejobs.org',
    async find(profile, signal) {
        const country = countryCode(profile.location);
        const where = country && `&country=${country}`;
        const jobs: FoundJob[] = [];
        for (let page = 0; page < PAGES; page++) {
            const found = parse(await getJson(
                `${API}${where}&limit=${PER_PAGE}&offset=${page * PER_PAGE}`,
                signal
            ));
            jobs.push(...found);
            if (found.length < PER_PAGE) {
                break;
            }
            await pause(signal, 1000);
        }
        return unique(jobs);
    }
};
