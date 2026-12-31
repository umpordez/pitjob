const MAX_DISTANCE = 180 * 86_400_000;
const CHARS_AFTER_CUE = 70;

const MONTHS = [
    /^(?:jan|ene)/i, /^(?:feb|fev)/i, /^mar/i, /^(?:apr|abr)/i, /^ma[iy]/i,
    /^jun/i, /^jul/i, /^(?:aug|ago)/i, /^se[pt]/i, /^o[cu]t/i, /^nov/i,
    /^d[ei][cz]/i
];
const MONTH = '(?<name>(?:jan|ene|feb|fev|mar|apr|abr|may|mai|jun|jul|aug|ago'
    + '|sep|set|oct|out|nov|dec|dez|dic)[a-zç]*)\\.?';
const YEAR = '(?<year>20\\d\\d)';

const DATES = [
    `${YEAR}-(?<month>\\d\\d)-(?<day>\\d\\d)`,
    '(?<one>\\d{1,2})(?<mark>[/.-])(?<two>\\d{1,2})\\k<mark>'
        + '(?<year>20\\d\\d|\\d\\d)',
    '(?<one>\\d{1,2})(?<mark>\\.)(?<two>\\d\\d)',
    `(?<day>\\d{1,2})(?:st|nd|rd|th|º)?(?: de| of)? ${MONTH}`
        + `(?:,?(?: de| of)? ${YEAR})?`,
    `${MONTH} (?<day>\\d{1,2})(?:st|nd|rd|th)?(?:,? ${YEAR})?`
].map(date => new RegExp(`(?<![a-zà-ú\\d/.-])${date}(?![\\d/-])`, 'i'));

const ENGLISH = [
    'deadline(?: information| date)? ?:',
    '(?:application|submission) deadline',
    'deadline (?:to apply|for (?:applications?|applying|submissions?))',
    'apply (?:by|before|until|no later than)',
    'applications? (?:close|closes|closing|due)',
    '(?:applications?|accepted|accepting)\\b[^.!?:]{0,60}'
        + ' (?:until|till|through|before|no later than)',
    '(?:application window|job posting|vacancy)\\b[^.!?:]{0,25}'
        + ' (?:close|closes|end|ends|expire|expires)',
    '(?:closing|close) date'
];
const LATIN = [
    'prazo ?:',
    'prazo (?:de|para|das?) (?:as )?(?:candidatura|inscri[çc])',
    '(?:inscri[çc]|candidat|vaga|v[áa]lida|postul)[^.!?:]{0,40} (?:at[ée]|hasta)',
    'data[- ]limite',
    'fecha (?:l[íi]mite|de cierre)'
];
const CUE = new RegExp(
    `(?<![a-zà-ú])(?:(?<latin>${LATIN.join('|')})|${ENGLISH.join('|')})(?![a-zà-ú])`,
    'gi'
);
const END = /[.!?;] (?=\p{Lu})|\b(?:posted|start|filled)/u;
const NOT_THIS = new RegExp(
    '\\bbatch\\b|\\bat least until\\b|\\bpara colaboradores\\b'
    + '|\\binternal (?:applicants|candidates)\\b', 'i'
);

type Parts = Record<string, string | undefined>;

function toDay(year: number, month: number, day: number): string[] {
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
        ? [date.toISOString().slice(0, 10)]
        : [];
}

function readings(parts: Parts, isLatin: boolean): [number, number][] {
    const { one, two, mark, day, month, name = '' } = parts;
    if (day) {
        const named = MONTHS.findIndex(pattern => pattern.test(name)) + 1;
        return [[Number(month ?? named), Number(day)]];
    }
    const dayFirst: [number, number] = [Number(two), Number(one)];
    return isLatin || mark === '.'
        ? [dayFirst]
        : [dayFirst, [Number(one), Number(two)]];
}

function datesIn(
    text: string, isLatin: boolean, since: string | null
): string[] {
    const [parts] = DATES.map(date => date.exec(text))
        .filter(found => found !== null)
        .sort((a, b) => a.index - b.index)
        .map(({ groups }): Parts => groups ?? {});
    return !parts ? [] : readings(parts, isLatin).flatMap(([month, day]) => {
        if (parts.year) {
            return toDay(Number(parts.year.padStart(4, '20')), month, day);
        }
        if (!since) {
            return [];
        }
        const year = Number(since.slice(0, 4));
        return [year, year + 1].flatMap(one => toDay(one, month, day))
            .filter(date => date >= since).slice(0, 1);
    });
}

export function deadlineIn(
    description: string, postedOn: string | null, seenOn: string,
    needsYear = false
): string | null {
    const text = description.replace(/\s+/g, ' ');
    const since = postedOn ?? seenOn;
    for (const cue of text.matchAll(CUE)) {
        const end = cue.index + cue[0].length;
        const [rest = ''] = text.slice(end, end + CHARS_AFTER_CUE).split(END);
        const around = text.slice(Math.max(0, cue.index - 80), end);
        if (NOT_THIS.test(around)) {
            continue;
        }
        const read = datesIn(
            rest, !!cue.groups?.latin, needsYear ? null : since
        );
        const days = new Set(read.filter(day =>
            (!postedOn || day >= postedOn)
            && Math.abs(Date.parse(day) - Date.parse(since)) <= MAX_DISTANCE));
        const [day] = days;
        if (day && days.size === 1) {
            return day;
        }
    }
    return null;
}
