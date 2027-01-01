import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { countryCode, countryName } from '#core/parser/country.js';
import { wordsOf } from '#shared/parser/clean.js';
import { pathOf } from '#shared/parser/links.js';
import { getJson } from '#core/crawler/http.js';
import { queries } from '../fits.js';
import { range, validIn, toDate, toSalary } from '../items.js';
import { toText } from '#core/crawler/text.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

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

export class Himalayas extends JobSite {
    readonly id = 'himalayas';
    readonly label = 'Himalayas';
    readonly url = 'https://himalayas.app';

    protected pageUrls(profile: Profile): string[] {
        const country = countryCode(profile.location);
        const where = country && `&country=${country}`;
        return queries(profile).flatMap(query => range(PAGES).map(at =>
            `${SEARCH}?sort=recent&page=${at + 1}`
                + `&q=${encodeURIComponent(query)}${where}`));
    }

    async findPosting(
        url: string, signal: AbortSignal
    ): Promise<FoundJob | null> {
        const [, company = '', , title = ''] = pathOf(url);
        const words = wordsOf(`${company} ${title}`.replaceAll('-', ' '));
        const found = this.parse(await getJson(
            `${SEARCH}?q=${encodeURIComponent(words.join(' '))}`, signal
        ));
        return found.find(job =>
            pathOf(job.url).join('/') === pathOf(url).join('/')) ?? null;
    }

    parse(data: unknown, profile?: Profile): FoundJob[] {
        const home = profile && countryName(profile.location);
        return validIn(job, data, 'jobs').map(found => {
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
}
