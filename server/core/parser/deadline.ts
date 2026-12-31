import { isDigits, splitOn, withoutEdges } from '#shared/parser/clean.js';
import {
    AnyOf, everyMix, Near, Phrases, PlainText
} from '#shared/parser/phrases.js';

const MAX_DISTANCE = 180 * 86_400_000;
const CHARS_AFTER_CUE = 70;
const CHARS_BEFORE_CUE = 80;

const MONTH_STARTS = [
    ['jan', 'ene'], ['feb', 'fev'], ['mar'], ['apr', 'abr'], ['may', 'mai'],
    ['jun'], ['jul'], ['aug', 'ago'], ['sep', 'set'], ['oct', 'out'],
    ['nov'], ['dec', 'dez', 'dic']
];
const DAY_ENDINGS = ['st', 'nd', 'rd', 'th', 'º'];
const JOINING_WORDS = ['de', 'of'];

const ENGLISH = new AnyOf(
    new Phrases([
        ...everyMix(['apply'], ['by', 'before', 'until', 'no later than']),
        ...everyMix(
            ['application', 'applications'],
            ['close', 'closes', 'closing', 'due']
        ),
        ...everyMix(
            ['deadline for'],
            [
                'application', 'applications', 'applying', 'submission',
                'submissions'
            ]
        ),
        'deadline:', 'deadline :', 'deadline date:', 'deadline information:',
        'application deadline', 'submission deadline', 'deadline to apply',
        'closing date', 'close date'
    ]),
    new Near(
        ['application', 'applications', 'accepted', 'accepting'],
        ['until', 'till', 'through', 'before', 'no later than'],
        { maxChars: 60, stopAt: '.!?:' }
    ),
    new Near(
        ['application window', 'job posting', 'vacancy'],
        ['close', 'closes', 'end', 'ends', 'expire', 'expires'],
        { maxChars: 26, stopAt: '.!?:' }
    )
);
const LATIN = new AnyOf(
    new Phrases([
        ...everyMix(
            ['prazo'], ['de', 'para', 'da', 'das'], ['', 'as'],
            ['candidatura*', 'inscric*']
        ),
        'prazo:', 'prazo :', 'data-limite', 'data limite', 'fecha límite',
        'fecha de cierre'
    ]),
    new Near(
        ['inscric*', 'candidat*', 'vaga*', 'válida*', 'postul*'],
        ['até', 'hasta'], { maxChars: 42, stopAt: '.!?:' }
    )
);
const NOT_THIS = new Phrases([
    'batch', 'at least until', 'para colaboradores', 'internal applicants',
    'internal candidates'
]);
const OTHER_DATES = new Phrases(['posted*', 'start*', 'filled*']);

interface WrittenDate {
    readings: [month: number, day: number][];
    year: string;
}

function toDay(year: number, month: number, day: number): string[] {
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
        ? [date.toISOString().slice(0, 10)]
        : [];
}

const isYear = (word = ''): boolean =>
    isDigits(word) && word.length === 4 && word.startsWith('20');

const isOneOrTwoDigits = (word: string | undefined): word is string =>
    isDigits(word) && word.length <= 2;

function numericDate(word: string, isLatin: boolean): WrittenDate | null {
    const mark = ['/', '-', '.'].find(one => word.includes(one)) ?? '/';
    const [one, two, three = '', ...more] = word.split(mark);
    if (more.length || !isOneOrTwoDigits(two)) {
        return null;
    }
    if (isYear(one) && isOneOrTwoDigits(three.slice(0, 2)) && mark === '-') {
        const day = Number(three.slice(0, 2));
        return { readings: [[Number(two), day]], year: one ?? '' };
    }
    const hasYear = isYear(three)
        || (isOneOrTwoDigits(three) && three.length === 2);
    const isWithoutYear = !three && mark === '.' && two.length === 2;
    if (!isOneOrTwoDigits(one) || !(hasYear || isWithoutYear)) {
        return null;
    }
    const dayFirst: [number, number] = [Number(two), Number(one)];
    return {
        readings: isLatin || mark === '.'
            ? [dayFirst]
            : [dayFirst, [Number(one), Number(two)]],
        year: three
    };
}

const monthOf = (word = ''): number => MONTH_STARTS.findIndex(starts =>
    starts.some(start => word.toLowerCase().startsWith(start))) + 1;

function dayOf(word = ''): number {
    const ending = DAY_ENDINGS.find(one => word.endsWith(one)) ?? '';
    const day = word.slice(0, word.length - ending.length);
    return isOneOrTwoDigits(day) ? Number(day) : 0;
}

function namedDate([one, two, three]: string[]): WrittenDate | null {
    const [day, month] = monthOf(two)
        ? [dayOf(one), monthOf(two)]
        : [dayOf(two), monthOf(one)];
    return day && month
        ? { readings: [[month, day]], year: isYear(three) ? three ?? '' : '' }
        : null;
}

function firstDate(text: string, isLatin: boolean): WrittenDate | null {
    const words = splitOn(text, [' ', ',', ':', '(', ')'])
        .map(word => withoutEdges(word, '.;!?*'))
        .filter(word => word && !JOINING_WORDS.includes(word.toLowerCase()));
    for (const [at, word] of words.entries()) {
        const date = numericDate(word, isLatin)
            ?? namedDate(words.slice(at, at + 3));
        if (date) {
            return date;
        }
    }
    return null;
}

function daysOf(date: WrittenDate, since: string | null): string[] {
    return date.readings.flatMap(([month, day]) => {
        if (date.year) {
            return toDay(Number(date.year.padStart(4, '20')), month, day);
        }
        if (!since) {
            return [];
        }
        const year = Number(since.slice(0, 4));
        return [year, year + 1]
            .flatMap(one => toDay(one, month, day))
            .filter(found => found >= since).slice(0, 1);
    });
}

const isCapital = (letter = ''): boolean => letter !== letter.toLowerCase();

function sameSentence(text: string): string {
    const end = [...text].findIndex((letter, at) => '.!?;'.includes(letter)
        && text[at + 1] === ' ' && isCapital(text[at + 2]));
    const sentence = end < 0 ? text : text.slice(0, end);
    const [other] = OTHER_DATES.findIn(new PlainText(sentence));
    return sentence.slice(0, other?.start);
}

interface Cue {
    start: number;
    end: number;
    isLatin: boolean;
}

function cuesIn(text: PlainText): Cue[] {
    return [
        ...ENGLISH.findIn(text).map(cue => ({ ...cue, isLatin: false })),
        ...LATIN.findIn(text).map(cue => ({ ...cue, isLatin: true }))
    ].sort((a, b) => a.end - b.end);
}

export function deadlineIn(
    description: string, postedOn: string | null, seenOn: string,
    needsYear = false
): string | null {
    const text = new PlainText(description);
    const since = postedOn ?? seenOn;
    const isPossible = (day: string) => (!postedOn || day >= postedOn)
        && Math.abs(Date.parse(day) - Date.parse(since)) <= MAX_DISTANCE;
    for (const { start, end, isLatin } of cuesIn(text)) {
        const around = text.written.slice(
            Math.max(0, start - CHARS_BEFORE_CUE), end
        );
        const rest = text.written.slice(end, end + CHARS_AFTER_CUE);
        const date = firstDate(sameSentence(rest), isLatin);
        if (!date || NOT_THIS.areIn(new PlainText(around))) {
            continue;
        }
        const days = new Set(
            daysOf(date, needsYear ? null : since).filter(isPossible)
        );
        const [day] = days;
        if (day && days.size === 1) {
            return day;
        }
    }
    return null;
}
