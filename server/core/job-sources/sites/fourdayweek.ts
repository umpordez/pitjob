import { z } from 'zod';
import { countryName } from '../../../../shared/country.js';
import { getJson } from '../../web/http.js';
import { pause, unique, valid, toDate, toSalary } from '../items.js';
import { toText } from '../../web/text.js';
import type { FoundJob, Source } from '../types.js';

const API = 'https://4dayweek.io/api/v2/jobs';
const PER_PAGE = 100;
const PAGES = 3;
const CENTS = 100;

const job = z.object({
    id: z.string(),
    title: z.string(),
    url: z.string(),
    description: z.string().nullish(),
    locations: z.array(z.object({
        country: z.string().nullish(),
        work_arrangement: z.string().nullish()
    })).nullish(),
    salary_min: z.number().nullish(),
    salary_max: z.number().nullish(),
    salary_currency: z.string().nullish(),
    salary_period: z.string().nullish(),
    posted_at: z.string().nullish(),
    company: z.object({
        name: z.string().nullish(), website: z.string().nullish()
    }).nullish()
});

const inUnits = (cents: number | null | undefined) =>
    cents && Math.round(cents / CENTS);

export function parse(data: unknown): FoundJob[] {
    const { data: jobs } = z.object({ data: z.unknown() }).parse(data);
    return valid(job, jobs).map(found => ({
        external_id: found.id,
        url: found.url,
        title: found.title.trim(),
        company: found.company?.name?.trim() ?? '',
        company_site: found.company?.website ?? '',
        location: [...new Set([
            'Remote',
            ...(found.locations ?? [])
                .filter(place => place.work_arrangement === 'remote')
                .map(place => place.country)
        ])].filter(Boolean).join(', '),
        salary: toSalary(
            inUnits(found.salary_min), inUnits(found.salary_max),
            found.salary_currency, found.salary_period
        ),
        description: toText(found.description ?? ''),
        posted_on: toDate(found.posted_at)
    }));
}

export const fourdayweek: Source = {
    id: 'fourdayweek',
    label: '4 Day Week',
    url: 'https://4dayweek.io',
    async find(profile, signal) {
        const country = countryName(profile.location);
        const search = new URLSearchParams({
            category: 'engineering',
            work_arrangement: 'remote',
            posted_after: '45',
            limit: String(PER_PAGE),
            ...country && { country }
        });
        const jobs: FoundJob[] = [];
        for (let page = 1; page <= PAGES; page++) {
            const found = parse(
                await getJson(`${API}?${search}&page=${page}`, signal)
            );
            jobs.push(...found);
            if (found.length < PER_PAGE) {
                break;
            }
            await pause(signal, 1000);
        }
        return unique(jobs);
    }
};
