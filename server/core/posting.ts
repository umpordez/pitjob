import { z } from 'zod';
import { toText } from './sources/text.js';

// Finds the posting in a page, to leave out its menus, the notice about
// cookies and the footer. Job sites mark it for Google in one of two ways.

const MIN_POSTING = 400;

/** What is around the posting in almost any site. */
const AROUND = new RegExp(
    '<(header|nav|footer|aside|form|dialog|button|svg|noscript)\\b'
    + '[\\s\\S]*?</\\1>', 'gi'
);

const marked = z.looseObject({
    '@type': z.union([z.string(), z.array(z.string())]),
    description: z.string()
});

/** The posting in the JSON that a page carries for search engines. */
export function markedPosting(html: string): z.infer<typeof marked> | null {
    const scripts = html.matchAll(
        /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi
    );
    for (const [, json] of scripts) {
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

function fromJson(html: string): string {
    const { description = '' } = markedPosting(html) ?? {};
    // Some write the HTML with its tags escaped.
    return /<\w/.test(description)
        ? toText(description)
        : toText(toText(description));
}

/** What is inside the first element whose opening tag matches. */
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

/** The text of the posting, or of the whole page when none is marked. */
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
