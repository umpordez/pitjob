import { z } from 'zod';
import type { Answer } from '#shared/answers.js';
import type { About, Interview } from '#shared/company.js';
import type { Job } from '#shared/jobs.js';
import type { Locale } from '#shared/locales.js';
import {
    SAYK_EXTENSION, TRACKS, type PracticeInterview, type Track
} from '#shared/sayk.js';
import {
    MAX_INTERVIEW_PHRASES, MAX_INTERVIEW_WORDS, MAX_INTERVIEW_CHARS,
    MAX_ANSWER_CHARS, MAX_NOTE_CHARS, MAX_PHRASE_CHARS, interviewFile,
    RESERVED_IDS
} from './file.js';
import { cut, kebab, splitWords } from '#shared/parser/clean.js';
import type { Profile } from '#shared/profile.js';
import type { Ai } from '../ai/index.js';
import { HttpError } from '../errors.js';
import { practicePrompts, type PRACTICE_ANSWERS } from '../prompts/index.js';
import { dayOf, first, runTogether } from '../util.js';
import { speakableQuestions } from './questions.js';
import { uniqueWords } from './words.js';

const MAX_STAGES = 6;
const MAX_QUESTIONS = 20;
const MAX_TO_ASK = 6;
const MAX_TO_PRESS = 3;
const MAX_SUMMARY_CHARS = 600;
const MAX_PHRASE_WORDS = 16;

type PracticeMade = z.infer<typeof PRACTICE_ANSWERS.talk>
    & z.infer<typeof PRACTICE_ANSWERS.lines>;

function uniqueIds(names: string[]): string[] {
    const taken = new Set<string>();
    return names.map((name, at) => {
        const made = kebab(name) || `n${at + 1}`;
        const base = RESERVED_IDS.test(made) ? `q-${made}` : made;
        let id = base;
        for (let again = 2; taken.has(id); again++) {
            id = `${base}-${again}`;
        }
        taken.add(id);
        return id;
    });
}

function stagesOf(made: PracticeMade['stages']) {
    const stages = made.slice(0, MAX_STAGES);
    const ids = uniqueIds(stages.map(stage => stage.name));
    return stages.map((stage, at) => ({ ...stage, id: ids[at] }));
}

class StageTurns {
    private readonly turns = new Map<Track, number>();

    constructor(private readonly stages: ReturnType<typeof stagesOf>) {}

    next(track: Track): string | undefined {
        const having = this.stages.filter(({ tracks }) =>
            tracks.includes(track));
        const turn = this.turns.get(track) ?? 0;
        this.turns.set(track, turn + 1);
        return (having[turn % having.length] ?? this.stages.at(-1))?.id;
    }
}

function questionsOf(
    made: PracticeMade['questions'], stages: ReturnType<typeof stagesOf>
) {
    const inOrder = [...made].sort((a, b) =>
        TRACKS.indexOf(a.track) - TRACKS.indexOf(b.track));
    const questions = speakableQuestions(inOrder).slice(0, MAX_QUESTIONS);
    const ids = uniqueIds(questions.map(question => question.text));
    const turns = new StageTurns(stages);
    return questions.map((question, at) => ({
        ...question,
        id: ids[at],
        stage: turns.next(question.track),
        text: cut(question.text, MAX_NOTE_CHARS)
    }));
}

function contentOf(job: Job, made: PracticeMade) {
    const stages = stagesOf(made.stages);
    return {
        id: job.id,
        title: job.title,
        company: job.client?.name || job.company,
        url: job.url,
        summary: (made.summary || job.summary).slice(0, MAX_SUMMARY_CHARS),
        skills: job.skills,
        stages: stages.map(stage => ({
            ...stage,
            minutes: stage.minutes > 0 ? Math.round(stage.minutes) : null
        })),
        questions: questionsOf(made.questions, stages),
        ask: [...new Set(made.ask.map(one => cut(one, MAX_NOTE_CHARS)))]
            .filter(Boolean).slice(0, MAX_TO_ASK),
        press: made.press
            .map(({ gap, answer }) => ({
                gap: cut(gap, MAX_NOTE_CHARS),
                answer: cut(answer, MAX_ANSWER_CHARS)
            }))
            .filter(({ gap, answer }) => gap && answer)
            .slice(0, MAX_TO_PRESS),
        words: uniqueWords(made.words, MAX_INTERVIEW_WORDS),
        phrases: made.phrases
            .filter(({ text }) => text.trim()
                && text.trim().length <= MAX_PHRASE_CHARS
                && splitWords(text).length <= MAX_PHRASE_WORDS)
            .slice(0, MAX_INTERVIEW_PHRASES)
    };
}

export function toInterview(
    job: Job, made: PracticeMade, now = new Date()
): PracticeInterview {
    const interview = interviewFile.safeParse({
        kind: 'sayk',
        version: 2,
        id: job.id,
        title: job.title,
        made_on: dayOf(now),
        interviews: [contentOf(job, made)]
    });
    if (!interview.success) {
        const { path, message } = first(interview.error.issues, 'issue');
        console.error(
            '[practice] unusable interview', z.prettifyError(interview.error)
        );
        throw new HttpError('aiFailed', 502, 'The AI made a practice that '
            + `cannot be used (${path.join('.') || 'interview'}: ${message})`);
    }
    if (fileText(interview.data).length >= MAX_INTERVIEW_CHARS) {
        throw new HttpError(
            'aiFailed', 502, 'The AI made a practice too long for SayK'
        );
    }
    return interview.data;
}

export function fileText(interview: PracticeInterview): string {
    return JSON.stringify(interview, null, 4);
}

export async function makeInterview(
    ai: Ai,
    { profile, job, answers, about, interview, locale }: {
        profile: Profile;
        job: Job;
        answers: Answer[];
        about: About | null;
        interview: Interview | null;
        locale: Locale;
    },
    signal?: AbortSignal
): Promise<PracticeInterview> {
    const { talk, work, tech, build, lines } = practicePrompts(
        profile, job, answers, about, interview, locale
    );
    const [talked, lined, ...others] = await runTogether(signal => [
        ai.ask({ ...talk, signal }),
        ai.ask({ ...lines, signal }),
        ai.ask({ ...work, signal }),
        ai.ask({ ...tech, signal }),
        ai.ask({ ...build, signal })
    ] as const, signal);
    return toInterview(job, {
        ...talked,
        ...lined,
        questions: [talked, ...others].flatMap(one => one.questions)
    });
}

export function interviewFileName(
    { interviews: [job] }: PracticeInterview
): string {
    const name = kebab(`${job.company} ${job.title}`, 12);
    return `sayk-${name || 'practice'}${SAYK_EXTENSION}`;
}
