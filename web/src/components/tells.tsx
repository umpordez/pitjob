import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { findTells, tellLevel, type TellLevel } from '@shared/tells';

const LEVEL_COLORS: Record<TellLevel, string> = {
    clean: 'text-muted-foreground',
    some: 'text-maybe',
    heavy: 'text-blocker'
};

/**
 * One line: what in this text is worth a second look. It never says a
 * machine wrote it: one sign proves nothing.
 */
export function TellSummary({ text }: { text: string }) {
    const { t } = useTranslation();
    const tells = findTells(text);
    const level = tellLevel(text, tells);
    if (!tells.length) {
        return (
            <p className="text-xs text-muted-foreground">
                {`${t('resume.tells')}: ${t('resume.noTells')}`}
            </p>
        );
    }
    // Strong signs first, each wording once.
    const quotes = new Map<string, boolean>();
    for (const tell of tells) {
        const quote = tell.quote.trim();
        quotes.set(quote, (quotes.get(quote) ?? true) && tell.kind === 'weak');
    }
    return (
        <p className={cn('text-xs', LEVEL_COLORS[level])}>
            {`${t('resume.tells')}: ${t(`tellLevels.${level}`)} `}
            {[...quotes].sort((a, b) => Number(a[1]) - Number(b[1])).map(([quote, weak]) => (
                <mark
                    key={quote}
                    className={cn(
                        'mr-1 rounded-sm bg-current/10 px-1 text-inherit',
                        !weak && 'font-semibold'
                    )}
                >
                    {quote}
                </mark>
            ))}
        </p>
    );
}
