import { z } from 'zod';
import { getJson, pause, unique, valid } from './http.js';
import { toDate, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

const API = 'https://www.getonbrd.com/api/v0/categories';
const CATEGORIES = ['programming', 'mobile-developer'];
const PER_PAGE = 100;
const PAGES = 3;

const job = z.object({
    id: z.string(),
    attributes: z.object({
        title: z.string(),
        description: z.string().nullish(),
        functions: z.string().nullish(),
        desirable: z.string().nullish(),
        remote_modality: z.string().nullish(),
        remote_zone: z.string().nullish(),
        countries: z.array(z.string()).nullish(),
        min_salary: z.number().nullish(),
        max_salary: z.number().nullish(),
        published_at: z.number().nullish(),
        company: z.object({
            data: z.object({
                attributes: z.object({ name: z.string() })
            })
        }).nullish()
    }),
    links: z.object({ public_url: z.string() })
});

export function parse(data: unknown): FoundJob[] {
    const { data: jobs } = z.object({ data: z.unknown() }).parse(data);
    return valid(job, jobs)
        // "remote_local" is remote inside one country, mostly Chile.
        .filter(found => found.attributes.remote_modality === 'fully_remote')
        .map(({ id, attributes: found, links }) => ({
            external_id: id,
            url: links.public_url,
            title: found.title.trim(),
            company: found.company?.data.attributes.name.trim() ?? '',
            location: ['Remote', found.remote_zone, ...found.countries ?? []]
                .filter(Boolean).join(', '),
            // The site asks companies for USD a month.
            salary: found.min_salary || found.max_salary
                ? `USD ${[found.min_salary, found.max_salary]
                    .filter(Boolean).join(' - ')} a month`
                : '',
            description: toText([
                found.description, found.functions, found.desirable
            ].filter(Boolean).join('\n')),
            posted_on: toDate(found.published_at)
        }));
}

export const getonbrd: Source = {
    id: 'getonbrd',
    label: 'Get on Board',
    url: 'https://www.getonbrd.com',
    async find(_profile, signal) {
        const jobs: FoundJob[] = [];
        for (const category of CATEGORIES) {
            for (let page = 1; page <= PAGES; page++) {
                const url = `${API}/${category}/jobs?per_page=${PER_PAGE}`
                    + `&page=${page}&expand=["company"]`;
                const found = z.object({ data: z.array(z.unknown()) })
                    .parse(await getJson(url, signal));
                jobs.push(...parse(found));
                if (found.data.length < PER_PAGE) {
                    break;
                }
                await pause(signal);
            }
        }
        return unique(jobs);
    }
};
