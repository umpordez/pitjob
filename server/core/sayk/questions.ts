import { MAX_ANSWER_CHARS, MAX_NOTE_CHARS } from './file.js';
import { cut, splitWords } from '#shared/parser/clean.js';

const MAX_KEY_PHRASE_WORDS = 3;
const MAX_KEY_PHRASES = 5;
const MIN_KEY_PHRASES = 2;
const MIN_SAMPLE_WORDS = 30;
const MAX_SAMPLE_WORDS = 260;
const MIN_SECONDS = 45;
const MAX_SECONDS = 180;

interface AskedQuestion {
    hint: string;
    key_phrases: string[];
    sample: string;
    seconds: number;
}

function isSpeakable(sample: string): boolean {
    const size = splitWords(sample).length;
    return size >= MIN_SAMPLE_WORDS && size <= MAX_SAMPLE_WORDS;
}

function keyPhrasesOf(phrases: string[], sample: string): string[] {
    const said = sample.toLowerCase();
    return [...new Set(phrases.map(phrase => phrase.trim()))]
        .filter(phrase => phrase
            && splitWords(phrase).length <= MAX_KEY_PHRASE_WORDS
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
