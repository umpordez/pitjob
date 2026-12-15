import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/field';
import { Button } from '@/components/ui/button';
import { useSaveSettings } from '@/hooks/use-settings';
import { KEYED, type Keyed, type Provider, type Settings } from '@shared/settings';

export const isKeyed = (provider: Provider): provider is Keyed =>
    (KEYED as readonly string[]).includes(provider);

/** Keys typed and not saved yet. Empty means "keep the saved one". */
export type Keys = Partial<Record<`${Keyed}_key`, string>>;

/** The key of one provider. A saved key never comes back to show. */
export function KeyField({ provider, settings, keys, onChange }: {
    provider: Keyed;
    settings: Settings;
    keys: Keys;
    onChange: (keys: Keys) => void;
}) {
    const { t } = useTranslation();
    return (
        <Field
            label={t(`keys.${provider}`)}
            type="password"
            autoComplete="off"
            placeholder={t(settings.has_key[provider]
                ? 'settings.keySaved'
                : provider === 'custom' ? 'settings.keyOptional' : 'settings.keyPaste')}
            value={keys[`${provider}_key`] ?? ''}
            onChange={e => onChange({ ...keys, [`${provider}_key`]: e.target.value })}
        />
    );
}

/** What lets an AI with no web search of its own search the web. */
export function SearchKey({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const save = useSaveSettings();
    const [key, setKey] = useState('');
    return (
        <div className="space-y-2">
            <div className="flex items-end gap-2">
                <div className="flex-1">
                    <Field
                        label={t('settings.searchKey')}
                        type="password"
                        autoComplete="off"
                        placeholder={t(settings.has_search_key
                            ? 'settings.keySaved'
                            : 'settings.keyPaste')}
                        value={key}
                        onChange={e => setKey(e.target.value)}
                    />
                </div>
                <Button
                    type="button"
                    variant="outline"
                    className="h-10"
                    disabled={!key.trim() || save.isPending}
                    onClick={() => save.mutate({ search_key: key.trim() }, {
                        onSuccess: () => setKey('')
                    })}
                >
                    {t(save.isPending ? 'common.saving' : 'common.save')}
                </Button>
            </div>
            <p className="text-xs text-muted-foreground">
                {t('settings.searchKeyHint')}
                {' '}
                <a
                    href="https://app.tavily.com"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                    {t('settings.searchKeyGet')}
                    <ExternalLink className="h-3 w-3" />
                </a>
            </p>
        </div>
    );
}
