import { z } from 'zod';
import { toText } from './text.js';

const MIN_POSTING = 400;

const AROUND = new RegExp(
    '<(header|nav|footer|aside|form|dialog|button|svg|noscript)\\b'
    + '[\\s\\S]*?</\\1>', 'gi'
);

const CLOSED = new RegExp([
    'no longer accepting (?:new )?applications',
    '(?:this|the) (?:job|position|vacancy|role)(?: listing| posting)?'
        + ' (?:has expired|is closed|no longer exists'
        + '|has been (?:closed|filled|removed)'
        + '|is no longer (?:available|active|open))',
    '(?:esta|a) vaga (?:(?:foi|está) (?:encerrada|fechada|expirada)|expirou'
        + '|não (?:está mais disponível|aceita mais candidaturas))',
    '(?:esta|la) (?:oferta|vacante) (?:(?:ha sido|está) cerrada|ha expirado'
        + '|ya no está disponible)',
    'ya no (?:se aceptan|acepta) postulaciones'
].join('|'), 'gi');
const SUPPOSING = new RegExp(
    '\\b(?:if|when|once|until|unless|after|whether|se|quando|até|caso|si'
    + '|cuando|hasta)\\b[^.!?]*$', 'i'
);

const marked = z.looseObject({
    '@type': z.union([z.string(), z.array(z.string())]),
    description: z.string()
});

export function markedPosting(html: string): z.infer<typeof marked> | null {
    const scripts = html.matchAll(
        /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi
    );
    for (const [, json = ''] of scripts) {
        let data: unknown;
        try {
            data = JSON.parse(json);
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

export function postedIn(html: string): string | null {
    const said = String(markedPosting(html)?.datePosted ?? '');
    const day = /^\d{4}-\d{2}-\d{2}/.exec(said)?.[0];
    return day && day <= new Date().toISOString().slice(0, 10) ? day : null;
}

function fromJson(html: string): string {
    const { description = '' } = markedPosting(html) ?? {};
    return /<\w/.test(description)
        ? toText(description)
        : toText(toText(description));
}

function inside(html: string, opening: RegExp): string {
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

export function saysClosed(html: string): boolean {
    const text = toText(html.replace(
        /<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ''
    )).replace(/\s+/g, ' ');
    return [...text.matchAll(CLOSED)].some(({ index }) =>
        !SUPPOSING.test(text.slice(Math.max(0, index - 100), index)));
}

export function postingIn(html: string): string {
    const clean = html
        .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
        .replace(AROUND, '');
    const readers = [
        () => fromJson(html),
        () => toText(inside(clean, /<(\w+)[^>]*itemprop="description"[^>]*>/i)),
        () => toText(inside(clean, /<(main)\b[^>]*>/i)),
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
