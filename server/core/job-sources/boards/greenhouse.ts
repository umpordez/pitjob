import { z } from 'zod';
import { toText } from '#core/web/text.js';
import { writtenDay } from '#core/util.js';
import { toDate, valid } from '../items.js';
import type { FoundJob } from '../types.js';
import { CompanyBoard } from './base-board.js';

const greenhouseJob = z.object({
    id: z.number(),
    absolute_url: z.string(),
    title: z.string(),
    company_name: z.string().nullish(),
    location: z.object({ name: z.string().nullish() }).nullish(),
    content: z.string().nullish(),
    first_published: z.string().nullish(),
    application_deadline: z.string().nullish(),
    internal_job_id: z.number().nullish()
});

export class GreenhouseBoard extends CompanyBoard {
    readonly kind = 'greenhouse';

    protected listUrl(slug: string): string {
        return 'https://boards-api.greenhouse.io/v1/boards/'
            + `${slug}/jobs?content=true`;
    }

    parse(data: unknown, slug: string): FoundJob[] {
        const { jobs } = z.object({ jobs: z.unknown() }).parse(data);
        return valid(greenhouseJob, jobs).map(found => ({
            external_id: String(found.id),
            url: found.absolute_url,
            title: found.title.trim(),
            company: found.company_name?.trim() || slug,
            location: found.location?.name ?? '',
            salary: '',
            description: toText(toText(found.content ?? '')),
            posted_on: toDate(found.first_published),
            apply_by: writtenDay(found.application_deadline),
            ...found.internal_job_id === null && { pool: true }
        }));
    }
}
