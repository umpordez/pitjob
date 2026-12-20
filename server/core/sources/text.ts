const MAX_DESCRIPTION = 12_000;

const ENTITIES: Record<string, string> = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ',
    ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘',
    rdquo: '”', ldquo: '“', bull: '•', middot: '·', copy: '©'
};

export function decodeEntities(text: string): string {
    return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, name: string) => {
        if (name[0] !== '#') {
            return ENTITIES[name.toLowerCase()] ?? match;
        }
        const code = name[1].toLowerCase() === 'x'
            ? parseInt(name.slice(2), 16)
            : parseInt(name.slice(1), 10);
        return code > 0 && code <= 0x10ffff
            ? String.fromCodePoint(code)
            : match;
    });
}

/** HTML to plain text: blocks become lines, the rest is dropped. */
export function toText(html: string): string {
    const text = html
        .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
        .replace(/<li[^>]*>(\s*<p[^>]*>)?/gi, '\n- ')
        // Hacker News opens paragraphs and never closes them.
        .replace(/<p[^>]*>/gi, '\n\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|h[1-6]|ul|ol|tr|section|blockquote)>/gi, '\n\n')
        // A quoted attribute may have a ">" in it.
        .replace(/<\/?[a-z](?:"[^"]*"|'[^']*'|[^'">])*>/gi, '')
        .replace(/<[^>]+>/g, '');
    return decodeEntities(text)
        .replace(/[ \t\r\f\v ]+/g, ' ')
        .replace(/ ?\n ?/g, '\n')
        // Lists of icons and menus leave a mark with nothing on it.
        .replace(/^- ?$/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, MAX_DESCRIPTION);
}

/** "2026-12-31" out of an ISO date, an RSS date or a Unix time. */
export function toDate(value: string | number | null | undefined):
    string | null {
    if (value === null || value === undefined || value === '') {
        return null;
    }
    // Seconds, unless it is too big to be anything but milliseconds.
    const date = typeof value === 'number'
        ? new Date(value < 1e11 ? value * 1000 : value)
        : new Date(value);
    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString().slice(0, 10);
}

/** "USD 90,000 - 120,000 / year", or '' without numbers. */
export function toSalary(
    min: number | null | undefined,
    max: number | null | undefined,
    currency?: string | null,
    period?: string | null
): string {
    const amounts = [min, max]
        .filter((n): n is number => !!n)
        .map(n => n.toLocaleString('en-US'));
    if (!amounts.length) {
        return '';
    }
    return [
        currency, [...new Set(amounts)].join(' - '), period && `/ ${period}`
    ].filter(Boolean).join(' ');
}

/** The children of an XML element, enough for an RSS <item>. */
export function xmlItems(xml: string): Record<string, string>[] {
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => {
        const fields: Record<string, string> = {};
        const tags = item.matchAll(/<([\w:]+)[^>]*>([\s\S]*?)<\/\1>/g);
        for (const [, name, value] of tags) {
            const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(value);
            fields[name] = cdata
                ? cdata[1].trim()
                : decodeEntities(value.trim());
        }
        return fields;
    });
}
