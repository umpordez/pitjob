import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { countryName } from '#shared/posting/country.js';
import { range, valid, toDate, toSalary } from '../items.js';
import { toText } from '#core/web/text.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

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

export class FourDayWeek extends JobSite {
    readonly id = 'fourdayweek';
    readonly label = '4 Day Week';
    readonly url = 'https://4dayweek.io';

    protected override readonly pauseBetweenPages = 1000;

    protected pageUrls(profile: Profile): string[] {
        const country = countryName(profile.location);
        const search = new URLSearchParams({
            category: 'engineering',
            work_arrangement: 'remote',
            posted_after: '45',
            limit: String(PER_PAGE),
            ...country && { country }
        });
        return range(PAGES).map(at => `${API}?${search}&page=${at + 1}`);
    }

    protected override isLastPage(found: FoundJob[]): boolean {
        return found.length < PER_PAGE;
    }

    parse(data: unknown): FoundJob[] {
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
}
