const NAMES = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const CODES = new Map(LETTERS.flatMap(a => LETTERS.map(b => a + b))
    .flatMap(code => {
        const name = NAMES.of(code);
        return name ? [[name.toLowerCase(), code] as const] : [];
    }));

export function countryCode(location: string): string {
    return location.split(',').reverse()
        .map(part => CODES.get(part.trim().toLowerCase()))
        .find(code => !!code) ?? '';
}

export const countriesIn = (location: string): string[] => location
    .split(/[,;/|()·]|\s[-\u2013]\s|\sor\s|\sand\s/)
    .map(part => countryCode(part.trim().replace(/^remote\s+(?:in\s+)?/i, '')))
    .filter(Boolean);

export const countryName = (location: string): string =>
    NAMES.of(countryCode(location) || 'ZZ') ?? '';
