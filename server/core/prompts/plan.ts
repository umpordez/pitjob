import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { fill } from './fill.js';
import { listOf, profileValues, today, type Asks } from './parts.js';

const planAnswer = z.object({
    queries: z.array(z.string()),
    sites: z.array(z.string()),
    angles: z.array(z.string())
});

export function planPrompt(
    profile: Profile, count: number, results: string[]
): Asks<typeof planAnswer> {
    return {
        event: 'WebSearchPlan',
        task: 'plan the web search',
        schema: planAnswer,
        prompt: fill('plan', {
            ...profileValues(profile),
            today: today(),
            count,
            results: listOf(results) || '(none yet)'
        })
    };
}
