import { z } from 'zod';
import type { Answer } from '#shared/answers.js';
import type { Job } from '#shared/jobs.js';
import type { Locale } from '#shared/locales.js';
import {
    MAX_PHRASE_CHARS,
    practiceSet,
    SAYK_EXTENSION,
    MAX_SET_WORDS,
    type PracticeSet,
    type PracticeSetInput,
    type SetPart
} from '#shared/practice.js';
import type { Profile } from '#shared/profile.js';
import type { Ai } from '../ai/index.js';
import { HttpError } from '../errors.js';
import { practiceSetPrompt, type practiceSetAnswer } from '../prompts/index.js';
import { dayOf, first, runTogether } from '../util.js';
import {
    cut, kebab, MAX_NOTE_CHARS, speakableQuestions, words, wordsOf
} from './text.js';

const SLOT = '{x}';
const PARTS_PER_QUESTION: SetPart[][] = [
    ['questions'], ['words', 'phrases'], ['sprint', 'mistakes', 'sounds']
];

export const setFile = ({ id }: PracticeSet): string =>
    `sayk-${id}${SAYK_EXTENSION}`;

export function toSet(
    { title, about, ...made }: z.infer<typeof practiceSetAnswer>,
    { parts }: Pick<PracticeSetInput, 'parts'>, now = new Date()
): PracticeSet {
    const only = <T>(part: SetPart, items: T[]) =>
        parts.includes(part) ? items : [];
    const set = practiceSet.safeParse({
        kind: 'sayk',
        version: 2,
        id: kebab(title) || 'practice',
        title: cut(title, 100),
        about: cut(about, MAX_NOTE_CHARS),
        made_on: dayOf(now),
        questions: speakableQuestions(only('questions', made.questions)
            .filter(question => question.text.trim())),
        words: wordsOf(only('words', made.words), MAX_SET_WORDS),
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
                const size = words(wrong).length;
                return size > 1 && size < 9 && right.trim() && why.trim()
                    && !right.toLowerCase().includes(wrong.toLowerCase());
            }),
        sounds: only('sounds', made.sounds)
            .filter(({ word, say_like, tip }) =>
                word.trim() && say_like.trim() && tip.trim())
            .map(({ say_like, ...sound }) => ({ ...sound, sayLike: say_like }))
    });
    if (!set.success) {
        console.error('[practice] unusable set', z.prettifyError(set.error));
        throw new HttpError(
            'aiFailed', 502, 'The AI made a practice that cannot be used'
        );
    }
    return set.data;
}

export async function makeSet(
    ai: Ai,
    { profile, answers, job, input, locale }: {
        profile: Profile;
        answers: Answer[];
        job: Job | null;
        input: PracticeSetInput;
        locale: Locale;
    },
    signal?: AbortSignal
): Promise<PracticeSet> {
    const groups = PARTS_PER_QUESTION
        .map(group => group.filter(part => input.parts.includes(part)))
        .filter(group => group.length);
    const made = await runTogether(signal => groups.map(parts => ai.ask({
        ...practiceSetPrompt(
            profile, answers, job, { ...input, parts }, locale
        ),
        signal
    })), signal);
    const { title, about } = first(made, 'part');
    const madeFor = <P extends SetPart>(part: P) =>
        made.flatMap((one, at) =>
            groups[at]?.includes(part) ? [one[part]] : []).flat();
    return toSet({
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
