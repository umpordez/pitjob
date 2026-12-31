import { z } from 'zod';
import type { Answer } from '#shared/answers.js';
import type { Job } from '#shared/jobs.js';
import type { Locale } from '#shared/locales.js';
import {
    TRAINING_CATEGORIES, TRAINING_LEVELS, TRAINING_PARTS, TRACKS, type Training,
    type TrainingInput
} from '#shared/sayk.js';
import type { Profile } from '#shared/profile.js';
import { fill, type Values } from './fill.js';
import {
    answersText, languageOf, postingText, profileValues, sealed, today,
    type Asks
} from './parts.js';
import { wordAnswer } from './sayk-interview.js';

export const trainingAnswer = z.object({
    title: z.string(),
    about: z.string(),
    questions: z.array(z.object({
        track: z.enum(TRACKS),
        level: z.enum(TRAINING_LEVELS),
        text: z.string(),
        hint: z.string(),
        key_phrases: z.array(z.string()),
        sample: z.string(),
        seconds: z.number()
    })),
    words: z.array(wordAnswer),
    phrases: z.array(z.object({
        category: z.enum(TRAINING_CATEGORIES),
        text: z.string(),
        meaning: z.string()
    })),
    sprint: z.array(z.object({
        frames: z.array(z.string()), slots: z.array(z.string())
    })),
    mistakes: z.array(z.object({
        wrong: z.string(), right: z.string(), why: z.string()
    })),
    sounds: z.array(z.object({
        word: z.string(), say_like: z.string(), ipa: z.string(),
        tip: z.string()
    }))
});

function valuesOf(
    profile: Profile, answers: Answer[], job: Job | null,
    { want, text, parts }: TrainingInput, locale: Locale
): Values {
    return {
        ...profileValues(profile, true),
        answers: answersText(answers),
        posting: job ? postingText(job, 10_000) : '',
        text: sealed(text),
        want: sealed(want) || 'what is above',
        parts: parts.join(', '),
        language: languageOf(locale)
    };
}

export function trainingPrompt(
    profile: Profile, answers: Answer[], job: Job | null,
    input: TrainingInput, locale: Locale
): Asks<typeof trainingAnswer> {
    return {
        event: 'PracticeSet',
        task: `practice set, ${input.parts.join(', ')}`,
        schema: trainingAnswer,
        prompt: fill('sayk-training/index', {
            ...valuesOf(profile, answers, job, input, locale),
            key_phrases: 'key_phrases',
            say_like: 'say_like'
        })
    };
}

export const TRAINING_EXAMPLE: Training = {
    kind: 'sayk',
    version: 2,
    id: 'payments-interview',
    title: 'Payments interview',
    about: 'Questions and lines for a payments team.',
    made_on: '2026-01-31',
    questions: [{
        track: 'technical',
        level: 'senior',
        text: 'How do you avoid charging a customer twice?',
        hint: 'The key first, then what happens on a timeout.',
        keyPhrases: ['idempotency key', 'retry', 'unique constraint'],
        sample: 'Every request carries an idempotency key that the client '
            + 'creates once. I save it with a unique constraint, so a retry '
            + 'finds the first result instead of charging again. If the '
            + 'provider times out, I ask for the status before I do '
            + 'anything else.',
        seconds: 90
    }],
    words: [{
        text: 'chargeback',
        meaning: 'When the bank takes a payment back for the customer.',
        example: 'We answer every chargeback within a week.',
        sayLike: 'CHARJ-bak'
    }],
    phrases: [{
        category: 'backend',
        text: 'Let me check the payment status first.',
        meaning: 'I look before I act.'
    }],
    sprint: [{
        frames: ['We need to handle {x}.', 'I worked on {x} last year.'],
        slots: ['refunds', 'chargebacks', 'failed payments']
    }],
    mistakes: [{
        wrong: 'do a payment',
        right: 'make a payment',
        why: 'In English a payment is made.'
    }],
    sounds: [{
        word: 'receipt',
        sayLike: 'ri-SEET',
        ipa: '/rɪˈsiːt/',
        tip: 'The p is silent.'
    }]
};

export function practiceRequest(
    profile: Profile, answers: Answer[], job: Job | null,
    input: TrainingInput, locale: Locale
): string {
    const left = TRAINING_PARTS.filter(part => !input.parts.includes(part));
    const example = {
        ...TRAINING_EXAMPLE,
        made_on: today(),
        ...Object.fromEntries(left.map(part => [part, []]))
    };
    return fill('sayk-training/request', {
        ...valuesOf(profile, answers, job, input, locale),
        key_phrases: 'keyPhrases',
        say_like: 'sayLike',
        example: JSON.stringify(example, null, 2),
        tracks: TRACKS.join(', '),
        categories: TRAINING_CATEGORIES.join(', '),
        levels: TRAINING_LEVELS.join(', ')
    });
}
