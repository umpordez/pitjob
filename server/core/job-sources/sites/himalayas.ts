import { z } from 'zod';
import { countryCode, countryName } from '../../../../shared/country.js';
import { queries } from '../fits.js';
import { getJson } from '../../web/http.js';
import { pause, unique, valid, toDate, toSalary } from '../items.js';
import { toText } from '../../web/text.js';
import type { FoundJob, Source } from '../types.js';

const SEARCH = 'https://himalayas.app/jobs/api/search';
const PAGES = 2;

const job = z.object({
    guid: z.string(),
    title: z.string(),
    companyName: z.string(),
    applicationLink: z.string().nullish(),
    locationRestrictions: z.array(z.string()).nullish(),
    minSalary: z.number().nullish(),
    maxSalary: z.number().nullish(),
    currency: z.string().nullish(),
    salaryPeriod: z.string().nullish(),
    description: z.string().nullish(),
    pubDate: z.number().nullish()
});

export function parse(data: unknown, home = ''): FoundJob[] {
    const { jobs } = z.object({ jobs: z.unknown() }).parse(data);
    return valid(job, jobs).map(found => {
        const countries = [...found.locationRestrictions ?? []]
            .sort((a, b) => Number(b === home) - Number(a === home));
        return {
            external_id: found.guid,
            url: found.guid,
            title: found.title.trim(),
            company: found.companyName.trim(),
            location: countries.length > 12
                ? `${countries.slice(0, 12).join(', ')}…`
                : countries.join(', ') || 'Worldwide',
            salary: toSalary(
                found.minSalary, found.maxSalary,
                found.currency, found.salaryPeriod
            ),
            description: toText(found.description ?? ''),
            posted_on: toDate(found.pubDate)
        };
    });
}

export const himalayas: Source = {
    id: 'himalayas',
    label: 'Himalayas',
    url: 'https://himalayas.app',
    async find(profile, signal) {
        const country = countryCode(profile.location);
        const where = country && `&country=${country}`;
        const home = countryName(profile.location);
        const jobs: FoundJob[] = [];
        for (const query of queries(profile)) {
            for (let page = 1; page <= PAGES; page++) {
                const url = `${SEARCH}?sort=recent&page=${page}`
                    + `&q=${encodeURIComponent(query)}${where}`;
                jobs.push(...parse(await getJson(url, signal), home));
                await pause(signal);
            }
        }
        return unique(jobs);
    }
};
