import { z } from 'zod';
import { range, valid, toDate, toSalary } from '../items.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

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

export class Braintrust extends JobSite {
    readonly id = 'braintrust';
    readonly label = 'Braintrust';
    readonly url = 'https://app.usebraintrust.com/jobs';

    protected pageUrls(): string[] {
        return range(PAGES).map(at => `${API}&page=${at + 1}`);
    }

    protected override isLastPage(_found: FoundJob[], data: unknown): boolean {
        return !page.parse(data).next;
    }

    parse(data: unknown): FoundJob[] {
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
}
