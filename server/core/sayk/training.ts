import { z } from 'zod';
import type { Answer } from '#shared/answers.js';
import type { Job } from '#shared/jobs.js';
import type { Locale } from '#shared/locales.js';
import {
    SAYK_EXTENSION, type Training, type TrainingInput, type TrainingPart
} from '#shared/sayk.js';
import {
    MAX_NOTE_CHARS, MAX_PHRASE_CHARS, trainingFile, MAX_TRAINING_WORDS
} from './file.js';
import { cut, kebab, splitWords } from '#shared/parser/clean.js';
import type { Profile } from '#shared/profile.js';
import type { Ai } from '../ai/index.js';
import { HttpError } from '../errors.js';
import { trainingPrompt, type trainingAnswer } from '../prompts/index.js';
import { dayOf, first, runTogether } from '../util.js';
import { speakableQuestions } from './questions.js';
import { uniqueWords } from './words.js';

const SLOT = '{x}';
const PARTS_PER_QUESTION: TrainingPart[][] = [
    ['questions'], ['words', 'phrases'], ['sprint', 'mistakes', 'sounds']
];

export const trainingFileName = ({ id }: Training): string =>
    `sayk-${id}${SAYK_EXTENSION}`;

export function toTraining(
    { title, about, ...made }: z.infer<typeof trainingAnswer>,
    { parts }: Pick<TrainingInput, 'parts'>, now = new Date()
): Training {
    const only = <T>(part: TrainingPart, items: T[]) =>
        parts.includes(part) ? items : [];
    const training = trainingFile.safeParse({
        kind: 'sayk',
        version: 2,
        id: kebab(title) || 'practice',
        title: cut(title, 100),
        about: cut(about, MAX_NOTE_CHARS),
        made_on: dayOf(now),
        questions: speakableQuestions(only('questions', made.questions)
            .filter(question => question.text.trim())),
        words: uniqueWords(only('words', made.words), MAX_TRAINING_WORDS),
        phrases: only('phrases', made.phrases)
            .filter(({ text }) =>
                text.trim() && text.trim().length <= MAX_PHRASE_CHARS),
        sprint: only('sprint', made.sprint).flatMap(family => {
            const frames = family.frames
                .filter(frame => frame.split(SLOT).length === 2);
            const slots = family.slots.filter(slot => slot.trim());
            return frames.length && slots.length > 1
                ? [{ frames, slots }] : [];
        }),
        mistakes: only('mistakes', made.mistakes)
            .filter(({ wrong, right, why }) => {
                const size = splitWords(wrong).length;
                return size > 1 && size < 9 && right.trim() && why.trim()
                    && !right.toLowerCase().includes(wrong.toLowerCase());
            }),
        sounds: only('sounds', made.sounds)
            .filter(({ word, say_like, tip }) =>
                word.trim() && say_like.trim() && tip.trim())
            .map(({ say_like, ...sound }) => ({ ...sound, sayLike: say_like }))
    });
    if (!training.success) {
        console.error('[practice] unusable training', z.prettifyError(training.error));
        throw new HttpError(
            'aiFailed', 502, 'The AI made a practice that cannot be used'
        );
    }
    return training.data;
}

export async function makeTraining(
    ai: Ai,
    { profile, answers, job, input, locale }: {
        profile: Profile;
        answers: Answer[];
        job: Job | null;
        input: TrainingInput;
        locale: Locale;
    },
    signal?: AbortSignal
): Promise<Training> {
    const groups = PARTS_PER_QUESTION
        .map(group => group.filter(part => input.parts.includes(part)))
        .filter(group => group.length);
    const made = await runTogether(signal => groups.map(parts => ai.ask({
        ...trainingPrompt(
            profile, answers, job, { ...input, parts }, locale
        ),
        signal
    })), signal);
    const { title, about } = first(made, 'part');
    const madeFor = <P extends TrainingPart>(part: P) =>
        made.flatMap((one, at) =>
            groups[at]?.includes(part) ? [one[part]] : []).flat();
    return toTraining({
        title,
        about,
        questions: madeFor('questions'),
        words: madeFor('words'),
        phrases: madeFor('phrases'),
        sprint: madeFor('sprint'),
        mistakes: madeFor('mistakes'),
        sounds: madeFor('sounds')
    }, input);
}
