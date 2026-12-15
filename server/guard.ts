// Checks in code what a prompt can only ask for: that a rewrite did
// not bring in facts, and that a quote is really in the text.

// Numbers, and words that look like names: capitalized, or with a
// digit, dot or symbol inside ("Node.js", "OAuth2", "C#").
const FACT = new RegExp([
    '\\d[\\d.,%+kKmM]*',
    '\\p{Lu}[\\p{L}\\d]*(?:[.#+/-][\\p{L}\\d]+)*',
    '\\p{L}+[.#+\\d][\\p{L}\\d.#+]*'
].join('|'), 'gu');

function facts(text: string): Set<string> {
    return new Set((text.match(FACT) ?? []).map(fact =>
        fact.toLowerCase().replace(/[.,]+$/, '')));
}

/**
 * Numbers and names that are in the rewrite and not in the original.
 * A word that only gained a capital at the start of a sentence is not
 * new, so the comparison ignores case against every word of the
 * original.
 */
export function addedFacts(original: string, rewrite: string): string[] {
    const known = facts(original);
    const words = new Set(original.toLowerCase().split(/[^\p{L}\d.#+-]+/u));
    return [...facts(rewrite)].filter(fact =>
        fact.length > 1 && !known.has(fact) && !words.has(fact));
}

/**
 * The piece of `text` a quote refers to, as it is written there: a
 * model copies a line break as a space, and curly quotes as straight.
 */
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
