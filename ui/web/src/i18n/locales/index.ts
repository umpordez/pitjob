import {
    LANGUAGES,
    LOCALES,
    type Locale
} from '../../../../../server/shared/locales.js';
import en from './en';
import es from './es';
import ptBR from './pt-BR';

export const DEFAULT_LOCALE = 'en';

export type Messages = typeof en;

export { LANGUAGES, LOCALES, type Locale };

export const resources: Record<Locale, { translation: Messages }> = {
    en: { translation: en },
    'pt-BR': { translation: ptBR },
    es: { translation: es }
};

export function matchLocale(tag?: string | null): Locale {
    const wanted = (tag ?? '').toLowerCase();
    const language = wanted.split('-')[0];
    return LOCALES.find(l => l.toLowerCase() === wanted)
        ?? LOCALES.find(l => l.split('-')[0] === language)
        ?? DEFAULT_LOCALE;
}
