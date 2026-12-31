import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { valid, toDate } from '../items.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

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

export class GitHub extends JobSite {
    readonly id = 'github-br';
    readonly label = 'Vagas BR (GitHub)';
    readonly url = 'https://github.com/backend-br/vagas/issues';

    protected pageUrls(): string[] {
        return REPOS.map(repo => `https://api.github.com/repos/${repo}/issues`
            + '?state=open&per_page=100');
    }

    protected override async readAllPages(
        profile: Profile, signal: AbortSignal
    ): Promise<FoundJob[]> {
        const seen = new Set<string>();
        return (await super.readAllPages(profile, signal)).filter(job => {
            const key = `${job.title}|${job.company}`.toLowerCase();
            return !seen.has(key) && !!seen.add(key);
        });
    }

    parse(data: unknown): FoundJob[] {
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
}
