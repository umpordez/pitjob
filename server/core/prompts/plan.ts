import { z } from 'zod';
import type { Profile } from '../../shared/profile.js';
import { fill } from './fill.js';
import { listOf, profileValues, today, type Asks } from './parts.js';

const planAnswer = z.object({ angles: z.array(z.string()) });

export function planPrompt(
    profile: Profile, count: number, covered: string[]
): Asks<typeof planAnswer> {
    return {
        event: 'WebSearchPlan',
        task: 'plan the web search',
        schema: planAnswer,
        prompt: fill('plan', {
            ...profileValues(profile),
            today: today(),
            count,
            covered: listOf(covered.map(angle => angle.split('\n')[0] ?? ''))
        })
    };
}

const BOARDS = [
    {
        name: 'Greenhouse, Lever and Ashby',
        filter: 'site:job-boards.greenhouse.io OR site:jobs.lever.co OR '
            + 'site:jobs.ashbyhq.com'
    },
    {
        name: 'Workable, SmartRecruiters and others',
        filter: 'site:apply.workable.com OR site:jobs.smartrecruiters.com OR '
            + 'site:ats.rippling.com OR site:*.recruitee.com'
    }
];

export function fixedAngles(profile: Profile): string[] {
    const titles = profile.titles.slice(0, 3).map(title => `"${title}"`);
    const [title = 'developer'] = titles;
    const country = profile.location.split(',')
        .map(part => part.trim())
        .filter(part => part && !/^(?:utc|gmt|remote)/i.test(part)).at(-1);
    const place = country ?? 'remote';
    const inEach = (query: (title: string) => string): string =>
        titles.map(query).join(' | ');
    return [
        ...BOARDS.map(({ name, filter }) => fill('search-angles/board', {
            name,
            filter,
            queries: inEach(one => `(${filter}) ${one} "${place}"`)
        })),
        fill('search-angles/direct', {
            place,
            queries: [
                `companies hiring remote ${title} in ${place}`,
                `"we hire in" ${place} remote engineering careers`,
                `product company remote ${title} contractor ${place}`
            ].join(' | ')
        }),
        fill('search-angles/startups', {
            queries: inEach(one =>
                `site:ycombinator.com/companies ${one} remote "${place}"`)
                + ` | site:wellfound.com/jobs ${title} remote "${place}"`
        }),
        fill('search-angles/linkedin', {
            place,
            title,
            queries: inEach(one =>
                `site:linkedin.com/jobs ${one} remote "${place}"`)
        })
    ];
}
