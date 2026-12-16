import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Choices } from '@/components/choices';
import { useTheme } from '@/components/theme-provider';
import { MODES, PALETTES, type Palette } from '@/lib/themes';
import { cn } from '@/lib/utils';

export function ThemeSettings() {
    const { t } = useTranslation();
    const { mode, isDark, palette, setMode, setPalette } = useTheme();
    const palettes = Object.keys(PALETTES) as Palette[];
    return (
        <div className="space-y-4">
            <Choices
                label={t('settings.mode')}
                options={MODES.map(one => ({ value: one, label: t(`settings.modes.${one}`) }))}
                value={mode}
                onChange={setMode}
            />
            <div
                role="group"
                aria-label={t('settings.theme')}
                className="grid grid-cols-2 gap-3 sm:grid-cols-4"
            >
                {palettes.map(one => (
                    <button
                        key={one}
                        type="button"
                        aria-pressed={one === palette}
                        onClick={() => setPalette(one)}
                        className={cn(
                            'overflow-hidden rounded-md border text-left text-sm',
                            one === palette
                                ? 'border-primary bg-primary/10 font-medium text-primary'
                                : 'hover:bg-accent'
                        )}
                    >
                        <Preview palette={one} isDark={isDark} />
                        <span className="flex items-center justify-between px-3 py-2">
                            {one === 'contrast' ? t('settings.contrast') : PALETTES[one]}
                            {one === palette && <Check className="h-4 w-4" />}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}

/**
 * A job of the inbox in the colors of the theme. It uses the variables
 * directly: classes such as bg-background keep the colors of the page.
 */
function Preview({ palette, isDark }: { palette: Palette; isDark: boolean }) {
    return (
        <span
            aria-hidden
            data-theme={palette}
            className={cn('block p-3', isDark && 'dark')}
            style={{ background: 'var(--background)' }}
        >
            <span
                className="flex items-center gap-2 rounded-sm border p-2"
                style={{ background: 'var(--raised)', borderColor: 'var(--line)' }}
            >
                <span className="text-xs font-semibold" style={{ color: 'var(--go)' }}>95</span>
                <span className="flex-1 space-y-1.5">
                    <span
                        className="block h-1.5 w-4/5 rounded-sm"
                        style={{ background: 'var(--text)' }}
                    />
                    <span
                        className="block h-1.5 w-1/2 rounded-sm"
                        style={{ background: 'var(--quiet)' }}
                    />
                </span>
                <span
                    className="h-4 w-4 rounded-sm"
                    style={{ background: 'var(--action)' }}
                />
            </span>
            <span className="flex gap-1.5 pt-2">
                {['action', 'go', 'maybe', 'blocker'].map(color => (
                    <span
                        key={color}
                        className="h-1.5 flex-1 rounded-sm"
                        style={{ background: `var(--${color})` }}
                    />
                ))}
            </span>
        </span>
    );
}
