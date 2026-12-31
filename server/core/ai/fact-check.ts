const FACT = new RegExp([
    '\\d[\\d.,%+kKmM]*',
    '\\p{Lu}[\\p{L}\\d]*(?:[.#+/-][\\p{L}\\d]+)*',
    '\\p{L}+[.#+\\d][\\p{L}\\d.#+]*'
].join('|'), 'gu');

function facts(text: string): Set<string> {
    return new Set((text.match(FACT) ?? []).map(fact =>
        fact.toLowerCase().replace(/[.,]+$/, '')));
}

export function addedFacts(original: string, rewrite: string): string[] {
    const known = facts(original);
    const words = new Set(original.toLowerCase().split(/[^\p{L}\d.#+-]+/u));
    return [...facts(rewrite)].filter(fact =>
        fact.length > 1 && !known.has(fact) && !words.has(fact));
}

export function locate(text: string, quote: string): string | null {
    if (text.includes(quote)) {
        return quote;
    }
    const pattern = quote.trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\s+/g, '\\s+')
        .replace(/['‘’]/g, "['‘’]")
        .replace(/["“”]/g, '["“”]');
    return pattern ? text.match(new RegExp(pattern))?.[0] ?? null : null;
}

const MAX_ANGLES = 2;

export function askedAngles(
    posting: string, angles: { asked: string; say: string }[]
): string[] {
    return angles
        .filter(({ asked, say }) => say.trim() && asked.trim().includes(' ')
            && locate(posting, asked.trim()))
        .slice(0, MAX_ANGLES).map(({ say }) => say.trim());
}
