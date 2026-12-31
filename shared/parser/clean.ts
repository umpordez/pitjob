const MAX_KEBAB_CHARS = 50;

export const withoutAccents = (text: string): string =>
    text.normalize('NFD').replace(/\p{M}/gu, '');

export const oneLine = (text: string): string => text.replace(/\s+/g, ' ');

export const lettersOnly = (text: string): string =>
    text.toLowerCase().replace(/[^a-z0-9]+/g, '');

export const withoutParentheses = (text: string): string =>
    text.replace(/\([^)]*\)/g, '');

export function splitParentheses(text: string): [string, string] {
    const whole = text.trim();
    const open = whole.indexOf('(');
    return open > 0 && whole.endsWith(')')
        ? [whole.slice(0, open), whole.slice(open + 1, -1)]
        : ['', ''];
}

function withoutEnd(text: string, marks: string): string {
    let end = text.length;
    while (end > 0 && marks.includes(text.charAt(end - 1))) {
        end--;
    }
    return text.slice(0, end);
}

export function withoutEdges(text: string, marks: string): string {
    const whole = withoutEnd(text, marks);
    let start = 0;
    while (start < whole.length && marks.includes(whole.charAt(start))) {
        start++;
    }
    return whole.slice(start);
}

export const wordsOf = (text: string): string[] =>
    withoutAccents(text).toLowerCase().split(/[^a-z0-9+#.]+/)
        .map(word => withoutEnd(word, '.')).filter(Boolean);

export const splitOn = (text: string, separators: string[]): string[] =>
    separators.reduce(
        (parts, separator) => parts.flatMap(part => part.split(separator)),
        [text]
    );

export const isDigits = (text: string | undefined): text is string =>
    !!text && [...text].every(letter => letter >= '0' && letter <= '9');

export function withoutStart(text: string, starts: string[]): string {
    const lower = text.toLowerCase();
    const start = starts.find(one => lower.startsWith(one)) ?? '';
    return text.slice(start.length).trim();
}

export const cut = (text: string, maxChars: number): string =>
    text.trim().slice(0, maxChars);

export const splitWords = (text: string): string[] =>
    text.trim().split(/\s+/).filter(Boolean);

export function kebab(text: string, maxWords = 6): string {
    return splitWords(text.normalize('NFD').toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '').replace(/-/g, ' '))
        .slice(0, maxWords).join('-').slice(0, MAX_KEBAB_CHARS)
        .replace(/-$/, '');
}
