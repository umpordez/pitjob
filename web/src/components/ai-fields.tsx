import { useTranslation } from 'react-i18next';
import { Field } from '@/components/field';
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
