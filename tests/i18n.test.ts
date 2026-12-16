import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOCALES, matchLocale, resources } from '../web/src/i18n/locales/index.js';

/** Every text by its path: "jobs.title". */
function flat(node: object, path = ''): [string, string][] {
    return Object.entries(node).flatMap(([key, value]) =>
        typeof value === 'string'
            ? [[`${path}${key}`, value] as [string, string]]
            : flat(value as object, `${path}${key}.`));
}

const names = (text: string) =>
    [...text.matchAll(/\{\{(\w+)\}\}/g)].map(([, name]) => name).sort();

// That no text is missing is for tsc: see Messages. This is for what
// goes inside them.
const english = new Map(flat(resources.en.translation));

for (const locale of LOCALES) {
    test(`i18n: ${locale} fills the same blanks as English`, () => {
        const texts = flat(resources[locale].translation);
        assert.equal(texts.length, english.size);
        for (const [path, text] of texts) {
            assert.ok(text.trim(), path);
            assert.deepEqual(names(text), names(english.get(path)!), path);
        }
    });
}

test('i18n: the language of the browser, or English', () => {
    assert.equal(matchLocale('pt-PT'), 'pt-BR');
    assert.equal(matchLocale('es-MX'), 'es');
    assert.equal(matchLocale('de-DE'), 'en');
    assert.equal(matchLocale(null), 'en');
});
