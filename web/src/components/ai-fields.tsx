import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/field';
import { useModels } from '@/hooks/use-settings';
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

/**
 * Free text, with the models the provider lists to pick from. The list
 * needs the saved key, so it is asked for only when `ready`.
 */
export function ModelField({ provider, ready, value, onChange }: {
    provider: Provider;
    ready: boolean;
    value: string;
    onChange: (model: string) => void;
}) {
    const { t } = useTranslation();
    const id = useId();
    const models = useModels(provider, ready);
    return (
        <div className="space-y-1">
            <Field
                label={t('settings.model')}
                list={id}
                autoComplete="off"
                placeholder={t(provider === 'custom'
                    ? 'settings.modelCustom'
                    : 'settings.modelDefault')}
                value={value}
                onChange={e => onChange(e.target.value)}
            />
            <datalist id={id}>
                {models.data?.map(model => <option key={model} value={model} />)}
            </datalist>
            <p className="text-xs text-muted-foreground">
                {t(models.isError
                    ? 'settings.modelsFailed'
                    : models.data?.length
                        ? 'settings.modelsHint'
                        : ready ? 'settings.modelsNone' : 'settings.modelsNeedKey')}
            </p>
        </div>
    );
}
