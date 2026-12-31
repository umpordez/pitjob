import { z } from 'zod';
import { ROLE_WORDS } from '#shared/parser/words/roles.js';
import type { Profile } from '#shared/profile.js';
import { Phrases, PlainText } from '#shared/parser/phrases.js';
import { valid, toDate } from '../items.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

const REPOS = [
    'backend-br/vagas', 'frontendbr/vagas', 'react-brasil/vagas',
    'DevOps-Brasil/Vagas', 'datascience-br/vagas', 'pydevbr/vagas'
];

const ROLES = new Phrases([
    ...ROLE_WORDS, 'devops', 'sre', 'especialista', 'analista', 'arquiteto',
    'arquiteta'
]);
const BEFORE_COMPANY = [' na ', ' no ', ' @ '];

const issue = z.object({
    html_url: z.string(),
    title: z.string(),
    body: z.string().nullish(),
    created_at: z.string(),
    labels: z.array(z.object({ name: z.string() })).default([]),
    pull_request: z.unknown().optional()
});

function splitPlace(text: string): { place: string; rest: string } {
    const end = text.startsWith('[') ? text.indexOf(']') : -1;
    return end > 1 && end < text.length - 1
        ? { place: text.slice(1, end), rest: text.slice(end + 1).trim() }
        : { place: '', rest: text };
}

function splitCompany(text: string): [string, string] {
    const [at, mark] = BEFORE_COMPANY
        .map(one => [text.lastIndexOf(one), one] as const)
        .reduce((last, one) => one[0] > last[0] ? one : last);
    return at > 0
        ? [text.slice(0, at), text.slice(at + mark.length)]
        : [text, ''];
}

function readTitle(
    text: string
): Pick<FoundJob, 'title' | 'company' | 'location'> {
    const { place, rest } = splitPlace(text);
    const [employer = '', ...where] = rest.split(' - ');
    if (where.length && ROLES.areIn(new PlainText(place))) {
        return {
            title: place.trim(),
            company: employer.trim(),
            location: where.join(' - ').trim()
        };
    }
    const [head = ''] = rest.split('|');
    const [title, company] = splitCompany(head);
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
