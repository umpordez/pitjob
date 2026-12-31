export const TRACKS = [
    'intro', 'recruiter', 'experience', 'technical', 'coding',
    'system-design', 'behavioral', 'leadership', 'closing'
] as const;

export type Track = typeof TRACKS[number];

export const SAYK_EXTENSION = '.json';

export const itemOf = (jobId: string, part = ''): string =>
    `pack:${jobId.toLowerCase()}:${part}`;

export interface PracticeWord {
    text: string;
    meaning: string;
    example: string;
    sayLike: string;
}

interface Phrase {
    text: string;
    meaning: string;
}

interface SaykFile {
    kind: 'sayk';
    version: 2;
    id: string;
    title: string;
    made_on: string;
}

interface Question {
    track: Track;
    text: string;
    hint: string;
    keyPhrases: string[];
    sample: string;
    seconds: number;
}

interface Stage {
    id: string;
    name: string;
    minutes: number | null;
    about: string;
}

interface InterviewToPractice {
    id: string;
    title: string;
    company: string;
    url: string;
    summary: string;
    skills: string[];
    stages: Stage[];
    questions: (Question & { id: string; stage: string })[];
    ask: string[];
    press: { gap: string; answer: string }[];
    words: PracticeWord[];
    phrases: Phrase[];
}

export interface PracticeInterview extends SaykFile {
    interviews: [InterviewToPractice];
}

interface Practiced {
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
    pack: PracticeInterview;
    report: PracticeReport | null;
}

export const TRAINING_PARTS = [
    'questions', 'words', 'phrases', 'sprint', 'mistakes', 'sounds'
] as const;

export type TrainingPart = typeof TRAINING_PARTS[number];

export const TRAINING_LEVELS = ['junior', 'mid', 'senior', 'staff'] as const;

export const TRAINING_CATEGORIES = [
    'daily', 'meetings', 'technical', 'system-design', 'backend',
    'frontend', 'database', 'devops', 'architecture', 'problem-solving',
    'behavioral', 'interview-glue'
] as const;

export interface TrainingInput {
    want: string;
    text: string;
    job_id: string | null;
    parts: TrainingPart[];
}

export interface Training extends SaykFile {
    about: string;
    questions: (Question & { level: typeof TRAINING_LEVELS[number] })[];
    words: PracticeWord[];
    phrases: (Phrase & { category: typeof TRAINING_CATEGORIES[number] })[];
    sprint: { frames: string[]; slots: string[] }[];
    mistakes: { wrong: string; right: string; why: string }[];
    sounds: { word: string; sayLike: string; ipa: string; tip: string }[];
}
