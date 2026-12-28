import { z } from 'zod';
import { getJson } from '../../web/http.js';
import { pause, unique, valid, toDate } from '../items.js';
import type { FoundJob, Source } from '../types.js';

const REPOS = [
    'backend-br/vagas', 'frontendbr/vagas', 'react-brasil/vagas',
    'DevOps-Brasil/Vagas', 'datascience-br/vagas', 'pydevbr/vagas'
];

const TITLE = /^(?:\[(?<place>[^\]]+)\]\s*)?(?<rest>.+)$/s;
const ROLE = new RegExp('\\b(?:dev|devops|sre|engineer|developer|tech lead|'
    + 'engenheir[oa]|desenvolvedora?|especialista|analista|arquitet[oa])\\b',
'i');
const EMPLOYER = /^(?<company>.+?)\s+-\s+(?<place>.+)$/s;

const issue = z.object({
    html_url: z.string(),
    title: z.string(),
    body: z.string().nullish(),
    created_at: z.string(),
    labels: z.array(z.object({ name: z.string() })).default([]),
    pull_request: z.unknown().optional()
});

function readTitle(
    text: string
): Pick<FoundJob, 'title' | 'company' | 'location'> {
    const { place = '', rest = text } = TITLE.exec(text)?.groups ?? {};
    const employer = ROLE.test(place) && EMPLOYER.exec(rest)?.groups;
    if (employer) {
        return {
            title: place.trim(),
            company: (employer.company ?? '').trim(),
            location: (employer.place ?? '').trim()
        };
    }
    const [head = ''] = rest.split('|');
    const [title = text, company = ''] = head
        .split(/\s+(?:na|no|@)\s+(?!.*\s(?:na|no|@)\s)/);
    return { title: title.trim(), company: company.trim(), location: place };
}

export function parse(data: unknown): FoundJob[] {
    return valid(issue, data)
        .filter(found => !found.pull_request)
        .map(found => {
            const labels = found.labels.map(label => label.name).join(', ');
            return {
                external_id: found.html_url,
                url: found.html_url,
                ...readTitle(found.title.trim()),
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
        const seen = new Set<string>();
        return unique(jobs.filter(job => {
            const key = `${job.title}|${job.company}`.toLowerCase();
            return !seen.has(key) && !!seen.add(key);
        }));
    }
};
