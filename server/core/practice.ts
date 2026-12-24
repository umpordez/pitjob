import { z } from 'zod';
import type { Answer } from '../../shared/answers.js';
import type { About, Interview } from '../../shared/company.js';
import type { Job } from '../../shared/jobs.js';
import type { Locale } from '../../shared/locales.js';
import {
    INTERVIEW_PHRASES,
    INTERVIEW_WORDS,
    itemOf,
    PACK_CHARS,
    PARTS,
    PHRASE_CHARS,
    practicePack,
    SAYK_FILE,
    TAKEN,
    TRACKS,
    WORD_CHARS,
    type Part,
    type PracticePack,
    type PracticeReport,
    type PracticeWord,
    type Track
} from '../../shared/practice.js';
import type { Profile } from '../../shared/profile.js';
import type { Ai } from './ai/index.js';
import { HttpError } from './errors.js';
import {
    PRACTICE_ANSWERS, practicePrompts, type PracticePart, type wordAnswer
} from './prompts.js';
import { first } from './util.js';

const PHRASE_WORDS = 3;
const SENTENCE_WORDS = 16;
const LONG = 1600;
const SHORT = 400;
const SAMPLE_WORDS = [30, 260] as const;

export const cut = (text: string, most: number) => text.trim().slice(0, most);

export const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);

export function isSpeakable(sample: string): boolean {
    const size = words(sample).length;
    return size >= SAMPLE_WORDS[0] && size <= SAMPLE_WORDS[1];
}

export function kebab(text: string, most = 6): string {
    return words(text.normalize('NFD').toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '').replace(/-/g, ' '))
        .slice(0, most).join('-').slice(0, 50).replace(/-$/, '');
}

export function keyPhrasesOf(phrases: string[], sample: string): string[] {
    const said = sample.toLowerCase();
    return [...new Set(phrases.map(phrase => phrase.trim()))]
        .filter(phrase => phrase
            && words(phrase).length <= PHRASE_WORDS
            && said.includes(phrase.toLowerCase()))
        .slice(0, 5);
}

export function wordsOf(
    made: z.infer<typeof wordAnswer>[], most: number
): PracticeWord[] {
    const taken = new Set<string>();
    return made.flatMap(({ text, meaning, example, say_like }) => {
        const name = text.trim();
        const key = name.toLowerCase();
        if (!name || name.length > WORD_CHARS.text || taken.has(key)) {
            return [];
        }
        taken.add(key);
        return [{
            text: name,
            meaning: cut(meaning, WORD_CHARS.meaning),
            example: cut(example, WORD_CHARS.example),
            sayLike: cut(say_like, WORD_CHARS.sayLike)
        }];
    }).slice(0, most);
}

function named<T>(items: T[], nameOf: (item: T) => string): string[] {
    const taken = new Set<string>();
    return items.map((item, at) => {
        const made = nameOf(item) || `n${at + 1}`;
        const base = TAKEN.test(made) ? `q-${made}` : made;
        let name = base;
        for (let again = 2; taken.has(name); again++) {
            name = `${base}-${again}`;
        }
        taken.add(name);
        return name;
    });
}

export type PracticeMade = z.infer<typeof PRACTICE_ANSWERS.talk>
    & z.infer<typeof PRACTICE_ANSWERS.lines>;

function placed(
    stages: PracticeMade['stages'], ids: string[]
): (track: Track) => string | undefined {
    const seen = new Map<Track, number>();
    return track => {
        const having = ids.filter((_id, at) =>
            stages[at]?.tracks.includes(track));
        const turn = seen.get(track) ?? 0;
        seen.set(track, turn + 1);
        return having[turn % having.length] ?? ids.at(-1);
    };
}

export function toPack(
    job: Job, answer: PracticeMade, now = new Date()
): PracticePack {
    const stages = answer.stages.slice(0, 6);
    const stageIds = named(stages, stage => kebab(stage.name));
    const stageFor = placed(stages, stageIds);
    const inOrder = [...answer.questions].sort((a, b) =>
        TRACKS.indexOf(a.track) - TRACKS.indexOf(b.track));
    const kept = inOrder.flatMap(asked => {
        const question = { ...asked, sample: cut(asked.sample, LONG) };
        const keyPhrases = keyPhrasesOf(
            question.key_phrases, question.sample
        );
        return keyPhrases.length < 2 || !isSpeakable(question.sample)
            ? []
            : [{ ...question, keyPhrases }];
    }).slice(0, 20);
    const ids = named(kept, question => kebab(question.text));

    const pack = practicePack.safeParse({
        kind: 'sayk',
        version: 2,
        id: job.id,
        title: job.title,
        made_on: now.toISOString().slice(0, 10),
        interviews: [{
            id: job.id,
            title: job.title,
            company: job.client?.name || job.company,
            url: job.url,
            summary: (answer.summary || job.summary).slice(0, 600),
            skills: job.skills,
            stages: stages.map(({ name, minutes, about }, at) => ({
                id: stageIds[at], name, about,
                minutes: minutes > 0 ? Math.round(minutes) : null
            })),
            questions: kept.map((question, at) => ({
                id: ids[at],
                stage: stageFor(question.track),
                track: question.track,
                text: cut(question.text, SHORT),
                hint: cut(question.hint, SHORT),
                keyPhrases: question.keyPhrases,
                sample: question.sample,
                seconds: Math.max(
                    45, Math.min(180, Math.round(question.seconds))
                )
            })),
            ask: [...new Set(answer.ask.map(one => cut(one, SHORT)))]
                .filter(Boolean).slice(0, 6),
            press: answer.press
                .map(({ gap, answer: said }) =>
                    ({ gap: cut(gap, SHORT), answer: cut(said, LONG) }))
                .filter(({ gap, answer: said }) => gap && said)
                .slice(0, 3),
            words: wordsOf(answer.words, INTERVIEW_WORDS),
            phrases: answer.phrases
                .filter(({ text }) => text.trim()
                    && text.trim().length <= PHRASE_CHARS
                    && words(text).length <= SENTENCE_WORDS)
                .slice(0, INTERVIEW_PHRASES)
        }]
    });
    if (!pack.success) {
        const { path, message } = first(pack.error.issues, 'issue');
        console.error('[practice] unusable pack', z.prettifyError(pack.error));
        throw new HttpError('aiFailed', 502, 'The AI made a practice that '
            + `cannot be used (${path.join('.') || 'pack'}: ${message})`);
    }
    if (fileText(pack.data).length >= PACK_CHARS) {
        throw new HttpError(
            'aiFailed', 502, 'The AI made a practice too long for SayK'
        );
    }
    return pack.data;
}

export function fileText(pack: PracticePack): string {
    return JSON.stringify(pack, null, 4);
}

export async function together<T extends readonly unknown[]>(
    start: (stop: AbortSignal) => T, signal?: AbortSignal
): Promise<{ -readonly [at in keyof T]: Awaited<T[at]> }> {
    const over = new AbortController();
    try {
        return await Promise.all(start(
            signal ? AbortSignal.any([over.signal, signal]) : over.signal
        ));
    } catch (err) {
        over.abort();
        throw err;
    }
}

export async function makePack(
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
): Promise<PracticePack> {
    const prompts = practicePrompts(
        profile, job, answers, about, interview, locale
    );
    const [talk, lines, ...others] = await together(stop => {
        const ask = <T>(part: PracticePart, schema: z.ZodType<T>) =>
            ai.ask({ prompt: prompts[part], schema, signal: stop });
        return [
            ask('talk', PRACTICE_ANSWERS.talk),
            ask('lines', PRACTICE_ANSWERS.lines),
            ask('work', PRACTICE_ANSWERS.work),
            ask('tech', PRACTICE_ANSWERS.tech),
            ask('build', PRACTICE_ANSWERS.build)
        ] as const;
    }, signal);
    return toPack(job, {
        ...talk,
        ...lines,
        questions: [talk, ...others].flatMap(one => one.questions)
    });
}

export function fileOf({ interviews: [job] }: PracticePack): string {
    const name = kebab(`${job.company} ${job.title}`, 12);
    return `sayk-${name || 'practice'}${SAYK_FILE}`;
}

const exported = z.looseObject({ attempts: z.array(z.unknown()) });

const when = z.union([z.string(), z.number()]).nullish().catch(null);

const attempt = z.looseObject({
    item_id: z.string().optional(),
    itemId: z.string().optional(),
    score: z.number().nullish().catch(null),
    created_at: when,
    createdAt: when
});

interface Tried {
    count: number;
    scores: number[];
    times: string[];
}

function timeOf(value: string | number | null | undefined): string | null {
    const time = new Date(value ?? NaN);
    return Number.isNaN(time.getTime()) ? null : time.toISOString();
}

export function reportOf(
    { interviews: [interview] }: PracticePack, text: string,
    now = new Date()
): PracticeReport {
    let data: unknown;
    try {
        data = JSON.parse(
            text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
        );
    } catch (err) {
        throw new HttpError(
            'invalid', 400, `Not an export of SayK: ${(err as Error).message}`
        );
    }
    const { success, data: file } = exported.safeParse(data);
    if (!success) {
        throw new HttpError(
            'invalid', 400, 'Not an export of SayK: it has no "attempts"'
        );
    }
    const mine = itemOf(interview.id);
    const tries = new Map<string, Tried>();
    for (const row of file.attempts) {
        const one = attempt.safeParse(row);
        const item = (one.data?.item_id ?? one.data?.itemId ?? '')
            .toLowerCase();
        if (!one.success || !item.startsWith(mine)) {
            continue;
        }
        const id = item.slice(mine.length);
        const tried = tries.get(id) ?? { count: 0, scores: [], times: [] };
        const { score, created_at, createdAt } = one.data;
        const time = timeOf(created_at ?? createdAt);
        tried.count++;
        if (typeof score === 'number') {
            tried.scores.push(score);
        }
        if (time) {
            tried.times.push(time);
        }
        tries.set(id, tried);
    }
    const questions = interview.questions.map(({ id, text: asked }) => {
        const tried = tries.get(id);
        return {
            id,
            text: asked,
            tries: tried?.count ?? 0,
            best: tried?.scores.length ? Math.max(...tried.scores) : null,
            last: tried?.times.sort().at(-1) ?? null
        };
    });
    const tried = (part: Part) => interview[part]
        .map((_one, at) => tries.has(`${PARTS[part]}-${at}`));
    return {
        utc_read_on: now.toISOString(),
        questions,
        never: questions.filter(one => !one.tries).map(one => one.id),
        press: tried('press'),
        ask: tried('ask'),
        phrases: tried('phrases')
    };
}
