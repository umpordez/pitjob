import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { KeyField, SearchKey, type Keys } from '@/components/ai-fields';
import { Field } from '@/components/field';
import { ModelPicker } from '@/components/model-picker';
import { Section } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSaveSettings } from '@/hooks/use-settings';
import { SETUP_KEY } from '@/hooks/use-setup';
import { invalidate } from '@/lib/query-client';
import { isKeyed, PROVIDERS, type Provider, type Settings } from '@shared/settings';
import type { Setup } from '@shared/setup';

export function AiStep({ setup, settings }: { setup: Setup; settings: Settings }) {
    const { t } = useTranslation();
    const save = useSaveSettings();
    const picked = useRef(false);
    const [changing, setChanging] = useState(false);
    const [provider, setProvider] = useState<Provider>(settings.provider);
    const [keys, setKeys] = useState<Keys>({});
    const [url, setUrl] = useState(settings.custom_url);
    const [model, setModel] = useState(settings.model);

    const auto = settings.provider === 'none' && setup.suggested !== 'none';
    useEffect(() => {
        if (auto && !picked.current) {
            picked.current = true;
            save.mutate({ provider: setup.suggested }, {
                onSuccess: () => invalidate(SETUP_KEY)
            });
        }
    });

    if (auto) {
        return <Skeleton className="h-12" />;
    }
    if (settings.provider !== 'none' && !changing) {
        return (
            <div className="space-y-2">
                <p className="flex items-start gap-2 py-1 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-go" />
                    <span className="min-w-0 flex-1">
                        {t('welcome.using', { provider: t(`providers.${settings.provider}`) })}
                        {!settings.can_search && (
                            <span className="block text-xs text-muted-foreground">
                                {t('welcome.noSearch')}
                            </span>
                        )}
                    </span>
                    <button
                        type="button"
                        className="shrink-0 text-primary hover:underline"
                        onClick={() => setChanging(true)}
                    >
                        {t('welcome.change')}
                    </button>
                </p>
                {!settings.can_search && <SearchKey settings={settings} />}
            </div>
        );
    }

    const typed = isKeyed(provider) ? keys[`${provider}_key`]?.trim() : '';
    const incomplete = provider === 'custom'
        ? !url.trim() || !model.trim()
        : isKeyed(provider) && !settings.has_key[provider] && !typed;

    function saveProvider() {
        save.mutate({
            provider,
            model: model.trim(),
            ...provider === 'custom' && { custom_url: url.trim() },
            ...typed && { [`${provider}_key`]: typed }
        }, {
            onSuccess: () => {
                invalidate(SETUP_KEY);
                setKeys({});
                setChanging(false);
            }
        });
    }

    return (
        <Section title={t('welcome.pickAi')}>
            <div className="space-y-3">
                {PROVIDERS.filter(option => option !== 'none').map(option => {
                    const missing = option === 'claudeCode' && !setup.found.claude_code;
                    return (
                        <label key={option} className="flex items-start gap-3 text-sm">
                            <input
                                type="radio"
                                name="welcome-provider"
                                className="mt-1"
                                checked={provider === option}
                                disabled={missing}
                                onChange={() => {
                                    setProvider(option);
                                    setModel('');
                                }}
                            />
                            <span>
                                <span className="font-medium">{t(`providers.${option}`)}</span>
                                <span className="block text-xs text-muted-foreground">
                                    {t(missing
                                        ? 'providerHints.claudeCodeMissing'
                                        : `providerHints.${option}`)}
                                </span>
                            </span>
                        </label>
                    );
                })}
                {provider === 'custom' && (
                    <Field
                        label={t('settings.customUrl')}
                        type="url"
                        placeholder="http://localhost:11434/v1"
                        value={url}
                        onChange={e => setUrl(e.target.value)}
                    />
                )}
                {isKeyed(provider) && (
                    <KeyField
                        provider={provider}
                        settings={settings}
                        keys={keys}
                        onChange={setKeys}
                    />
                )}
                {provider === 'custom' && (
                    <Field
                        label={t('settings.model')}
                        placeholder={t('settings.modelCustom')}
                        value={model}
                        onChange={e => setModel(e.target.value)}
                    />
                )}
                {provider === 'claudeCode' && (
                    <ModelPicker provider={provider} value={model} onChange={setModel} />
                )}
                <div className="flex items-center gap-3">
                    <Button
                        size="sm"
                        disabled={save.isPending || provider === 'none' || incomplete}
                        onClick={saveProvider}
                    >
                        {t(save.isPending ? 'common.saving' : 'welcome.useThis')}
                    </Button>
                    <p className="text-xs text-muted-foreground">{t('welcome.noAi')}</p>
                </div>
            </div>
        </Section>
    );
}
