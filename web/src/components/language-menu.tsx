import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { LANGUAGES, LOCALES, matchLocale, setLocale } from '@/i18n';

/** Hidden when the app speaks a single language. */
export function LanguageMenu() {
    const { t, i18n } = useTranslation();

    if (LOCALES.length < 2) {
        return null;
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 text-muted-foreground"
                    title={t('common.language')}
                    aria-label={t('common.language')}
                >
                    <Languages />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                {LOCALES.map(locale => (
                    <DropdownMenuItem
                        key={locale}
                        lang={locale}
                        onClick={() => setLocale(locale)}
                        className={matchLocale(i18n.language) === locale
                            ? 'font-semibold' : undefined}
                    >
                        <span className="mr-2">{LANGUAGES[locale].flag}</span>
                        {LANGUAGES[locale].name}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
