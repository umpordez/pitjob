import { z } from 'zod';
import type { Profile } from '../../shared/profile.js';
import { fill } from './fill.js';
import { profileValues, today, type Asks } from './parts.js';

const searchAnswer = z.object({
    jobs: z.array(z.object({
        title: z.string(),
        company: z.string(),
        url: z.string(),
        location: z.string(),
        salary: z.string(),
        description: z.string(),
        posted_on: z.string()
    })),
    boards: z.array(z.string()),
    queries: z.array(z.string())
});
export function searchPrompt(
    profile: Profile, angle: string, known: string[]
): Asks<typeof searchAnswer> {
    return {
        event: 'JobWebSearch',
        task: 'search the web',
        schema: searchAnswer,
        web: true,
        effort: 'high',
        prompt: fill('search', {
            ...profileValues(profile),
            today: today(),
            angle,
            known: known.join('\n') || '(none yet)'
        })
    };
}
