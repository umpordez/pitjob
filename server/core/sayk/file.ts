import { z } from 'zod';
import {
    TRACKS, TRAINING_CATEGORIES, TRAINING_LEVELS, TRAINING_PARTS,
    type PracticeInterview, type Training
} from '#shared/sayk.js';

export const PARTS = { press: 'press', ask: 'ask', phrases: 'phrase' } as const;

export type Part = keyof typeof PARTS;

export const RESERVED_IDS = /^(press|phrase|ask)-\d+$/;

export const MAX_INTERVIEW_CHARS = 300_000;

export const MAX_WORD_CHARS = {
    text: 60, meaning: 240, example: 300, sayLike: 60
} as const;

export const MAX_ANSWER_CHARS = 1600;

export const MAX_NOTE_CHARS = 400;

export const MAX_PHRASE_CHARS = 160;

export const MAX_INTERVIEW_WORDS = 40;

export const MAX_INTERVIEW_PHRASES = 40;

export const MAX_TRAINING_WORDS = 200;

const kebab = z.string().max(60).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

const line = z.string().trim().min(1);

const word = z.object({
    text: line.max(MAX_WORD_CHARS.text),
    meaning: z.string().max(MAX_WORD_CHARS.meaning),
    example: z.string().max(MAX_WORD_CHARS.example),
    sayLike: z.string().max(MAX_WORD_CHARS.sayLike)
});

const phrase = z.object({
    text: line.max(MAX_PHRASE_CHARS), meaning: z.string()
});

const saykFile = z.object({
    kind: z.literal('sayk'),
    version: z.literal(2),
    id: kebab,
    title: line,
    made_on: z.iso.date()
});

const questionFields = {
    text: line,
    hint: z.string(),
    keyPhrases: z.array(line).min(2).max(5),
    sample: line,
    seconds: z.number().int().min(45).max(180)
};

const interview = z.object({
    id: z.uuid(),
    title: z.string(),
    company: z.string(),
    url: z.string(),
    summary: z.string().max(600),
    skills: z.array(z.string()),
    stages: z.array(z.object({
        id: kebab,
        name: line,
        minutes: z.number().nullable(),
        about: z.string()
    })).min(1).max(6),
    questions: z.array(z.object({
        id: kebab,
        stage: kebab,
        track: z.enum(TRACKS),
        ...questionFields
    })).min(8).max(20),
    ask: z.array(line).min(3).max(6),
    press: z.array(z.object({ gap: line, answer: line })).max(3),
    words: z.array(word).max(MAX_INTERVIEW_WORDS),
    phrases: z.array(phrase).max(MAX_INTERVIEW_PHRASES)
}).refine(({ stages, questions }) => {
    const known = new Set(stages.map(stage => stage.id));
    return questions.every(question =>
        known.has(question.stage) && !RESERVED_IDS.test(question.id))
        && new Set(questions.map(question => question.id)).size
            === questions.length;
}, 'Every question has an id of its own and the id of a stage');

export const interviewFile: z.ZodType<PracticeInterview> = saykFile.extend({
    interviews: z.tuple([interview])
});

export const trainingFile: z.ZodType<Training> = saykFile.extend({
    about: z.string(),
    questions: z.array(z.object({
        track: z.enum(TRACKS),
        level: z.enum(TRAINING_LEVELS),
        ...questionFields
    })).max(60),
    words: z.array(word).max(MAX_TRAINING_WORDS),
    phrases: z.array(phrase.extend({
        category: z.enum(TRAINING_CATEGORIES)
    })).max(200),
    sprint: z.array(z.object({
        frames: z.array(line).min(1).max(20),
        slots: z.array(line).min(2).max(20)
    })).max(20),
    mistakes: z.array(z.object({
        wrong: line, right: line, why: line
    })).max(60),
    sounds: z.array(z.object({
        word: line, sayLike: line, ipa: z.string(), tip: line
    })).max(60)
}).refine(
    training => TRAINING_PARTS.some(part => training[part].length),
    'A training has something to practice'
);
