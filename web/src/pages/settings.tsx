import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { isKeyed, KeyField, ModelField, type Keys } from '@/components/ai-fields';
import { Field } from '@/components/field';
import { PageHeader, Section } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useSaveSettings, useSettings, useTestAi } from '@/hooks/use-settings';
import {
    PROVIDERS,
    SEARCHERS,
    type Settings,
    type SettingsChanges
} from '@shared/settings';

export default function SettingsPage() {
    const { t } = useTranslation();
    const { data: settings } = useSettings();
    return (
        <div className="mx-auto max-w-3xl space-y-6">
            <PageHeader title={t('settings.title')} />
            {settings ? <SettingsForm settings={settings} /> : <Skeleton className="h-96" />}
        </div>
    );
}

// Mounts once the settings are here, so the form starts with them.
function SettingsForm({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const save = useSaveSettings();
    const test = useTestAi();
    const [values, setValues] = useState(() => ({
        provider: settings.provider,
        model: settings.model,
        custom_url: settings.custom_url,
        deepseek_scores: settings.deepseek_scores,
        sources: settings.sources,
        boards: settings.boards,
        auto_hours: settings.auto_hours
    }));
    // Keys never come back from the server: empty means "keep the saved one".
    const [keys, setKeys] = useState<Keys>({});
    const change = (changes: Partial<typeof values>) =>
        setValues(current => ({ ...current, ...changes }));

    const allIds = settings.all_sources.map(source => source.id);
    const checked = values.sources.length ? values.sources : allIds;
    const hasDeepseek = settings.has_key.deepseek || !!keys.deepseek_key;
    const { provider } = values;
    const isClaude = SEARCHERS.includes(provider);
    // The list is asked with what is saved, not with what is being typed.
    const canList = provider === settings.provider && (
        provider === 'claudeCode'
        || (provider === 'custom' && !!settings.custom_url)
        || (isKeyed(provider) && provider !== 'custom' && settings.has_key[provider])
    );

    function toggleSource(id: string) {
        const next = checked.includes(id)
            ? checked.filter(other => other !== id)
            : [...checked, id];
        // Saved empty when everything is on, so new sources come in checked.
        change({ sources: next.length === allIds.length ? [] : next });
    }

    function changes(): SettingsChanges {
        const typed = Object.fromEntries(
            Object.entries(keys).filter(([, key]) => key?.trim())
        );
        return { ...values, ...typed };
    }

    function handleSave(then?: () => void) {
        save.mutate(changes(), {
            onSuccess: () => {
                setKeys({});
                if (then) {
                    then();
                } else {
                    toast.success(t('settings.saved'));
                }
            }
        });
    }

    return (
        <form
            className="space-y-6"
            onSubmit={e => {
                e.preventDefault();
                handleSave();
            }}
        >
            <Section title={t('settings.ai')} subtitle={t('settings.aiHint')}>
                <div className="space-y-4 p-4">
                    <div className="space-y-3">
                        {PROVIDERS.map(provider => {
                            const missing = provider === 'claudeCode'
                                && !settings.has_claude_code;
                            return (
                                <label key={provider} className="flex items-start gap-3 text-sm">
                                    <input
                                        type="radio"
                                        name="provider"
                                        className="mt-1"
                                        checked={values.provider === provider}
                                        disabled={missing}
                                        onChange={() => change({ provider, model: '' })}
                                    />
                                    <span>
                                        <span className="font-medium">
                                            {t(`providers.${provider}`)}
                                        </span>
                                        <span className="block text-xs text-muted-foreground">
                                            {t(missing
                                                ? 'providerHints.claudeCodeMissing'
                                                : `providerHints.${provider}`)}
                                        </span>
                                    </span>
                                </label>
                            );
                        })}
                    </div>

                    {provider !== 'none' && (
                        <div className="grid gap-4 sm:grid-cols-2">
                            {provider === 'custom' && (
                                <div className="space-y-1 sm:col-span-2">
                                    <Field
                                        label={t('settings.customUrl')}
                                        type="url"
                                        placeholder="http://localhost:11434/v1"
                                        value={values.custom_url}
                                        onChange={e => change({ custom_url: e.target.value })}
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        {t('settings.customUrlHint')}
                                    </p>
                                </div>
                            )}
                            {isKeyed(provider) && (
                                <KeyField
                                    provider={provider}
                                    settings={settings}
                                    keys={keys}
                                    onChange={setKeys}
                                />
                            )}
                            <ModelField
                                provider={provider}
                                ready={canList}
                                value={values.model}
                                onChange={model => change({ model })}
                            />
                        </div>
                    )}

                    {isClaude && (
                        <div className="space-y-3 rounded-md border p-3">
                            <KeyField
                                provider="deepseek"
                                settings={settings}
                                keys={keys}
                                onChange={setKeys}
                            />
                            <label className="flex items-start gap-3 text-sm">
                                <input
                                    type="checkbox"
                                    className="mt-1"
                                    checked={values.deepseek_scores && hasDeepseek}
                                    disabled={!hasDeepseek}
                                    onChange={e => change({ deepseek_scores: e.target.checked })}
                                />
                                <span>
                                    <span className="font-medium">{t('settings.deepseekScores')}</span>
                                    <span className="block text-xs text-muted-foreground">
                                        {t(hasDeepseek
                                            ? 'settings.deepseekScoresHint'
                                            : 'settings.deepseekScoresOff')}
                                    </span>
                                </span>
                            </label>
                        </div>
                    )}

                    <div className="space-y-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={
                                save.isPending || test.isPending || values.provider === 'none'
                            }
                            onClick={() => handleSave(() => test.mutate())}
                        >
                            {t(test.isPending ? 'settings.testing' : 'settings.test')}
                        </Button>
                        <p className="text-xs text-muted-foreground">{t('settings.testHint')}</p>
                        {test.data !== undefined && !test.isPending && (
                            <p className="whitespace-pre-wrap rounded-md bg-muted/40 p-3 text-sm">
                                {test.data}
                            </p>
                        )}
                        {test.error && !test.isPending && (
                            <p className="text-sm text-destructive">{test.error.message}</p>
                        )}
                    </div>
                </div>
            </Section>

            <Section title={t('settings.sources')} subtitle={t('settings.sourcesHint')}>
                <div className="grid gap-2 p-4 sm:grid-cols-2">
                    {settings.all_sources.map(source => (
                        <label key={source.id} className="flex items-center gap-3 text-sm">
                            <input
                                type="checkbox"
                                checked={checked.includes(source.id)}
                                // Nothing checked would be saved as "all".
                                disabled={checked.length === 1 && checked[0] === source.id}
                                onChange={() => toggleSource(source.id)}
                            />
                            <span className="flex-1">{source.label}</span>
                            <a
                                href={source.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs text-muted-foreground hover:underline"
                            >
                                {new URL(source.url).hostname}
                            </a>
                        </label>
                    ))}
                </div>
            </Section>

            <Section title={t('settings.boards')} subtitle={t('settings.boardsHint')}>
                <div className="p-4">
                    <Textarea
                        rows={5}
                        className="font-mono"
                        aria-label={t('settings.boards')}
                        placeholder={'greenhouse:acme\nlever:acme\nashby:acme'}
                        value={values.boards}
                        onChange={e => change({ boards: e.target.value })}
                    />
                </div>
            </Section>

            <Section title={t('settings.auto')} subtitle={t('settings.autoHint')}>
                <div className="max-w-40 p-4">
                    <Field
                        label={t('settings.autoHours')}
                        type="number"
                        min={0}
                        max={168}
                        value={values.auto_hours}
                        onChange={e => change({ auto_hours: Number(e.target.value) || 0 })}
                    />
                </div>
            </Section>

            <Button type="submit" disabled={save.isPending}>
                {t(save.isPending ? 'common.saving' : 'common.save')}
            </Button>
        </form>
    );
}
