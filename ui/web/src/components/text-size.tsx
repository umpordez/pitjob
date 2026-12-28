import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/lib/utils';

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

export function TextSize({ text }: { text: string }) {
    const { t } = useTranslation();
    return (
        <p className="text-xs tabular-nums text-muted-foreground">
            {t('kit.words', { count: words(text) })}
            {' · '}
            {t('kit.chars', { chars: formatNumber(text.length) })}
        </p>
    );
}
