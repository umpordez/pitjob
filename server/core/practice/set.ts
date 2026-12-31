import { z } from 'zod';
import type { Answer } from '#shared/answers.js';
import type { Job } from '#shared/jobs.js';
import type { Locale } from '#shared/locales.js';
import {
    PHRASE_CHARS,
    practiceSet,
    SAYK_FILE,
    SET_WORDS,
    type PracticeSet,
    type PracticeSetInput,
    type SetPart
} from '#shared/practice.js';
import type { Profile } from '#shared/profile.js';
import type { Ai } from '../ai/index.js';
import { HttpError } from '../errors.js';
import {
    cut, isSpeakable, kebab, keyPhrasesOf, together, words, wordsOf
} from './pack.js';
import { practiceSetPrompt, type practiceSetAnswer } from '../prompts/index.js';
import { first } from '../util.js';

const MAX_ANSWER_CHARS = 1600;
const MAX_NOTE_CHARS = 400;
const SLOT = '{x}';
const PARTS_PER_QUESTION: SetPart[][] = [
    ['questions'], ['words', 'phrases'], ['sprint', 'mistakes', 'sounds']
];

export const setFile = ({ id }: PracticeSet): string =>
    `sayk-${id}${SAYK_FILE}`;

export function toSet(
    { title, about, ...made }: z.infer<typeof practiceSetAnswer>,
    { parts }: Pick<PracticeSetInput, 'parts'>, now = new Date()
): PracticeSet {
    const only = <T>(part: PracticeSetInput['parts'][number], items: T[]) =>
        parts.includes(part) ? items : [];
    const set = practiceSet.safeParse({
        kind: 'sayk',
        version: 2,
        id: kebab(title) || 'practice',
        title: cut(title, 100),
        about: cut(about, MAX_NOTE_CHARS),
        made_on: now.toISOString().slice(0, 10),
        questions: only('questions', made.questions).flatMap(asked => {
            const { key_phrases, seconds, ...question } = asked;
            const sample = cut(question.sample, MAX_ANSWER_CHARS);
            const keyPhrases = keyPhrasesOf(key_phrases, sample);
            return keyPhrases.length < 2 || !isSpeakable(sample)
                || !question.text.trim()
                ? []
                : [{
                    ...question, sample, keyPhrases,
                    hint: cut(question.hint, MAX_NOTE_CHARS),
                    seconds: Math.max(45, Math.min(180, Math.round(seconds)))
                }];
        }),
        words: wordsOf(only('words', made.words), SET_WORDS),
        phrases: only('phrases', made.phrases)
            .filter(({ text }) =>
                text.trim() && text.trim().length <= PHRASE_CHARS),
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
    const made = await together(stop => groups.map(parts => ai.ask({
        ...practiceSetPrompt(
            profile, answers, job, { ...input, parts }, locale
        ),
        signal: stop
    })), signal);
    const { title, about } = first(made, 'part');
    const of = <P extends SetPart>(part: P) =>
        made.flatMap((one, at) =>
            groups[at]?.includes(part) ? [one[part]] : []).flat();
    return toSet({
        title,
        about,
        questions: of('questions'),
        words: of('words'),
        phrases: of('phrases'),
        sprint: of('sprint'),
        mistakes: of('mistakes'),
        sounds: of('sounds')
    }, input);
}
