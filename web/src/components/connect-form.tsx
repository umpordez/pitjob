import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { KeyField, type Keys } from '@/components/ai-fields';
import { Field } from '@/components/field';
import { Button } from '@/components/ui/button';
import { useConnect } from '@/hooks/use-settings';
import type { Keyed, Settings } from '@shared/settings';

const KEY_PAGES: Partial<Record<Keyed, string>> = {
    anthropic: 'https://platform.claude.com/settings/keys',
    openai: 'https://platform.openai.com/api-keys',
    gemini: 'https://aistudio.google.com/apikey',
    deepseek: 'https://platform.deepseek.com/api_keys'
};

// The usual ones, so nobody has to look the address up.
const SERVERS = [
    ['Ollama', 'http://localhost:11434/v1'],
    ['LM Studio', 'http://localhost:1234/v1'],
    ['OpenRouter', 'https://openrouter.ai/api/v1'],
    ['Groq', 'https://api.groq.com/openai/v1']
] as const;

/** Asks for what a provider needs, and checks it before saving. */
export function ConnectForm({ provider, settings, use, onDone }: {
    provider: Keyed;
    settings: Settings;
    /** Make it the AI of the app too. */
    use: boolean;
    onDone?: () => void;
}) {
    const { t } = useTranslation();
    const connect = useConnect();
    const [keys, setKeys] = useState<Keys>({});
    const [url, setUrl] = useState(settings.custom_url);
    const custom = provider === 'custom';
    const key = keys[`${provider}_key`]?.trim() ?? '';
    const incomplete = custom ? !url.trim() : !key;

    function send(unchecked: boolean) {
        connect.mutate({
            provider, key, use, unchecked,
            ...custom && { custom_url: url.trim() }
        }, { onSuccess: onDone });
    }

    return (
        <form
            className="max-w-lg space-y-3"
            onSubmit={e => {
                e.preventDefault();
                send(false);
            }}
        >
            {custom && (
                <div className="space-y-2">
                    <Field
                        label={t('settings.customUrl')}
                        type="url"
                        required
                        placeholder="http://localhost:11434/v1"
                        value={url}
                        onChange={e => setUrl(e.target.value)}
                    />
                    <div className="flex flex-wrap gap-1">
                        {SERVERS.map(([name, address]) => (
                            <button
                                key={name}
                                type="button"
                                aria-pressed={url === address}
                                onClick={() => setUrl(address)}
                                className="rounded-sm bg-accent px-2 py-0.5 text-sm hover:text-primary aria-pressed:text-primary"
                            >
                                {name}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <KeyField
                provider={provider}
                settings={settings}
                keys={keys}
                onChange={setKeys}
            />
            <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" size="sm" disabled={incomplete || connect.isPending}>
                    {t(connect.isPending ? 'settings.connecting' : 'settings.connect')}
                </Button>
                {KEY_PAGES[provider] && (
                    <a
                        href={KEY_PAGES[provider]}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                    >
                        {t('settings.getKey')}
                        <ExternalLink className="h-3 w-3" />
                    </a>
                )}
            </div>
            {connect.error && !connect.isPending ? (
                <div role="alert" className="space-y-1 text-sm">
                    <p className="break-words text-destructive">{connect.error.message}</p>
                    <button
                        type="button"
                        className="text-primary hover:underline"
                        onClick={() => send(true)}
                    >
                        {t('settings.saveUnchecked')}
                    </button>
                </div>
            ) : (
                <p className="text-xs text-muted-foreground">{t('settings.connectHint')}</p>
            )}
        </form>
    );
}
