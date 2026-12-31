import { z } from 'zod';
import {
    itemOf, type PracticeInterview, type PracticeReport
} from '#shared/sayk.js';
import { PARTS, type Part } from './file.js';
import { HttpError } from '../errors.js';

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

function readExport(text: string): z.infer<typeof exported> {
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
    return file;
}

function triesOf(attempts: unknown[], prefix: string): Map<string, Tried> {
    const tries = new Map<string, Tried>();
    for (const row of attempts) {
        const { data: one } = attempt.safeParse(row);
        const item = (one?.item_id ?? one?.itemId ?? '').toLowerCase();
        if (!one || !item.startsWith(prefix)) {
            continue;
        }
        const id = item.slice(prefix.length);
        const tried = tries.get(id) ?? { count: 0, scores: [], times: [] };
        const time = timeOf(one.created_at ?? one.createdAt);
        tried.count++;
        if (typeof one.score === 'number') {
            tried.scores.push(one.score);
        }
        if (time) {
            tried.times.push(time);
        }
        tries.set(id, tried);
    }
    return tries;
}

export function reportOf(
    { interviews: [interview] }: PracticeInterview, exportedText: string
): PracticeReport {
    const { attempts } = readExport(exportedText);
    const tries = triesOf(attempts, itemOf(interview.id));
    const questions = interview.questions.map(({ id, text }) => {
        const tried = tries.get(id);
        return {
            id,
            text,
            tries: tried?.count ?? 0,
            best: tried?.scores.length ? Math.max(...tried.scores) : null,
            last: tried?.times.sort().at(-1) ?? null
        };
    });
    const wereTried = (part: Part) => interview[part]
        .map((_one, at) => tries.has(`${PARTS[part]}-${at}`));
    return {
        utc_read_on: new Date().toISOString(),
        questions,
        never: questions.filter(one => !one.tries).map(one => one.id),
        press: wereTried('press'),
        ask: wereTried('ask'),
        phrases: wereTried('phrases')
    };
}
