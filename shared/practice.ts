import { z } from 'zod';

// A practice pack: the interview of one job, made to be said out loud.
// It is a file, because who reads it is SayK, an app on the phone that
// keeps its data there. SayK checks what it imports against this same
// shape, so a change here is a new `version`.

/** What a question is about, in the order an interview goes. */
export const TRACKS = [
    'intro', 'recruiter', 'experience', 'technical', 'coding',
    'system-design', 'behavioral', 'leadership', 'closing'
] as const;

export type Track = typeof TRACKS[number];

/** The ending of the file, which the phone opens with SayK. */
export const PACK_FILE = '.sayk';

/**
 * How SayK names what was practiced: "pack:<job id>:<question id>" for
 * a question, and for the rest its place in the list, from 0:
 * "pack:<job id>:press-0", ":ask-2", ":phrase-11".
 */
export const itemOf = (jobId: string, part = ''): string =>
    `pack:${jobId.toLowerCase()}:${part}`;

/** The lists that are practiced one by one, and how SayK names each. */
export const PARTS = { press: 'press', ask: 'ask', phrases: 'phrase' } as const;

export type Part = keyof typeof PARTS;

/** A question with one of these names would be taken for the other. */
export const TAKEN = /^(press|phrase|ask)-\d+$/;

// SayK takes no file longer than this.
export const PACK_CHARS = 300_000;

const kebab = z.string().max(60).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const line = z.string().trim().min(1);

export const practicePack = z.object({
    kind: z.literal('sayk-pack'),
    version: z.literal(1),
    /** "2026-12-31" */
    made_on: z.iso.date(),
    job: z.object({
        id: z.uuid(),
        title: z.string(),
        company: z.string(),
        url: z.string(),
        summary: z.string().max(600),
        skills: z.array(z.string())
    }),
    /** The hiring process, in order. */
    stages: z.array(z.object({
        id: kebab,
        name: line,
        /** How long it takes, when they said. */
        minutes: z.number().nullable(),
        about: z.string()
    })).min(1).max(6),
    questions: z.array(z.object({
        /** Unique in the pack. */
        id: kebab,
        /** The `id` of one of the stages. */
        stage: kebab,
        track: z.enum(TRACKS),
        /** As the interviewer says it, in English. */
        text: line,
        /** What a good answer covers, in the person's language. */
        hint: z.string(),
        /** Short English expressions that the sample has. */
        keyPhrases: z.array(line).min(2).max(5),
        /** A spoken answer in English, from the person's own cases. */
        sample: line,
        /** How long an answer to it should take. */
        seconds: z.number().int().min(45).max(180)
    })).min(8).max(20),
    /** For the candidate to ask them, in English. */
    ask: z.array(line).min(3).max(6),
    /** Where they will press, and the honest answer, in English. */
    press: z.array(z.object({ gap: line, answer: line })).max(3),
    /** Words of the posting worth saying right. */
    terms: z.array(line).max(20),
    /** English sentences of 12 words at most, and what each means. */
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

/** How the practice of one question went, by what SayK kept of it. */
export interface Practiced {
    /** Of the question in the pack. */
    id: string;
    text: string;
    tries: number;
    /** 0 to 100, null when no try got a score. */
    best: number | null;
    /** When the last try was, as ISO time, when SayK said. */
    last: string | null;
}

/** What an export of SayK says about one pack. */
export interface PracticeReport {
    utc_read_on: string;
    questions: Practiced[];
    /** The ids of the questions with no try yet. */
    never: string[];
    /** Whether each one was tried, in the order of the pack. */
    press: boolean[];
    ask: boolean[];
    phrases: boolean[];
}

/** What a job keeps of its practice. */
export interface Practice {
    pack: PracticePack;
    /** null until an export of SayK is read. */
    report: PracticeReport | null;
}
