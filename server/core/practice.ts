import { z } from 'zod';
import type { Answer } from '../../shared/answers.js';
import type { About } from '../../shared/company.js';
import type { Job } from '../../shared/jobs.js';
import type { Locale } from '../../shared/locales.js';
import {
    itemOf,
    PACK_CHARS,
    PACK_FILE,
    PARTS,
    practicePack,
    TAKEN,
    type Part,
    type PracticePack,
    type PracticeReport
} from '../../shared/practice.js';
import type { Profile } from '../../shared/profile.js';
import type { Ai } from './ai/index.js';
import { HttpError } from './errors.js';
import { practiceAnswer, practicePrompt } from './prompts.js';

// The practice pack of a job, for SayK, and what comes back from it.
// The prompt asks for the shape; what it can only ask for is checked
// here.

const PHRASE_WORDS = 3;
const SENTENCE_WORDS = 12;
// SayK cuts what is longer than it shows. Cut here, a text ends where
// a key phrase is still looked for.
const LONG = 2000;
const SHORT = 400;

const cut = (text: string, most: number) => text.trim().slice(0, most);

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);

/** "Tell me about yourself." as "tell-me-about-yourself". */
function kebab(text: string, most = 6): string {
    return words(text.normalize('NFD').toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '').replace(/-/g, ' '))
        .slice(0, most).join('-').slice(0, 50).replace(/-$/, '');
}

/** A name for each one, and no two alike. */
function named<T>(items: T[], nameOf: (item: T) => string): string[] {
    const taken = new Set<string>();
    return items.map((item, at) => {
        const made = nameOf(item) || `n${at + 1}`;
        // SayK keeps "ask-1" and the like for the other lists.
        const base = TAKEN.test(made) ? `q-${made}` : made;
        let name = base;
        for (let again = 2; taken.has(name); again++) {
            name = `${base}-${again}`;
        }
        taken.add(name);
        return name;
    });
}

/**
 * The pack out of what the AI answered. SayK listens for the key
 * phrases, so one that the sample does not have could never be heard:
 * it goes, and a question left with fewer than two goes with it.
 */
export function toPack(
    job: Job, answer: z.infer<typeof practiceAnswer>, now = new Date()
): PracticePack {
    const stages = answer.stages.slice(0, 6);
    const stageIds = named(stages, stage => kebab(stage.name));
    const kept = answer.questions.flatMap(asked => {
        const question = { ...asked, sample: cut(asked.sample, LONG) };
        const sample = question.sample.toLowerCase();
        const keyPhrases = [...new Set(question.key_phrases
            .map(phrase => phrase.trim()))]
            .filter(phrase => phrase
                && words(phrase).length <= PHRASE_WORDS
                && sample.includes(phrase.toLowerCase()))
            .slice(0, 5);
        return keyPhrases.length < 2 ? [] : [{ ...question, keyPhrases }];
    }).slice(0, 20);
    const ids = named(kept, question => kebab(question.text));

    const pack = practicePack.safeParse({
        kind: 'sayk-pack',
        version: 1,
        made_on: now.toISOString().slice(0, 10),
        job: {
            id: job.id,
            title: job.title,
            company: job.client?.name || job.company,
            url: job.url,
            summary: (answer.summary || job.summary).slice(0, 600),
            skills: job.skills
        },
        stages: stages.map(({ name, minutes, about }, at) => ({
            id: stageIds[at], name, about,
            minutes: minutes > 0 ? Math.round(minutes) : null
        })),
        questions: kept.map((question, at) => ({
            id: ids[at],
            // One the AI did not list is of the first stage.
            stage: stageIds[Math.round(question.stage) - 1] ?? stageIds[0],
            track: question.track,
            text: cut(question.text, SHORT),
            hint: cut(question.hint, SHORT),
            keyPhrases: question.keyPhrases,
            sample: question.sample,
            seconds: Math.max(45, Math.min(180, Math.round(question.seconds)))
        })),
        ask: answer.ask.map(one => cut(one, SHORT)).filter(Boolean)
            .slice(0, 6),
        press: answer.press.slice(0, 3).map(({ gap, answer: said }) =>
            ({ gap: cut(gap, SHORT), answer: cut(said, LONG) })),
        terms: [...new Set(answer.terms.map(term => cut(term, 80)))]
            .filter(Boolean).slice(0, 20),
        phrases: answer.phrases
            .filter(({ text }) => words(text).length <= SENTENCE_WORDS)
            .slice(0, 20)
    });
    // Never a file that SayK would refuse: better none, and why.
    if (!pack.success) {
        const [{ path, message }] = pack.error.issues;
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

/** The pack as it goes in the file. */
export function fileText(pack: PracticePack): string {
    return JSON.stringify(pack, null, 4);
}

/** Has the AI make the interview of this job to practice. */
export async function makePack(
    ai: Ai,
    { profile, job, answers, about, locale }: {
        profile: Profile;
        job: Job;
        answers: Answer[];
        about: About | null;
        locale: Locale;
    },
    signal?: AbortSignal
): Promise<PracticePack> {
    return toPack(job, await ai.ask({
        prompt: practicePrompt(profile, job, answers, about, locale),
        schema: practiceAnswer,
        signal
    }));
}

/** "Acme, Inc. - Senior Engineer" as "acme-inc-senior-engineer.sayk". */
export function fileOf({ job }: PracticePack): string {
    const name = kebab(`${job.company} ${job.title}`, 12);
    return `${name || 'practice'}${PACK_FILE}`;
}

// What SayK shares from its Settings: {"attempts": [...]} and more.
// Only where a try belongs is needed, and an app that is not ours may
// change the rest: every other field is read if it is there.
const exported = z.looseObject({ attempts: z.array(z.unknown()) });

const when = z.union([z.string(), z.number()]).nullish().catch(null);

const attempt = z.looseObject({
    item_id: z.string().optional(),
    itemId: z.string().optional(),
    score: z.number().nullish().catch(null),
    created_at: when,
    createdAt: when
});

/** The tries of one question. One may have no score and no date. */
interface Tried {
    count: number;
    scores: number[];
    times: string[];
}

/** As ISO time, from a date in text or in milliseconds. */
function timeOf(value: string | number | null | undefined): string | null {
    const time = new Date(value ?? NaN);
    return Number.isNaN(time.getTime()) ? null : time.toISOString();
}

/**
 * What an export of SayK says about the practice of this pack: per
 * question, how many tries, the best score and the last time; of the
 * rest, only whether each one was tried.
 */
export function reportOf(
    pack: PracticePack, text: string, now = new Date()
): PracticeReport {
    let data: unknown;
    try {
        // The phone shares it as text, and something may come around it.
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
    const mine = itemOf(pack.job.id);
    const tries = new Map<string, Tried>();
    for (const row of file.attempts) {
        const one = attempt.safeParse(row);
        const item = (one.data?.item_id ?? one.data?.itemId ?? '')
            .toLowerCase();
        // A row that is not a try, or of something else, is skipped.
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
    const questions = pack.questions.map(({ id, text: asked }) => {
        const tried = tries.get(id);
        return {
            id,
            text: asked,
            tries: tried?.count ?? 0,
            best: tried?.scores.length ? Math.max(...tried.scores) : null,
            last: tried?.times.sort().at(-1) ?? null
        };
    });
    const tried = (part: Part) => pack[part]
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
