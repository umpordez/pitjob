import { z } from 'zod';
import type { Job } from '../../shared/jobs.js';
import type { Locale } from '../../shared/locales.js';
import { fill } from './fill.js';
import { languageOf, nameOf, postingText, type Asks } from './parts.js';

export const tldr = z.object({ company: z.string(), work: z.string() });

const tldrAnswer = tldr.extend({ name: z.string(), client: z.string() });

export function tldrPrompt(
    job: Job, locale: Locale
): Asks<typeof tldrAnswer> {
    return {
        event: 'JobTldr',
        task: `tldr, ${nameOf(job)}`,
        schema: tldrAnswer,
        effort: 'low',
        prompt: fill('tldr', {
            posting: postingText(job, 8000), language: languageOf(locale)
        })
    };
}
