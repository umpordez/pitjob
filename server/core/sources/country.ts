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

export const countryName = (location: string): string =>
    NAMES.of(countryCode(location) || 'ZZ') ?? '';
