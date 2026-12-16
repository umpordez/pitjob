import { useState } from 'react';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useModels } from '@/hooks/use-settings';
import { cn } from '@/lib/utils';
import type { Provider } from '@shared/settings';

const CLAUDE_MODELS = ['fable', 'opus', 'sonnet', 'haiku'] as const;

// A short list shows whole; a longer one gets a search.
const SHORT = 8;

/**
 * The models the provider lists, to pick with one click. A name that
 * is not on the list can be typed. Needs the key to be saved already.
 */
export function ModelPicker({ provider, value, onChange }: {
    provider: Provider;
    value: string;
    onChange: (model: string) => void;
}) {
    const { t } = useTranslation();
    const { data, isPending, isError } = useModels(provider, true);
    const [text, setText] = useState('');
    const [changing, setChanging] = useState(false);

    if (isPending) {
        return (
            <p className="text-sm text-muted-foreground">{t('settings.modelsLoading')}</p>
        );
    }

    const models = data?.models ?? [];
    const fallback = data?.fallback;
    const short = !isError && models.length > 0 && models.length <= SHORT;
    const hasDefault = provider !== 'custom';
    const typed = text.trim();
    const shown = models.filter(model =>
        model.toLowerCase().includes(typed.toLowerCase()));
    const nameOf = (model: string) => model || t(
        fallback ? 'settings.modelDefaultNamed' : 'settings.modelDefault',
        { model: fallback }
    );

    function pick(model: string) {
        onChange(model);
        setText('');
        setChanging(false);
    }

    // A long list folds back to the pick; one with nothing picked,
    // and no default to fall on, stays open.
    if (!short && !changing && (value || hasDefault)) {
        return (
            <div className="space-y-1">
                <p className="text-sm font-medium">{t('settings.model')}</p>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="break-all">{nameOf(value)}</span>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setChanging(true)}
                    >
                        {t('settings.modelChange')}
                    </Button>
                </div>
            </div>
        );
    }

    const options = [
        ...hasDefault && !typed ? [''] : [],
        // A saved name the provider does not list still shows as picked.
        ...value && !typed && !models.includes(value) ? [value] : [],
        ...shown
    ];
    return (
        <div className="space-y-2">
            <p className="text-sm font-medium">{t('settings.model')}</p>
            {isError && (
                <p className="text-xs text-muted-foreground">{t('settings.modelsFailed')}</p>
            )}
            {!short && (
                <Input
                    autoFocus={changing}
                    className="h-9"
                    aria-label={t('settings.modelType')}
                    placeholder={models.length
                        ? t('settings.modelSearch', { count: models.length })
                        : t('settings.modelType')}
                    value={text}
                    onChange={e => setText(e.target.value)}
                    onKeyDown={e => {
                        if (e.key === 'Enter' && typed) {
                            e.preventDefault();
                            // One match left is what Enter means.
                            pick(shown.length === 1 ? shown[0] : typed);
                        } else if (e.key === 'Escape') {
                            setText('');
                            setChanging(false);
                        }
                    }}
                />
            )}
            <div
                role="group"
                aria-label={t('settings.model')}
                className={cn(
                    'max-h-72 overflow-y-auto',
                    // A list that scrolls needs to show where it ends.
                    !short && (options.length > 0 || typed) && 'border-y py-1'
                )}
            >
                {options.map(model => {
                    const note = provider === 'claudeCode'
                        && CLAUDE_MODELS.find(name => name === model);
                    return (
                        <button
                            key={model || 'default'}
                            type="button"
                            aria-pressed={model === value}
                            onClick={() => pick(model)}
                            className={cn(
                                'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm',
                                model === value
                                    ? 'bg-primary/10 font-medium text-primary'
                                    : 'hover:bg-accent'
                            )}
                        >
                            <Check
                                className={cn(
                                    'h-4 w-4 shrink-0',
                                    model !== value && 'invisible'
                                )}
                            />
                            <span className={cn('break-all', note && 'w-16 capitalize')}>
                                {nameOf(model)}
                            </span>
                            {note && (
                                <span
                                    className={cn(
                                        'text-xs font-normal',
                                        model !== value && 'text-muted-foreground'
                                    )}
                                >
                                    {t(`claudeModels.${note}`)}
                                </span>
                            )}
                        </button>
                    );
                })}
                {typed && !models.includes(typed) && (
                    <button
                        type="button"
                        onClick={() => pick(typed)}
                        className="w-full break-all rounded-md px-2 py-1.5 pl-8 text-left text-sm text-primary hover:bg-primary/10"
                    >
                        {t('settings.modelUse', { model: typed })}
                    </button>
                )}
            </div>
        </div>
    );
}
