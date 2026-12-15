import { z } from 'zod';
import { getJson, pause, unique, valid } from './http.js';
import { toDate, toSalary } from './text.js';
import type { FoundJob, Source } from './types.js';

const API = 'https://app.usebraintrust.com/api/jobs?page_size=50';
const PAGES = 4;

const job = z.object({
    id: z.number(),
    title: z.string(),
    employer: z.object({ name: z.string() }).nullish(),
    role: z.object({ name: z.string() }).nullish(),
    job_type: z.string().nullish(),
    budget_minimum_usd: z.coerce.number().nullish(),
    budget_maximum_usd: z.coerce.number().nullish(),
    payment_type: z.string().nullish(),
    contract_type: z.string().nullish(),
    expected_hours_per_week: z.number().nullish(),
    locations: z.array(z.object({
        location: z.string().nullish()
    })).nullish(),
    main_skills: z.array(z.object({ name: z.string() })).nullish(),
    created: z.string().nullish()
});

const page = z.object({ results: z.unknown(), next: z.unknown() });

export function parse(data: unknown): FoundJob[] {
    return valid(job, page.parse(data).results).map(found => ({
        external_id: String(found.id),
        url: `https://app.usebraintrust.com/jobs/${found.id}/`,
        title: found.title.trim(),
        company: found.employer?.name.trim() ?? '',
        location: ['Remote', ...(found.locations ?? [])
            .flatMap(one => one.location ?? [])].join(', '),
        salary: toSalary(
            found.budget_minimum_usd, found.budget_maximum_usd, 'USD',
            found.payment_type === 'hourly' ? 'hour' : 'year'
        ),
        // The list has no text: these fields are what it says.
        description: [
            'Posted on Braintrust, a talent marketplace.',
            found.role && `Role: ${found.role.name}`,
            found.job_type === 'freelance'
                ? 'Contractor (freelance)'
                : 'Direct hire',
            found.contract_type && `Length: ${found.contract_type} term`,
            found.expected_hours_per_week
                && `Hours a week: ${found.expected_hours_per_week}`,
            found.main_skills?.length && 'Skills: '
                + found.main_skills.map(skill => skill.name).join(', ')
        ].filter(Boolean).join('\n'),
        posted_on: toDate(found.created)
    }));
}

export const braintrust: Source = {
    id: 'braintrust',
    label: 'Braintrust',
    url: 'https://app.usebraintrust.com/jobs',
    async find(_profile, signal) {
        const jobs: FoundJob[] = [];
        for (let at = 1; at <= PAGES; at++) {
            const data = await getJson(`${API}&page=${at}`, signal);
            jobs.push(...parse(data));
            if (!page.parse(data).next) {
                break;
            }
            await pause(signal);
        }
        return unique(jobs);
    }
};
