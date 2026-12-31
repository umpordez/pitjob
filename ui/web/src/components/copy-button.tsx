import { Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useCopy } from '@/hooks/use-copy';

export function CopyButton({ text, about, quiet = false }: {
    text: string;
    about: string;
    quiet?: boolean;
}) {
    const { t } = useTranslation();
    const copy = useCopy();
    return (
        <Button
            type="button"
            size="sm"
            variant={quiet ? 'ghost' : 'outline'}
            title={quiet ? t('jobs.copy') : undefined}
            aria-label={`${t('jobs.copy')}: ${about}`}
            onClick={() => void copy(text)}
        >
            <Copy />
            {!quiet && t('jobs.copy')}
        </Button>
    );
}
