import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { isKeyed, SearchKey } from '@/components/ai-fields';
import { ConnectForm } from '@/components/connect-form';
import { ModelPicker } from '@/components/model-picker';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/hooks/use-confirm';
import { useChangeSettings, useSaveSettings, useTestAi } from '@/hooks/use-settings';
import { cn } from '@/lib/utils';
import { PROVIDERS, type Provider, type Settings } from '@shared/settings';

// "No AI" is the way out, so it goes last.
const ORDER = [...PROVIDERS.filter(provider => provider !== 'none'), 'none'] as Provider[];

/** It has what it needs to answer. */
function isConnected(provider: Provider, settings: Settings): boolean {
    switch (provider) {
        case 'none':
            return true;
        case 'claudeCode':
            return settings.has_claude_code;
        case 'custom':
            return !!settings.custom_url;
        default:
            return settings.has_key[provider];
    }
}

/**
 * One row per AI. A click on one that is ready puts it to use; on one
 * that is not, it opens what is missing and the AI in use stays.
 */
export function AiSettings({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    const test = useTestAi();
    const [open, setOpen] = useState<Provider>(settings.provider);

    function choose(provider: Provider) {
        setOpen(provider);
        const { provider: before, model } = settings;
        // A server of your own is put to use by picking its model.
        if (provider === before || provider === 'custom'
            || !isConnected(provider, settings)) {
            return;
        }
        test.reset();
        change.mutate({ provider, model: '' });
        toast(t('settings.nowUsing', { provider: t(`providers.${provider}`) }), {
            action: {
                label: t('common.undo'),
                onClick: () => {
                    change.mutate({ provider: before, model });
                    setOpen(before);
                }
            }
        });
    }

    function statusOf(provider: Provider): string {
        if (provider === settings.provider) {
            return t('settings.inUse');
        }
        if (provider === 'none') {
            return '';
        }
        if (isConnected(provider, settings)) {
            return t(provider === 'custom' ? 'settings.needsModel' : 'settings.ready');
        }
        if (provider === 'claudeCode') {
            return t('settings.notFound');
        }
        return t(provider === 'custom' ? 'settings.needsAddress' : 'settings.needsKey');
    }

    return (
        <ul className="divide-y rounded-md border bg-card">
            {ORDER.map(provider => {
                const used = provider === settings.provider;
                const connected = isConnected(provider, settings);
                const missing = provider === 'claudeCode' && !connected;
                return (
                    <li key={provider}>
                        <button
                            type="button"
                            aria-expanded={provider === 'none' ? undefined : open === provider}
                            aria-current={used || undefined}
                            onClick={() => choose(provider)}
                            className="flex w-full items-center gap-3 rounded-md px-4 py-3 text-left hover:bg-accent"
                        >
                            <span
                                aria-hidden
                                className={cn(
                                    'h-4 w-4 shrink-0 rounded-full border border-muted-foreground',
                                    used && 'border-[5px] border-primary'
                                )}
                            />
                            <span className="min-w-0 flex-1">
                                <span className="block font-medium">
                                    {t(`providers.${provider}`)}
                                </span>
                                <span className="block text-sm text-muted-foreground">
                                    {t(missing
                                        ? 'providerHints.claudeCodeMissing'
                                        : `providerHints.${provider}`)}
                                </span>
                            </span>
                            <span
                                className={cn(
                                    'shrink-0 text-sm',
                                    used
                                        ? 'font-medium text-primary'
                                        : connected ? 'text-go' : 'text-muted-foreground'
                                )}
                            >
                                {statusOf(provider)}
                            </span>
                        </button>
                        {open === provider && provider !== 'none' && !missing && (
                            <div className="space-y-5 pb-5 pl-11 pr-4 pt-1">
                                <Details
                                    provider={provider}
                                    settings={settings}
                                    onModel={model => {
                                        test.reset();
                                        change.mutate({ provider, model });
                                    }}
                                />
                                {used && provider === 'custom' && (
                                    <SearchKey settings={settings} />
                                )}
                                {used && provider !== 'deepseek' && (
                                    <Scorer settings={settings} />
                                )}
                                {used && (
                                    <div className="flex flex-wrap items-center gap-3 text-sm">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={test.isPending || change.isPending}
                                            onClick={() => test.mutate()}
                                        >
                                            {t(test.isPending
                                                ? 'settings.testing'
                                                : 'settings.test')}
                                        </Button>
                                        <p role="status" className="min-w-0 flex-1 break-words">
                                            {!test.isPending && (test.error
                                                ? (
                                                    <span className="text-destructive">
                                                        {test.error.message}
                                                    </span>
                                                )
                                                : test.data)}
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}

/** The key, then the model: what is missing comes first. */
function Details({ provider, settings, onModel }: {
    provider: Provider;
    settings: Settings;
    onModel: (model: string) => void;
}) {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const save = useSaveSettings();
    const [replacing, setReplacing] = useState(false);
    const used = provider === settings.provider;

    if (isKeyed(provider) && (replacing || !isConnected(provider, settings))) {
        return (
            <div className="space-y-2">
                <ConnectForm
                    provider={provider}
                    settings={settings}
                    use
                    onDone={() => setReplacing(false)}
                />
                {replacing && (
                    <button
                        type="button"
                        className="text-sm text-muted-foreground hover:underline"
                        onClick={() => setReplacing(false)}
                    >
                        {t('common.cancel')}
                    </button>
                )}
            </div>
        );
    }

    async function removeKey() {
        if (!isKeyed(provider) || !await confirm({
            title: t('settings.removeKeyTitle'),
            description: t('settings.removeKeyBody', {
                provider: t(`providers.${provider}`)
            }),
            confirmLabel: t('settings.removeKey'),
            variant: 'destructive'
        })) {
            return;
        }
        save.mutate({
            [`${provider}_key`]: '',
            ...used && { provider: 'none' as const, model: '' },
            ...provider === 'deepseek' && { deepseek_scores: false }
        });
    }

    return (
        <>
            <ModelPicker
                key={provider}
                provider={provider}
                value={used ? settings.model : ''}
                onChange={onModel}
            />
            {isKeyed(provider) && (
                <div className="flex gap-4 text-sm">
                    <button
                        type="button"
                        className="text-primary hover:underline"
                        onClick={() => setReplacing(true)}
                    >
                        {t(provider === 'custom'
                            ? 'settings.changeServer'
                            : 'settings.replaceKey')}
                    </button>
                    {settings.has_key[provider] && (
                        <button
                            type="button"
                            className="text-muted-foreground hover:text-destructive hover:underline"
                            onClick={() => void removeKey()}
                        >
                            {t('settings.removeKey')}
                        </button>
                    )}
                </div>
            )}
        </>
    );
}

/** Scoring reads hundreds of jobs, so it can go to a cheaper AI. */
function Scorer({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    const [asking, setAsking] = useState(false);
    const deepseek = settings.deepseek_scores && settings.has_key.deepseek;
    const pickDeepseek = () => change.mutate({ deepseek_scores: true });
    return (
        <fieldset className="space-y-2 text-sm">
            <legend className="pb-2 font-medium">{t('settings.scorer')}</legend>
            <label className="flex items-center gap-2">
                <input
                    type="radio"
                    name="scorer"
                    checked={!deepseek && !asking}
                    onChange={() => {
                        setAsking(false);
                        change.mutate({ deepseek_scores: false });
                    }}
                />
                {t('settings.scorerSame', { provider: t(`providers.${settings.provider}`) })}
            </label>
            <label className="flex items-center gap-2">
                <input
                    type="radio"
                    name="scorer"
                    checked={deepseek || asking}
                    onChange={() => settings.has_key.deepseek
                        ? pickDeepseek()
                        : setAsking(true)}
                />
                <span>
                    {t('settings.scorerDeepseek')}
                    <span className="ml-2 text-xs text-muted-foreground">
                        {t('settings.scorerDeepseekHint')}
                    </span>
                </span>
            </label>
            {asking && (
                <div className="pl-6 pt-1">
                    <ConnectForm
                        provider="deepseek"
                        settings={settings}
                        use={false}
                        onDone={() => {
                            setAsking(false);
                            pickDeepseek();
                        }}
                    />
                </div>
            )}
        </fieldset>
    );
}
