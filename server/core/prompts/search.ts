import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { fill } from './fill.js';
import { profileValues, today, type Asks } from './parts.js';

export const foundOnWeb = z.object({
    jobs: z.array(z.object({
        title: z.string(),
        company: z.string(),
        url: z.string(),
        location: z.string(),
        salary: z.string(),
        description: z.string(),
        posted_on: z.string()
    }))
});

export function searchPrompt(
    profile: Profile, angle: string, known: string[]
): Asks<typeof foundOnWeb> {
    return {
        event: 'JobWebSearch',
        task: 'search the web',
        schema: foundOnWeb,
        web: true,
        prompt: fill('search', {
            ...profileValues(profile),
            today: today(),
            angle,
            known: known.join('\n') || '(none yet)'
        })
    };
}
