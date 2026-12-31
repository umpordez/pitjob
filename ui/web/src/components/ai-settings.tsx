import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { SearchKey } from '@/components/ai-fields';
import { ConnectForm } from '@/components/connect-form';
import { ModelPicker } from '@/components/model-picker';
import { Tag } from '@/components/page';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/hooks/use-confirm';
import { useChangeSettings, useSaveSettings, useTestAi } from '@/hooks/use-settings';
import { cn } from '@/lib/utils';
import { isKeyed, PROVIDERS, type Provider, type Settings } from '@shared/settings';

const ORDER = [...PROVIDERS.filter(provider => provider !== 'none'), 'none'] as Provider[];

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

export function AiSettings({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    const test = useTestAi();
    const [open, setOpen] = useState<Provider>(settings.provider);

    function pickProvider(provider: Provider) {
        setOpen(provider);
        const { provider: before, model } = settings;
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

    return (
        <ul className="divide-y border-t">
            {ORDER.map(provider => {
                const used = provider === settings.provider;
                const missing = provider === 'claudeCode' && !settings.has_claude_code;
                return (
                    <li key={provider}>
                        <button
                            type="button"
                            aria-expanded={provider === 'none' ? undefined : open === provider}
                            aria-current={used || undefined}
                            onClick={() => pickProvider(provider)}
                            className="flex w-full items-center gap-3 py-3 text-left hover:bg-background"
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
                            <ProviderStatus provider={provider} settings={settings} />
                        </button>
                        {open === provider && provider !== 'none' && !missing && (
                            <div className="space-y-5 pb-5 pt-1 sm:pl-7">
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
                                            {test.error && (
                                                <span className="text-destructive">
                                                    {test.error.message}
                                                </span>
                                            )}
                                            {test.data}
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

function ProviderStatus({ provider, settings }: {
    provider: Provider;
    settings: Settings;
}) {
    const { t } = useTranslation();
    if (provider === settings.provider) {
        return <Tag tone="action">{t('settings.inUse')}</Tag>;
    }
    switch (provider) {
        case 'none':
            return null;
        case 'claudeCode':
            return settings.has_claude_code
                ? <Tag tone="go">{t('settings.ready')}</Tag>
                : <Tag>{t('settings.notFound')}</Tag>;
        case 'custom':
            return settings.custom_url
                ? <Tag tone="go">{t('settings.needsModel')}</Tag>
                : <Tag>{t('settings.needsAddress')}</Tag>;
        default:
            return settings.has_key[provider]
                ? <Tag tone="go">{t('settings.ready')}</Tag>
                : <Tag>{t('settings.needsKey')}</Tag>;
    }
}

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

function Scorer({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    const [asking, setAsking] = useState(false);
    const deepseek = settings.deepseek_scores && settings.has_key.deepseek;

    function scoreWith(deepseek_scores: boolean) {
        setAsking(false);
        change.mutate({ deepseek_scores });
    }

    return (
        <fieldset className="space-y-2 text-sm">
            <legend className="pb-2 font-medium">{t('settings.scorer')}</legend>
            <label className="flex items-center gap-2">
                <input
                    type="radio"
                    name="scorer"
                    checked={!deepseek && !asking}
                    onChange={() => scoreWith(false)}
                />
                {t('settings.scorerSame', { provider: t(`providers.${settings.provider}`) })}
            </label>
            <label className="flex items-center gap-2">
                <input
                    type="radio"
                    name="scorer"
                    checked={deepseek || asking}
                    onChange={() => settings.has_key.deepseek
                        ? scoreWith(true)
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
                        onDone={() => scoreWith(true)}
                    />
                </div>
            )}
        </fieldset>
    );
}
