const MAX_DESCRIPTION = 12_000;

const ENTITIES: Record<string, string> = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ',
    ndash: '\u2013', mdash: '\u2014', hellip: '…', rsquo: '’', lsquo: '‘',
    rdquo: '”', ldquo: '“', bull: '•', middot: '·', copy: '©'
};

export function decodeEntities(text: string): string {
    return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, name: string) => {
        if (name[0] !== '#') {
            return ENTITIES[name.toLowerCase()] ?? match;
        }
        const code = name[1]?.toLowerCase() === 'x'
            ? parseInt(name.slice(2), 16)
            : parseInt(name.slice(1), 10);
        return code > 0 && code <= 0x10ffff
            ? String.fromCodePoint(code)
            : match;
    });
}

export const withoutElements = (html: string, names: string[]): string =>
    html.replace(
        new RegExp(`<(${names.join('|')})\\b[\\s\\S]*?</\\1>`, 'gi'), ''
    );

export function toText(html: string): string {
    const text = withoutElements(html, ['script', 'style'])
        .replace(/<li[^>]*>(\s*<p[^>]*>)?/gi, '\n- ')
        .replace(/<p[^>]*>/gi, '\n\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|h[1-6]|ul|ol|tr|section|blockquote)>/gi, '\n\n')
        .replace(/<\/?[a-z](?:"[^"]*"|'[^']*'|[^'">])*>/gi, '')
        .replace(/<[^>]+>/g, '');
    return decodeEntities(text)
        .replace(/[ \t\r\f\v ]+/g, ' ')
        .replace(/ ?\n ?/g, '\n')
        .replace(/^- ?$/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, MAX_DESCRIPTION);
}
