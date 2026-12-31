import { z } from 'zod';
import type { Answer } from '../../shared/answers.js';
import type { About, Interview } from '../../shared/company.js';
import type { Job } from '../../shared/jobs.js';
import type { Locale } from '../../shared/locales.js';
import { TRACKS } from '../../shared/practice.js';
import type { Profile } from '../../shared/profile.js';
import { fill } from './fill.js';
import { interviewValues, nameOf, today, type Asks } from './parts.js';

export const wordAnswer = z.object({
    text: z.string(),
    meaning: z.string(),
    example: z.string(),
    say_like: z.string()
});

const practiceQuestion = z.object({
    track: z.enum(TRACKS),
    text: z.string(),
    hint: z.string(),
    key_phrases: z.array(z.string()),
    sample: z.string(),
    seconds: z.number()
});

const practiceQuestions = z.object({ questions: z.array(practiceQuestion) });

export const PRACTICE_ANSWERS = {
    talk: practiceQuestions.extend({
        summary: z.string(),
        stages: z.array(z.object({
            name: z.string(),
            minutes: z.number(),
            about: z.string(),
            tracks: z.array(z.enum(TRACKS))
        }))
    }),
    work: practiceQuestions,
    tech: practiceQuestions,
    build: practiceQuestions,
    lines: z.object({
        ask: z.array(z.string()),
        press: z.array(z.object({ gap: z.string(), answer: z.string() })),
        words: z.array(wordAnswer),
        phrases: z.array(z.object({
            text: z.string(), meaning: z.string()
        }))
    })
} as const;

type Part = keyof typeof PRACTICE_ANSWERS;

export function practicePrompts(
    profile: Profile, job: Job, answers: Answer[], about: About | null,
    interview: Interview | null, locale: Locale
): { [part in Part]: Asks<typeof PRACTICE_ANSWERS[part]> } {
    const values = {
        ...interviewValues(profile, job, answers, about, interview, locale),
        today: today(),
        tracks: TRACKS.join(', '),
        say_like: 'say_like'
    };
    const ask = <P extends Part>(part: P) => ({
        event: 'PracticePack' as const,
        task: `practice ${part}, ${nameOf(job)}`,
        schema: PRACTICE_ANSWERS[part],
        prompt: fill(`practice/${part}`, values)
    });
    return {
        talk: ask('talk'),
        work: ask('work'),
        tech: ask('tech'),
        build: ask('build'),
        lines: ask('lines')
    };
}
