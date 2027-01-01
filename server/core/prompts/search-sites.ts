import type { Profile } from '#shared/profile.js';
import { isHostOf } from '#shared/parser/links.js';
import { fill } from './fill.js';
import { today, type Asks } from './parts.js';
import { foundOnWeb } from './search.js';

const SEARCHES = 30;

const SITES = [
    ['job-boards.greenhouse.io', 'jobs.lever.co', 'jobs.ashbyhq.com'],
    [
        'ats.rippling.com', 'jobs.gem.com', 'apply.workable.com',
        'jobs.workable.com', 'careers-page.com', 'jobs.smartrecruiters.com',
        'jobs.jobvite.com'
    ],
    [
        'breezy.hr', 'recruitee.com', 'teamtailor.com', 'zohorecruit.com',
        'applytojob.com', 'pinpointhq.com', 'bamboohr.com',
        'hire.trakstar.com'
    ],
    [
        'himalayas.app', 'builtin.com', 'arc.dev', 'wellfound.com',
        'ycombinator.com', 'remote.com', 'jobgether.com'
    ],
    ['linkedin.com']
];

export function groupSites(good: string[], local: string[]): string[][] {
    const others = (sites: string[], known: string[]) =>
        [...new Set(sites)].filter(site => !isHostOf(site, known));
    const fresh = others(good, SITES.flat());
    return [...SITES, fresh, others(local, [...SITES.flat(), ...fresh])]
        .filter(sites => sites.length);
}

export function pairSearches(sites: string[], queries: string[]): string[] {
    const count = Math.min(SEARCHES, sites.length * queries.length);
    return Array.from({ length: count }, (_, at) => {
        const round = Math.floor(at / sites.length);
        const site = at % sites.length;
        return `${sites[site]}: ${queries[(round + site) % queries.length]}`;
    });
}

export function searchSitesPrompt(
    profile: Profile, sites: string[], queries: string[]
): Asks<typeof foundOnWeb> {
    return {
        event: 'JobWebSearch',
        task: `search ${sites[0]} and others like it`,
        schema: foundOnWeb,
        web: true,
        searchOnly: true,
        effort: 'low',
        prompt: fill('search-sites', {
            today: today(),
            titles: profile.titles.join(', '),
            location: profile.location,
            searches: pairSearches(sites, queries).join('\n')
        })
    };
}
