import { z } from 'zod';
import { splitOn } from '#shared/parser/clean.js';
import {
    AnyOf, everyMix, Phrases, PlainText
} from '#shared/parser/phrases.js';
import { dayOf, daysBetween, writtenDay } from '../util.js';
import { toText, withoutElements } from './text.js';

const MIN_POSTING = 400;
const MARKED_JSON = new RegExp(
    '<script[^>]*application/ld(?:\\+|&#x2b;|&#43;)json[^>]*>'
        + '([\\s\\S]*?)</script>', 'gi'
);
const CLOCKS_A_PERSON_PICKS = ['00:00', '30:00', '59:00', '59:59'];
const DAYS_A_SITE_ADDS = [30, 60, 90];
const MAX_DAYS_AHEAD = 180;
const LINE_BREAKS = /[\n\r\t]/g;

const AROUND_POSTING = [
    'header', 'nav', 'footer', 'aside', 'form', 'dialog', 'button', 'svg',
    'noscript'
];
const NOT_SHOWN = ['script', 'style', 'noscript', 'template'];

const CLOSED = new AnyOf(
    new Phrases([
        ...everyMix(
            ['no longer accepting'], ['', 'new'], ['applications']
        ),
        ...everyMix(
            ['this', 'the'], ['job', 'position', 'vacancy', 'role'],
            ['', 'listing', 'posting'],
            [
                'has expired', 'is closed', 'no longer exists',
                'has been closed', 'has been filled', 'has been removed',
                'is no longer available', 'is no longer active',
                'is no longer open'
            ]
        )
    ]),
    new Phrases(everyMix(['esta vaga', 'a vaga'], [
        'expirou', 'não está mais disponível',
        'não aceita mais candidaturas',
        ...everyMix(['foi', 'está'], ['encerrada', 'fechada', 'expirada'])
    ])),
    new Phrases([
        ...everyMix(['esta', 'la'], ['oferta', 'vacante'], [
            'ha sido cerrada', 'está cerrada', 'ha expirado',
            'ya no está disponible'
        ]),
        ...everyMix(['ya no'], ['se aceptan', 'acepta'], ['postulaciones'])
    ])
);
const SUPPOSING = new Phrases([
    'if', 'when', 'once', 'until', 'unless', 'after', 'whether', 'se',
    'quando', 'até', 'caso', 'si', 'cuando', 'hasta'
]);
const CHARS_BEFORE = 100;

const marked = z.looseObject({
    '@type': z.union([z.string(), z.array(z.string())]),
    description: z.string()
});

export function markedPosting(html: string): z.infer<typeof marked> | null {
    for (const [, json = ''] of html.matchAll(MARKED_JSON)) {
        let data: unknown;
        try {
            data = JSON.parse(json.replace(LINE_BREAKS, ' '));
        } catch (err) {
            console.warn('[posting] bad JSON in the page', err);
            continue;
        }
        const graph = z.object({ '@graph': z.array(z.unknown()) })
            .safeParse(data);
        const items = graph.success ? graph.data['@graph'] : [data].flat();
        for (const item of items) {
            const { data: found } = marked.safeParse(item);
            if (found && [found['@type']].flat().includes('JobPosting')) {
                return found;
            }
        }
    }
    return null;
}

export interface PostingDates {
    posted_on: string | null;
    apply_by: string | null;
}

function markedDate(html: string, name: string): string {
    const values = new Set([...html.matchAll(
        new RegExp(`itemprop="${name}"[^>]*content="([^"]*)"`, 'gi')
    )].map(([, value = '']) => value));
    const [inPage = ''] = values.size === 1 ? values : [];
    return String(markedPosting(html)?.[name] ?? inPage);
}

export function postedIn(html: string): string | null {
    const day = writtenDay(markedDate(html, 'datePosted'));
    return day && day <= dayOf(new Date()) ? day : null;
}

function isPickedByPerson(date: string): boolean {
    const [, clock] = /T\d\d:(\d\d:\d\d)/.exec(date) ?? [];
    return !clock || CLOCKS_A_PERSON_PICKS.includes(clock);
}

function applyByIn(html: string, postedOn: string | null): string | null {
    const said = markedDate(html, 'validThrough');
    const day = writtenDay(said);
    if (!day || !isPickedByPerson(said)) {
        return null;
    }
    const daysUp = postedOn ? daysBetween(postedOn, day) : 0;
    const daysAhead = daysBetween(new Date().toISOString(), day);
    return daysUp >= 0 && !DAYS_A_SITE_ADDS.includes(daysUp)
        && daysAhead <= MAX_DAYS_AHEAD ? day : null;
}

export function datesIn(html: string): PostingDates {
    const posted_on = postedIn(html);
    return { posted_on, apply_by: applyByIn(html, posted_on) };
}

function fromJson(html: string): string {
    const { description = '' } = markedPosting(html) ?? {};
    return /<\w/.test(description)
        ? toText(description)
        : toText(toText(description));
}

function contentOf(html: string, opening: RegExp): string {
    const start = opening.exec(html);
    if (!start) {
        return '';
    }
    const from = start.index + start[0].length;
    const tags = new RegExp(`<(/?)${start[1]}\\b[^>]*>`, 'gi');
    tags.lastIndex = from;
    let depth = 1;
    for (let tag = tags.exec(html); tag; tag = tags.exec(html)) {
        depth += tag[1] ? -1 : 1;
        if (!depth) {
            return html.slice(from, tag.index);
        }
    }
    return html.slice(from);
}

const lastSentence = (text: string): string =>
    splitOn(text, ['.', '!', '?']).at(-1) ?? '';

export function saysClosed(html: string): boolean {
    const text = new PlainText(toText(withoutElements(html, NOT_SHOWN)));
    return CLOSED.findIn(text).some(({ start }) => {
        const before = text.written.slice(
            Math.max(0, start - CHARS_BEFORE), start
        );
        return !SUPPOSING.areIn(new PlainText(lastSentence(before)));
    });
}

export function postingIn(html: string): string {
    const clean = withoutElements(
        withoutElements(html, ['script', 'style']), AROUND_POSTING
    );
    const readers = [
        () => fromJson(html),
        () => toText(contentOf(
            clean, /<(\w+)[^>]*itemprop="description"[^>]*>/i
        )),
        () => toText(contentOf(clean, /<(main)\b[^>]*>/i)),
        () => toText(clean)
    ];
    for (const read of readers) {
        const text = read();
        if (text.length > MIN_POSTING) {
            return text;
        }
    }
    return toText(html);
}
