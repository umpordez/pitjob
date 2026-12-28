import { z } from 'zod';
import { readBoard } from '../../../../shared/boards.js';
import type { Profile } from '../../../../shared/profile.js';
import { getJson } from '../../web/http.js';
import { pause, unique, valid, toDate, toSalary } from '../items.js';
import { toText } from '../../web/text.js';
import type { FoundJob, Source } from '../types.js';

const API = 'https://freehire.me/api/v1/agent/jobs/search';
const PAGES = 5;
const PER_PAGE = 100;

const SKILLS: [RegExp, string][] = [
    [/node/i, 'nodejs'], [/typescript/i, 'typescript'],
    [/react native/i, 'react-native'], [/^react(?:\.?js)?$/i, 'react'],
    [/c#|\.net/i, 'csharp'], [/python/i, 'python'], [/^go(?:lang)?$/i, 'go'],
    [/^java$/i, 'java'], [/ruby|rails/i, 'ruby'], [/php/i, 'php'],
    [/vue/i, 'vue'], [/angular/i, 'angular']
];

const job = z.object({
    public_slug: z.string(),
    title: z.string(),
    company: z.string().nullish(),
    location: z.string().nullish(),
    description: z.string().nullish(),
    apply_url: z.string(),
    source: z.string().nullish(),
    external_id: z.string().nullish(),
    regions: z.array(z.string()).nullish(),
    countries: z.array(z.string()).nullish(),
    posted_at: z.string().nullish(),
    closed_at: z.string().nullish(),
    enrichment: z.object({
        salary_min: z.number().nullish(),
        salary_max: z.number().nullish(),
        salary_currency: z.string().nullish(),
        salary_period: z.string().nullish(),
        employment_type: z.string().nullish()
    }).nullish()
});

const REGIONS: Record<string, string> = {
    latam: 'Latin America', global: 'Worldwide'
};

const NAMES = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });

function countryName(code: string): string {
    return /^[a-z]{2}$/i.test(code) ? NAMES.of(code.toUpperCase()) ?? '' : '';
}

function boardOf({ source, external_id }: z.infer<typeof job>): string {
    const [slug, id] = external_id?.split(':') ?? [];
    return (source && id && readBoard(`${source}:${slug}`)?.id) || '';
}

export function parse(data: unknown): FoundJob[] {
    const { data: jobs } = z.object({ data: z.unknown() }).parse(data);
    return valid(job, jobs).filter(found => !found.closed_at).map(found => {
        const more = found.enrichment;
        return {
            external_id: found.public_slug,
            url: found.apply_url,
            title: found.title.trim(),
            company: found.company?.trim() ?? '',
            location: [...new Set([
                'Remote', found.location,
                ...(found.countries ?? []).map(countryName),
                ...found.countries?.length
                    ? []
                    : (found.regions ?? []).map(one => REGIONS[one])
            ])].filter(Boolean).join(', '),
            salary: toSalary(
                more?.salary_min, more?.salary_max,
                more?.salary_currency, more?.salary_period
            ),
            description: [
                more?.employment_type && `Employment: ${more.employment_type}`,
                toText(found.description ?? '')
            ].filter(Boolean).join('\n\n').slice(0, 12_000),
            posted_on: toDate(found.posted_at),
            board: boardOf(found),
            via: found.source ?? ''
        };
    });
}

function search(profile: Profile): URLSearchParams {
    const skills = SKILLS
        .filter(([pattern]) => profile.skills.some(one => pattern.test(one)))
        .map(([, name]) => name);
    const isLatam = profile.known.regions.includes('latam');
    return new URLSearchParams({
        work_mode: 'remote',
        regions: isLatam ? 'latam,global' : 'global',
        category: 'fullstack,backend,frontend,mobile,software_engineering',
        ...skills.length && { skills: skills.join(',') },
        company_slug_exclude: 'jobgether',
        open_within_days: '14',
        sort: 'posted_at',
        description_format: 'text',
        limit: String(PER_PAGE)
    });
}

export const freehire: Source = {
    id: 'freehire',
    label: 'freehire (hundreds of boards)',
    url: 'https://freehire.me',
    async find(profile, signal) {
        const jobs: FoundJob[] = [];
        for (let page = 0; page < PAGES; page++) {
            const found = parse(await getJson(
                `${API}?${search(profile)}&offset=${page * PER_PAGE}`, signal
            ));
            jobs.push(...found);
            if (!found.length) {
                break;
            }
            await pause(signal);
        }
        return unique(jobs, PAGES * PER_PAGE);
    }
};
