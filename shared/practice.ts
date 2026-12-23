import { z } from 'zod';

export const TRACKS = [
    'intro', 'recruiter', 'experience', 'technical', 'coding',
    'system-design', 'behavioral', 'leadership', 'closing'
] as const;

export type Track = typeof TRACKS[number];

export const PACK_FILE = '.sayk';

export const itemOf = (jobId: string, part = ''): string =>
    `pack:${jobId.toLowerCase()}:${part}`;

export const PARTS = { press: 'press', ask: 'ask', phrases: 'phrase' } as const;

export type Part = keyof typeof PARTS;

export const TAKEN = /^(press|phrase|ask)-\d+$/;

export const PACK_CHARS = 300_000;

const kebab = z.string().max(60).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const line = z.string().trim().min(1);

export const practicePack = z.object({
    kind: z.literal('sayk-pack'),
    version: z.literal(1),
    made_on: z.iso.date(),
    job: z.object({
        id: z.uuid(),
        title: z.string(),
        company: z.string(),
        url: z.string(),
        summary: z.string().max(600),
        skills: z.array(z.string())
    }),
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
        text: line,
        hint: z.string(),
        keyPhrases: z.array(line).min(2).max(5),
        sample: line,
        seconds: z.number().int().min(45).max(180)
    })).min(8).max(20),
    ask: z.array(line).min(3).max(6),
    press: z.array(z.object({ gap: line, answer: line })).max(3),
    terms: z.array(line).max(20),
    phrases: z.array(z.object({ text: line, meaning: z.string() })).max(20)
}).refine(({ stages, questions }) => {
    const known = new Set(stages.map(stage => stage.id));
    return questions.every(question =>
        known.has(question.stage) && !TAKEN.test(question.id))
        && new Set(questions.map(question => question.id)).size
            === questions.length;
}, 'Every question has an id of its own and the id of a stage');

export type PracticePack = z.infer<typeof practicePack>;

export type PracticeQuestion = PracticePack['questions'][number];

export interface Practiced {
    id: string;
    text: string;
    tries: number;
    best: number | null;
    last: string | null;
}

export interface PracticeReport {
    utc_read_on: string;
    questions: Practiced[];
    never: string[];
    press: boolean[];
    ask: boolean[];
    phrases: boolean[];
}

export interface Practice {
    pack: PracticePack;
    report: PracticeReport | null;
}

export const SET_PARTS = [
    'questions', 'phrases', 'sprint', 'mistakes', 'sounds'
] as const;

export type SetPart = typeof SET_PARTS[number];

export const SET_LEVELS = ['junior', 'mid', 'senior', 'staff'] as const;

export const SET_CATEGORIES = [
    'daily', 'meetings', 'technical', 'system-design', 'backend',
    'frontend', 'database', 'devops', 'architecture', 'problem-solving',
    'behavioral', 'interview-glue'
] as const;

export interface PracticeSetInput {
    want: string;
    text: string;
    job_id: string | null;
    parts: SetPart[];
}

export const practiceSet = z.object({
    kind: z.literal('sayk-set'),
    version: z.literal(1),
    id: kebab,
    title: line,
    about: z.string(),
    questions: z.array(z.object({
        track: z.enum(TRACKS),
        level: z.enum(SET_LEVELS),
        text: line,
        hint: z.string(),
        keyPhrases: z.array(line).min(2).max(5),
        sample: line,
        seconds: z.number().int().min(45).max(180)
    })).max(60),
    phrases: z.array(z.object({
        category: z.enum(SET_CATEGORIES),
        text: line,
        meaning: z.string()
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
    set => SET_PARTS.some(part => set[part].length),
    'A set has something to practice'
);

export type PracticeSet = z.infer<typeof practiceSet>;
