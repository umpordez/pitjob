import { z } from 'zod';
import type { About } from '../../shared/company.js';
import { HIRERS } from '../../shared/facts.js';
import type { Job } from '../../shared/jobs.js';
import type { Locale } from '../../shared/locales.js';
import { fill } from './fill.js';
import { languageOf, nameOf, postingText, type Asks } from './parts.js';

const about = z.object({
    site: z.string(),
    what: z.string(),
    size: z.string(),
    founded: z.string(),
    base: z.string(),
    money: z.string(),
    hiring: z.string(),
    reviews: z.string(),
    watch: z.string(),
    links: z.array(z.string())
}) satisfies z.ZodType<About>;

const aboutAnswer = about.extend({
    hirer: z.enum(HIRERS),
    client: z.string(),
    client_how: z.enum(['said', 'found', 'unknown']),
    client_why: z.string()
});

export function aboutPrompt(
    job: Job, from: string, locale: Locale
): Asks<typeof aboutAnswer> {
    return {
        event: 'CompanyResearch',
        task: `about the company, ${nameOf(job)}`,
        schema: aboutAnswer,
        web: true,
        prompt: fill('about', {
            from,
            posting: postingText(job, 8000),
            site: job.company_site || 'not known',
            language: languageOf(locale)
        })
    };
}
