import { z } from 'zod';
import { toText } from '#core/web/text.js';
import { toDate, valid } from '../items.js';
import type { FoundJob } from '../types.js';
import { BoardWithPages } from './base-board.js';

const ripplingJob = z.object({
    uuid: z.string(),
    name: z.string(),
    url: z.string(),
    workLocation: z.object({ label: z.string() }).nullish()
});

const ripplingDetail = z.object({
    description: z.object({
        company: z.string().nullish(), role: z.string().nullish()
    }).nullish(),
    employmentType: z.object({ id: z.string().nullish() }).nullish(),
    createdOn: z.string().nullish()
});

const api = (slug: string) =>
    `https://api.rippling.com/platform/api/ats/v1/board/${slug}/jobs`;

export class RipplingBoard extends BoardWithPages {
    readonly kind = 'rippling';

    protected listUrl(slug: string): string {
        return api(slug);
    }

    protected jobUrl(slug: string, id: string): string {
        return `${api(slug)}/${id}`;
    }

    parse(data: unknown, slug: string): FoundJob[] {
        const jobs = new Map<string, FoundJob>();
        for (const found of valid(ripplingJob, data)) {
            const place = found.workLocation?.label ?? '';
            const known = jobs.get(found.uuid);
            if (known) {
                known.location = [known.location, place]
                    .filter(Boolean).join(', ');
                continue;
            }
            jobs.set(found.uuid, {
                external_id: found.uuid,
                url: found.url,
                title: found.name.trim(),
                company: slug.replace(/-careers$/i, '').replace(/-/g, ' '),
                location: place,
                salary: '',
                description: '',
                posted_on: null
            });
        }
        return [...jobs.values()];
    }

    addDetails(data: unknown, job: FoundJob): FoundJob {
        const { description, employmentType, createdOn } =
            ripplingDetail.parse(data);
        return {
            ...job,
            posted_on: toDate(createdOn),
            description: [
                employmentType?.id && `Employment: ${employmentType.id}`,
                toText(description?.role ?? ''),
                toText(description?.company ?? '')
            ].filter(Boolean).join('\n\n').slice(0, 12_000)
        };
    }
}
