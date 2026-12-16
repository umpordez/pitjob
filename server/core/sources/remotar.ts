import { z } from 'zod';
import { getJson, pause, unique, valid } from './http.js';
import { toDate, toSalary, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

// 13 is "Programação". 50 jobs a page, newest first.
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
            // "PJ", "CLT", "Sênior" are tags and not in the text.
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
        // Every job there is for people in Brazil.
        if (!/bra[sz]il/i.test(profile.location)) {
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
