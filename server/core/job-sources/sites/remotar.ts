import { z } from 'zod';
import { livesInBrazil } from '../fits.js';
import { getJson } from '../../web/http.js';
import { pause, unique, valid, toDate, toSalary } from '../items.js';
import { toText } from '../../web/text.js';
import type { FoundJob, Source } from '../types.js';

const API = 'https://api.remotar.com.br/jobs?categoryId=13';
const PAGES = 4;

const job = z.object({
    id: z.number(),
    title: z.string(),
    subtitle: z.string().nullish(),
    description: z.string().nullish(),
    type: z.string().nullish(),
    externalLink: z.string().nullish(),
    createdAt: z.string().nullish(),
    companyDisplayName: z.string().nullish(),
    company: z.object({ name: z.string() }).nullish(),
    jobSalary: z.object({
        from: z.number().nullish(),
        to: z.number().nullish(),
        currency: z.string().nullish()
    }).nullish(),
    jobRequirements: z.array(z.object({
        description: z.string().nullish()
    })).nullish(),
    jobTags: z.array(z.object({
        tag: z.object({ name: z.string() }).nullish()
    })).nullish()
});

export function parse(data: unknown): FoundJob[] {
    const { data: jobs } = z.object({ data: z.unknown() }).parse(data);
    return valid(job, jobs)
        .filter(found => found.type === 'remote')
        .map(found => {
            const pay = found.jobSalary;
            const tags = (found.jobTags ?? [])
                .flatMap(({ tag }) => tag?.name ?? []).join(', ');
            return {
                external_id: String(found.id),
                url: found.externalLink
                    || `https://remotar.com.br/job/${found.id}`,
                title: found.title.trim(),
                company: (found.companyDisplayName
                    || found.company?.name || '').trim(),
                location: 'Remote, Brazil',
                salary: toSalary(pay?.from, pay?.to, pay?.currency, 'month'),
                description: [
                    tags && `Tags: ${tags}`,
                    found.subtitle,
                    toText(found.description ?? ''),
                    ...(found.jobRequirements ?? []).map(one =>
                        toText(one.description ?? ''))
                ].filter(Boolean).join('\n\n').slice(0, 12_000),
                posted_on: toDate(found.createdAt)
            };
        });
}

export const remotar: Source = {
    id: 'remotar',
    label: 'Remotar (Brazil)',
    url: 'https://remotar.com.br',
    async find(profile, signal) {
        if (!livesInBrazil(profile)) {
            return [];
        }
        const jobs: FoundJob[] = [];
        for (let page = 1; page <= PAGES; page++) {
            jobs.push(...parse(await getJson(`${API}&page=${page}`, signal)));
            await pause(signal);
        }
        return unique(jobs);
    }
};
