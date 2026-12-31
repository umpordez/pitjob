import type { z } from 'zod';
import { MAX_WORD_CHARS, type PracticeWord } from '#shared/practice.js';
import type { wordAnswer } from '../prompts/index.js';

const MAX_KEY_PHRASE_WORDS = 3;
const MAX_KEY_PHRASES = 5;
const MIN_KEY_PHRASES = 2;
const MAX_ID_CHARS = 50;
const MIN_SAMPLE_WORDS = 30;
const MAX_SAMPLE_WORDS = 260;
const MIN_SECONDS = 45;
const MAX_SECONDS = 180;

export const MAX_ANSWER_CHARS = 1600;
export const MAX_NOTE_CHARS = 400;

interface AskedQuestion {
    hint: string;
    key_phrases: string[];
    sample: string;
    seconds: number;
}

export const cut = (text: string, maxChars: number): string =>
    text.trim().slice(0, maxChars);

export const words = (text: string): string[] =>
    text.trim().split(/\s+/).filter(Boolean);

export function kebab(text: string, maxWords = 6): string {
    return words(text.normalize('NFD').toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '').replace(/-/g, ' '))
        .slice(0, maxWords).join('-').slice(0, MAX_ID_CHARS)
        .replace(/-$/, '');
}

function isSpeakable(sample: string): boolean {
    const size = words(sample).length;
    return size >= MIN_SAMPLE_WORDS && size <= MAX_SAMPLE_WORDS;
}

function keyPhrasesOf(phrases: string[], sample: string): string[] {
    const said = sample.toLowerCase();
    return [...new Set(phrases.map(phrase => phrase.trim()))]
        .filter(phrase => phrase
            && words(phrase).length <= MAX_KEY_PHRASE_WORDS
            && said.includes(phrase.toLowerCase()))
        .slice(0, MAX_KEY_PHRASES);
}

export function speakableQuestions<Q extends AskedQuestion>(questions: Q[]) {
    return questions.map(({ key_phrases, ...question }) => {
        const sample = cut(question.sample, MAX_ANSWER_CHARS);
        return {
            ...question,
            sample,
            keyPhrases: keyPhrasesOf(key_phrases, sample),
            hint: cut(question.hint, MAX_NOTE_CHARS),
            seconds: Math.max(MIN_SECONDS, Math.min(
                MAX_SECONDS, Math.round(question.seconds)
            ))
        };
    }).filter(({ keyPhrases, sample }) =>
        keyPhrases.length >= MIN_KEY_PHRASES && isSpeakable(sample));
}

export function wordsOf(
    made: z.infer<typeof wordAnswer>[], maxWords: number
): PracticeWord[] {
    const byName = new Map<string, PracticeWord>();
    for (const { text, meaning, example, say_like } of made) {
        const name = text.trim();
        const key = name.toLowerCase();
        if (!name || name.length > MAX_WORD_CHARS.text || byName.has(key)) {
            continue;
        }
        byName.set(key, {
            text: name,
            meaning: cut(meaning, MAX_WORD_CHARS.meaning),
            example: cut(example, MAX_WORD_CHARS.example),
            sayLike: cut(say_like, MAX_WORD_CHARS.sayLike)
        });
    }
    return [...byName.values()].slice(0, maxWords);
}
