import { z } from 'zod';
import { AREA_NAMES } from '#shared/posting/facts.js';
import { fill } from './fill.js';
import type { Asks } from './parts.js';

const guessAnswer = z.object({
    name: z.string(),
    headline: z.string(),
    location: z.string(),
    titles: z.array(z.string()),
    skills: z.array(z.string()),
    terms: z.array(z.string()),
    wants: z.string(),
    avoid: z.string(),
    cases: z.array(z.object({
        area: z.string(), title: z.string(), text: z.string()
    })),
    answers: z.array(z.object({ question: z.string(), answer: z.string() }))
});
export function guessPrompt(resume: string): Asks<typeof guessAnswer> {
    return {
        event: 'ProfileGuess',
        task: 'profile from the resume',
        schema: guessAnswer,
        prompt: fill('guess', { resume, areas: AREA_NAMES.join(', ') })
    };
}
