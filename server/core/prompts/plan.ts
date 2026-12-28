import { z } from 'zod';
import type { Profile } from '../../../shared/profile.js';
import { fill } from './fill.js';
import { listOf, profileValues, today, type Asks } from './parts.js';

const planAnswer = z.object({ angles: z.array(z.string()) });

export function planPrompt(
    profile: Profile, count: number, covered: string[]
): Asks<typeof planAnswer> {
    return {
        schema: planAnswer,
        prompt: fill('plan', {
            ...profileValues(profile),
            today: today(),
            count,
            covered: listOf(covered.map(angle => angle.split('\n')[0] ?? ''))
        })
    };
}

const BOARDS = {
    Greenhouse: 'site:boards.greenhouse.io OR site:job-boards.greenhouse.io',
    Lever: 'site:jobs.lever.co',
    Ashby: 'site:jobs.ashbyhq.com',
    'Workable and others': 'site:apply.workable.com OR '
        + 'site:jobs.smartrecruiters.com OR site:*.recruitee.com'
};

export function fixedAngles(profile: Profile): string[] {
    const titles = profile.titles.slice(0, 3).map(title => `"${title}"`);
    const [city = ''] = profile.location.split(',');
    const place = city.trim() || 'remote';
    const boards = Object.entries(BOARDS).map(([name, filter]) =>
        fill('search-angles/board', {
            name,
            filter,
            queries: titles.map(title => `${filter} ${title} "${place}"`)
                .join(' | ')
        }));
    return [...boards, fill('search-angles/linkedin', {
        place,
        title: titles[0] ?? 'developer',
        queries: titles.map(title =>
            `site:linkedin.com/jobs ${title} remote "${place}"`).join(' | ')
    })];
}
