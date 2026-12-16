import { z } from 'zod';
import { getJson, pause, unique, valid } from './http.js';
import { toDate } from './text.js';
import type { FoundJob, Source } from './types.js';

// Brazilian communities post jobs as issues: "[Remoto] Role na Acme".
const REPOS = ['backend-br/vagas', 'frontendbr/vagas', 'react-brasil/vagas'];

const TITLE = /^(?:\[(?<place>[^\]]+)\]\s*)?(?<rest>.+)$/s;

const issue = z.object({
    html_url: z.string(),
    title: z.string(),
    body: z.string().nullish(),
    created_at: z.string(),
    labels: z.array(z.object({ name: z.string() })).default([]),
    // The same endpoint lists pull requests.
    pull_request: z.unknown().optional()
});

export function parse(data: unknown): FoundJob[] {
    return valid(issue, data)
        .filter(found => !found.pull_request)
        .map(found => {
            const { place, rest } = TITLE.exec(found.title.trim())?.groups
                ?? {};
            // "Role na Acme | PJ": the company is after the last "na".
            const [title, company] = (rest ?? found.title)
                .split('|')[0].split(/\s+(?:na|no|@)\s+(?!.*\s(?:na|no|@)\s)/);
            const labels = found.labels.map(label => label.name).join(', ');
            return {
                external_id: found.html_url,
                url: found.html_url,
                title: (title ?? found.title).trim(),
                company: (company ?? '').trim(),
                location: place ?? '',
                salary: '',
                description: [labels && `Labels: ${labels}`, found.body]
                    .filter(Boolean).join('\n\n').slice(0, 12_000),
                posted_on: toDate(found.created_at)
            };
        });
}

export const github: Source = {
    id: 'github-br',
    label: 'Vagas BR (GitHub)',
    url: 'https://github.com/backend-br/vagas/issues',
    async find(_profile, signal) {
        const jobs: FoundJob[] = [];
        for (const repo of REPOS) {
            jobs.push(...parse(await getJson(
                `https://api.github.com/repos/${repo}/issues`
                    + '?state=open&per_page=100',
                signal
            )));
            await pause(signal);
        }
        // The same job is often posted to the three of them.
        const seen = new Set<string>();
        return unique(jobs.filter(job => {
            const key = `${job.title}|${job.company}`.toLowerCase();
            return !seen.has(key) && !!seen.add(key);
        }));
    }
};
