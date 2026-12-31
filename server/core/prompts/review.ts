import { z } from 'zod';
import type { Profile } from '../../shared/profile.js';
import { SEVERITIES, type Reviewer } from '../../shared/review.js';
import type { Tell } from '../../shared/tells.js';
import { fill } from './fill.js';
import { factsOf, listOf, type Asks } from './parts.js';

const reviewAnswer = z.object({
    score: z.number(),
    summary: z.string(),
    findings: z.array(z.object({
        severity: z.enum(SEVERITIES),
        quote: z.string(),
        problem: z.string(),
        fix: z.string()
    }))
});
export function reviewPrompt(
    reviewer: Reviewer, profile: Profile, resume: string, tells: Tell[]
): Asks<typeof reviewAnswer> {
    const target = factsOf([
        ['They look for', profile.titles.join(', ')],
        ['They live in', profile.location],
        ['What a good job looks like to them', profile.wants]
    ]);
    const hits = tells.slice(0, 40).map(tell =>
        `"${tell.quote.trim()}" in: ${tell.line.slice(0, 160)}`);
    return {
        event: 'ResumeReview',
        task: `review the resume, ${reviewer}`,
        schema: reviewAnswer,
        prompt: fill('review/index', {
            reviewer: fill(`review/${reviewer}`),
            target: target
                || 'Not given: judge it for the role the resume aims at.',
            resume,
            hits: reviewer === 'editor' ? listOf(hits) : ''
        })
    };
}
