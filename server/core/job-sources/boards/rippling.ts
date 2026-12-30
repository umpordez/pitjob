import { z } from 'zod';
import { toText } from '../../web/text.js';
import { toDate, valid } from '../items.js';
import type { Board, FoundJob } from '../types.js';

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

export function parseRippling(data: unknown, slug: string): FoundJob[] {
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

export function fillRippling(data: unknown, job: FoundJob): FoundJob {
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

const api = (slug: string) =>
    `https://api.rippling.com/platform/api/ats/v1/board/${slug}/jobs`;

export const rippling: Board = {
    api,
    parse: parseRippling,
    detail: (slug, id) => `${api(slug)}/${id}`,
    fill: fillRippling
};
