import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/field';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { ProfileInput } from '@shared/profile';

type Personal = Pick<ProfileInput, 'video' | 'voice'>;

const TONES = ['short', 'warm', 'formal', 'numbers'] as const;

const withScheme = (url: string) =>
    !url || /^https?:\/\//i.test(url) ? url : `https://${url}`;

export function VideoField({ value, onChange }: {
    value: string;
    onChange: (video: string) => void;
}) {
    const { t } = useTranslation();
    return (
        <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
                <Field
                    type="url"
                    label={t('profile.video')}
                    placeholder="https://www.loom.com/share/..."
                    value={value}
                    onChange={e => onChange(e.target.value)}
                    onBlur={() => onChange(withScheme(value.trim()))}
                />
            </div>
            {URL.canParse(value) && (
                <Button asChild variant="outline" size="icon">
                    <a
                        href={withScheme(value)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={t('profile.videoOpen')}
                        title={t('profile.videoOpen')}
                    >
                        <ExternalLink />
                    </a>
                </Button>
            )}
        </div>
    );
}

export function VoiceField({ value, onChange }: {
    value: string;
    onChange: (voice: string) => void;
}) {
    const { t } = useTranslation();
    return (
        <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
                {TONES.map(tone => {
                    const text = t(`profile.tones.${tone}.text`);
                    const isOn = value.includes(text);
                    return (
                        <Button
                            key={tone}
                            type="button"
                            size="sm"
                            variant="outline"
                            aria-pressed={isOn}
                            className={isOn ? 'border-primary text-primary' : undefined}
                            onClick={() => onChange(isOn
                                ? value.replace(text, '').replace(/ {2,}/g, ' ').trim()
                                : [value.trim(), text].filter(Boolean).join(' '))}
                        >
                            {t(`profile.tones.${tone}.name`)}
                        </Button>
                    );
                })}
            </div>
            <Textarea
                rows={4}
                aria-label={t('profile.voice')}
                value={value}
                onChange={e => onChange(e.target.value)}
            />
        </div>
    );
}

export function PersonalFields({ value, onChange }: {
    value: Personal;
    onChange: (changes: Partial<Personal>) => void;
}) {
    const { t } = useTranslation();
    return (
        <div className="space-y-4">
            <VideoField value={value.video} onChange={video => onChange({ video })} />
            <div className="space-y-1.5">
                <p className="text-sm font-medium">{t('profile.voice')}</p>
                <VoiceField value={value.voice} onChange={voice => onChange({ voice })} />
            </div>
        </div>
    );
}
