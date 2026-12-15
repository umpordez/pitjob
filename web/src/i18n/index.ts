/**
 * i18n setup. Which languages exist: ./locales/index.ts.
 *
 * First visit uses the browser language; a choice made in the language
 * menu is saved and wins from then on. fetchApi() sends the current
 * language, so API messages come translated too.
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import {
    DEFAULT_LOCALE,
    matchLocale,
    resources,
    type Locale,
    type Messages
} from './locales';

const STORAGE_KEY = 'ui-locale';

function syncDocument(): void {
    document.documentElement.lang = getCurrentLocale();
}

i18n.on('languageChanged', syncDocument);

void i18n
    .use(initReactI18next)
    .init({
        resources,
        lng: matchLocale(
            localStorage.getItem(STORAGE_KEY) ?? navigator.language
        ),
        fallbackLng: DEFAULT_LOCALE,
        interpolation: { escapeValue: false }
    });

export function getCurrentLocale(): Locale {
    return matchLocale(i18n.language);
}

export async function setLocale(locale: Locale): Promise<void> {
    localStorage.setItem(STORAGE_KEY, locale);
    await i18n.changeLanguage(locale);
}

export default i18n;

export * from './locales';

declare module 'i18next' {
    interface CustomTypeOptions {
        defaultNS: 'translation';
        resources: { translation: Messages };
    }
}
