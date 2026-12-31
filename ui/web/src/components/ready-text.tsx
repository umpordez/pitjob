import { Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TextSize } from '@/components/text-size';
import { Button } from '@/components/ui/button';
import { useCopy } from '@/hooks/use-copy';

export function ReadyText({ title, text }: { title: string; text: string }) {
    const { t } = useTranslation();
    const copy = useCopy();
    const name = title || t('chat.readyText');
    return (
        <section aria-label={name} className="rounded-lg border bg-background">
            <header className="sticky -top-4 flex items-center gap-3 rounded-t-lg border-b bg-background py-2 pl-3 pr-2">
                <h3 className="min-w-0 flex-1 break-words text-sm font-semibold">{name}</h3>
                <Button
                    type="button"
                    size="sm"
                    aria-label={`${t('jobs.copy')}: ${name}`}
                    onClick={() => void copy(text)}
                >
                    <Copy />
                    {t('jobs.copy')}
                </Button>
            </header>
            <div className="space-y-2 p-3">
                <p className="whitespace-pre-wrap break-words leading-relaxed">{text}</p>
                <TextSize text={text} />
            </div>
        </section>
    );
}
