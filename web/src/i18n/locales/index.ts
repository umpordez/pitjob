// Languages this app speaks. To add one: copy a file next to this one,
// translate it and list it here in the three places below.
import en from './en';
import es from './es';
import ptBR from './pt-BR';

export const DEFAULT_LOCALE = 'en';

// The default language defines the keys: tsc reports any other
// language that is missing one.
export type Messages = typeof en;

export const LANGUAGES = {
    en: { name: 'English', flag: '🇺🇸' },
    'pt-BR': { name: 'Português', flag: '🇧🇷' },
    es: { name: 'Español', flag: '🇪🇸' }
};

export type Locale = keyof typeof LANGUAGES;

export const LOCALES = Object.keys(LANGUAGES) as Locale[];

export const resources: Record<Locale, { translation: Messages }> = {
    en: { translation: en },
    'pt-BR': { translation: ptBR },
    es: { translation: es }
};

/** Best language for a device / browser tag: "pt-PT" → "pt-BR". */
export function matchLocale(tag?: string | null): Locale {
    const wanted = (tag ?? '').toLowerCase();
    const language = wanted.split('-')[0];
    return LOCALES.find(l => l.toLowerCase() === wanted)
        ?? LOCALES.find(l => l.split('-')[0] === language)
        ?? DEFAULT_LOCALE;
}
