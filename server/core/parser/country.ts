import { splitOn, withoutStart } from '#shared/parser/clean.js';

const NAMES = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const CODES = new Map(LETTERS.flatMap(a => LETTERS.map(b => a + b))
    .flatMap(code => {
        const name = NAMES.of(code);
        return name ? [[name.toLowerCase(), code] as const] : [];
    }));

const NAMES_BY_CODE = new Map(
    [...CODES.values()].map(code => [code, NAMES.of(code) ?? ''])
);

export const nameOfCode = (code: string): string =>
    NAMES_BY_CODE.get(code.toUpperCase()) ?? '';

export function countryCode(location: string): string {
    return location.split(',').reverse()
        .map(part => CODES.get(part.trim().toLowerCase()))
        .find(code => !!code) ?? '';
}

const BETWEEN_PLACES = [
    ',', ';', '/', '|', '(', ')', '·', ' - ', ' \u2013 ', ' or ', ' and '
];

export const countriesIn = (location: string): string[] =>
    splitOn(location, BETWEEN_PLACES)
        .map(part => withoutStart(part.trim(), ['remote in ', 'remote ']))
        .map(countryCode).filter(Boolean);

export const countryName = (location: string): string =>
    nameOfCode(countryCode(location));
