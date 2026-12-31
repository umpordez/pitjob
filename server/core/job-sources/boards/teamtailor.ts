import { z } from 'zod';
import { toText } from '#core/web/text.js';
import { toDate, valid } from '../items.js';
import type { FoundJob } from '../types.js';
import { CompanyBoard } from './base-board.js';

const teamtailorJob = z.object({
    id: z.string(),
    title: z.string(),
    url: z.string(),
    date_published: z.string().nullish(),
    content_html: z.string().nullish(),
    _jobposting: z.object({
        jobLocationType: z.string().nullish(),
        employmentType: z.string().nullish(),
        hiringOrganization: z.object({ name: z.string().nullish() }).nullish(),
        jobLocation: z.array(z.object({
            address: z.object({
                addressLocality: z.string().nullish(),
                addressCountry: z.string().nullish()
            }).nullish()
        })).nullish()
    }).nullish()
});

export class TeamtailorBoard extends CompanyBoard {
    readonly kind = 'teamtailor';

    protected listUrl(slug: string): string {
        return `https://${slug}.teamtailor.com/jobs.json?per_page=100`;
    }

    parse(data: unknown, slug: string): FoundJob[] {
        const { title: company, items } = z.object({
            title: z.string().nullish(), items: z.unknown()
        }).parse(data);
        return valid(teamtailorJob, items).map(found => {
            const { _jobposting: posting } = found;
            return {
                external_id: found.id,
                url: found.url,
                title: found.title.trim(),
                company: posting?.hiringOrganization?.name?.trim()
                    || company?.trim() || slug,
                location: [...new Set([
                    posting?.jobLocationType === 'TELECOMMUTE' && 'Remote',
                    ...(posting?.jobLocation ?? []).flatMap(({ address }) =>
                        [address?.addressLocality, address?.addressCountry])
                ])].filter(Boolean).join(', '),
                salary: '',
                description: toText(found.content_html ?? ''),
                posted_on: toDate(found.date_published)
            };
        });
    }
}
