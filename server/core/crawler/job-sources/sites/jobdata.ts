import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { boardOfLink } from '../boards/board-of-link.js';
import type { Region } from '#shared/facts.js';
import { getJson } from '#core/crawler/http.js';
import { pause, validIn, toDate, toSalary } from '../items.js';
import { toText } from '#core/crawler/text.js';
import type { FoundJob, Source } from '../types.js';

const API = 'https://jobdataapi.com/api/jobs/';
const TITLES = [
    'software engineer', 'full stack', 'backend', 'developer', 'desenvolvedor'
];
const PLACES: Partial<Record<Region, string>> = {
    latam: '6', brazil: '6', europe: '3', us: '5', canada: '5'
};

const REMOTE_START = 'Remote, ';

const job = z.object({
    id: z.number(),
    title: z.string(),
    company: z.object({
        name: z.string(),
        website_url: z.string().nullish()
    }),
    location: z.string().nullish(),
    published: z.string().nullish(),
    description: z.string().nullish(),
    application_url: z.string(),
    salary_min: z.coerce.number().nullish(),
    salary_max: z.coerce.number().nullish(),
    salary_currency: z.string().nullish()
});

export function onePerRole(jobs: FoundJob[]): FoundJob[] {
    const roles = new Map<string, FoundJob>();
    for (const found of jobs) {
        const key = `${found.title}|${found.company}`.toLowerCase();
        const same = roles.get(key);
        if (!same) {
            roles.set(key, { ...found });
            continue;
        }
        const place = found.location.slice(REMOTE_START.length);
        if (!same.location.includes(place)) {
            same.location += `; ${place}`;
        }
    }
    return [...roles.values()];
}

export class JobData implements Source {
    readonly id = 'jobdata';
    readonly label = 'jobdata (career pages of companies)';
    readonly url = 'https://jobdataapi.com';

    async find(
        { known }: Profile, signal: AbortSignal
    ): Promise<FoundJob[]> {
        const region = known.regions.map(one => PLACES[one]).find(Boolean);
        const jobs: FoundJob[] = [];
        for (const title of TITLES) {
            const search = new URLSearchParams({
                has_remote: 'true', max_age: '7', title,
                ...region && { region_id: region }
            });
            try {
                jobs.push(...this.parse(await getJson(`${API}?${search}`, signal)));
            } catch (err) {
                if (!jobs.length) {
                    throw err;
                }
                console.warn(`[jobdata] ${title} was not read`, err);
                break;
            }
            await pause(signal);
        }
        return onePerRole(jobs);
    }

    parse(data: unknown): FoundJob[] {
        return validIn(job, data, 'results').map(found => ({
            external_id: String(found.id),
            url: found.application_url,
            title: found.title.trim(),
            company: found.company.name.trim(),
            company_site: found.company.website_url ?? '',
            location: ['Remote', found.location].filter(Boolean).join(', '),
            salary: toSalary(
                found.salary_min, found.salary_max, found.salary_currency
            ),
            description: toText(found.description ?? ''),
            posted_on: toDate(found.published),
            board: boardOfLink(found.application_url)?.id ?? ''
        }));
    }
}
