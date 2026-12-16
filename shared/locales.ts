/** The languages of the app, with the name that the AI knows them by. */
export const LANGUAGES = {
    en: { name: 'English', flag: '🇺🇸', inEnglish: 'English' },
    'pt-BR': {
        name: 'Português', flag: '🇧🇷', inEnglish: 'Brazilian Portuguese'
    },
    es: { name: 'Español', flag: '🇪🇸', inEnglish: 'Spanish' }
};

export type Locale = keyof typeof LANGUAGES;

export const LOCALES = Object.keys(LANGUAGES) as Locale[];
