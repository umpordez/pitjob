import { z } from 'zod';
import { CONTRACTS, HIRERS, SENIORITIES } from '../../shared/facts.js';
import { ELIGIBLE, HAS, REMOTE, type Job } from '../../shared/jobs.js';
import type { Locale } from '../../shared/locales.js';
import type { Profile } from '../../shared/profile.js';
import { fill } from './fill.js';
import {
    languageOf, postingText, profileValues, today, type Asks
} from './parts.js';
import { tldr } from './tldr.js';

const rating = z.number();

const scoreAnswer = z.object({
    jobs: z.array(z.object({
        n: z.number(),
        company: z.string(),
        location: z.string(),
        remote: z.enum(REMOTE),
        salary: z.string(),
        contract: z.enum([...CONTRACTS, 'unclear']),
        seniority: z.enum([...SENIORITIES, 'unclear']),
        hirer: z.enum(HIRERS),
        client: z.string(),
        requirements: z.array(z.object({
            text: z.string(), has: z.enum(HAS)
        })),
        how_to_apply: z.string(),
        eligible: z.enum(ELIGIBLE),
        eligible_quote: z.string(),
        elsewhere: z.boolean(),
        stack: rating,
        role: rating,
        level: rating,
        terms: rating,
        tldr,
        summary: z.string(),
        pros: z.array(z.string()),
        cons: z.array(z.string()),
        tags: z.array(z.string())
    }))
});
export interface Taste {
    liked: string[];
    dismissed: string[];
}

export function scorePrompt(
    profile: Profile, jobs: Job[], { liked, dismissed }: Taste, locale: Locale
): Asks<typeof scoreAnswer> {
    const postings = jobs.map((job, at) =>
        `<posting n="${at + 1}">\n${postingText(job, 8000)}\n</posting>`);
    return {
        event: 'JobScore',
        task: `score ${jobs.length} jobs`,
        schema: scoreAnswer,
        effort: 'low',
        prompt: fill('score', {
            ...profileValues(profile),
            today: today(),
            taste: liked.length + dismissed.length,
            liked: liked.join('\n') || '(none yet)',
            dismissed: dismissed.join('\n') || '(none yet)',
            postings: postings.join('\n\n'),
            language: languageOf(locale)
        })
    };
}
