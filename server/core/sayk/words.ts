import type { z } from 'zod';
import { cut } from '#shared/parser/clean.js';
import type { PracticeWord } from '#shared/sayk.js';
import { MAX_WORD_CHARS } from './file.js';
import type { wordAnswer } from '../prompts/index.js';

export function uniqueWords(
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
