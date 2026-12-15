import { useTranslation } from 'react-i18next';
import { AiSettings } from '@/components/ai-settings';
import { BoardSettings } from '@/components/board-settings';
import { PageHeader, Section } from '@/components/page';
import { byResults, SourceTable } from '@/components/source-table';
import { Skeleton } from '@/components/ui/skeleton';
import { useChangeSettings, useSettings, useSourceStats } from '@/hooks/use-settings';
import { cn } from '@/lib/utils';
import type { Settings } from '@shared/settings';

const HOURS = [0, 3, 6, 12, 24];

/** Everything here saves as it changes: there is no save button. */
export default function SettingsPage() {
    const { t } = useTranslation();
    const { data: settings } = useSettings();
    return (
        <div className="mx-auto max-w-3xl space-y-8">
            <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
            {settings ? (
                <>
                    <Section title={t('settings.ai')} subtitle={t('settings.aiHint')}>
                        <AiSettings settings={settings} />
                    </Section>
                    <SiteSettings settings={settings} />
                    <Section title={t('settings.boards')} subtitle={t('settings.boardsHint')}>
                        <BoardSettings settings={settings} />
                    </Section>
                    <AutoSettings settings={settings} />
                </>
            ) : <Skeleton className="h-96" />}
        </div>
    );
}

function SiteSettings({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    const { data: stats } = useSourceStats();
    const { all_sources: sites, sources } = settings;
    const on = sources.length ? sources : sites.map(({ id }) => id);

    function toggle(id: string) {
        const next = on.includes(id)
            ? on.filter(other => other !== id)
            : [...on, id];
        // Saved empty when everything is on, so new sites come in on.
        change.mutate({ sources: next.length === sites.length ? [] : next });
    }

    return (
        <Section
            title={t('settings.sources')}
            subtitle={t('settings.sourcesHint')}
            action={(
                <div className="flex gap-3 text-sm">
                    {on.length < sites.length && (
                        <button
                            type="button"
                            className="text-primary hover:underline"
                            onClick={() => change.mutate({ sources: [] })}
                        >
                            {t('settings.allOn')}
                        </button>
                    )}
                    <span className="text-muted-foreground">
                        {t('settings.sourcesOn', { on: on.length, all: sites.length })}
                    </span>
                </div>
            )}
        >
            <SourceTable
                title={t('settings.site')}
                stats={stats}
                rows={byResults(sites, stats).map(({ id, label, url }) => ({
                    id, url, name: label,
                    note: new URL(url).hostname.replace(/^www\./, ''),
                    off: !on.includes(id)
                }))}
                before={({ id, name, off }) => {
                    // None on would be saved as all on.
                    const last = on.length === 1 && !off;
                    return (
                        <input
                            type="checkbox"
                            aria-label={name}
                            className="mt-0.5 h-4 w-4"
                            checked={!off}
                            disabled={last}
                            title={last ? t('settings.lastOne') : undefined}
                            onChange={() => toggle(id)}
                        />
                    );
                }}
            />
        </Section>
    );
}

function AutoSettings({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    const hours = settings.auto_hours;
    // Any number could be typed here before: it stays as an option.
    const options = [...new Set([...HOURS, hours])].sort((a, b) => a - b);
    return (
        <Section title={t('settings.auto')} subtitle={t('settings.autoHint')}>
            <div role="group" aria-label={t('settings.auto')} className="flex flex-wrap gap-2">
                {options.map(option => (
                    <button
                        key={option}
                        type="button"
                        aria-pressed={option === hours}
                        onClick={() => change.mutate({ auto_hours: option })}
                        className={cn(
                            'h-9 rounded-md border px-3 text-sm',
                            option === hours
                                ? 'border-primary font-medium text-primary'
                                : 'hover:bg-accent'
                        )}
                    >
                        {option
                            ? t('settings.autoEvery', { count: option })
                            : t('settings.autoOff')}
                    </button>
                ))}
            </div>
        </Section>
    );
}
