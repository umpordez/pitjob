import { z } from 'zod';
import { fill } from './fill.js';
import { sealed, type Asks } from './parts.js';

const pageAnswer = z.object({
    is_job: z.boolean(),
    is_open: z.boolean(),
    title: z.string(),
    company: z.string(),
    location: z.string(),
    salary: z.string(),
    description: z.string(),
    posted_on: z.string()
});

export function pagePrompt(
    url: string, text: string
): Asks<typeof pageAnswer> {
    return {
        event: 'PostingRead',
        task: 'read a posting',
        schema: pageAnswer,
        web: !text,
        prompt: fill('page', { url, page: sealed(text) })
    };
}
