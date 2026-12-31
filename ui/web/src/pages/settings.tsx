import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { AiSettings } from '@/components/ai-settings';
import { BoardSettings } from '@/components/board-settings';
import { Choices } from '@/components/choices';
import { McpSettings } from '@/components/mcp-settings';
import { Columns, PageHeader, Section } from '@/components/page';
import { byResults, SourceTable } from '@/components/source-table';
import { useTheme } from '@/components/theme-provider';
import { ThemeSettings } from '@/components/theme-settings';
import { Skeleton } from '@/components/ui/skeleton';
import { useMcp } from '@/hooks/use-mcp';
import {
    useAgencies, useChangeSettings, useKeepAgencies, useSettings, useSourceStats
} from '@/hooks/use-settings';
import { getCurrentLocale, LANGUAGES, LOCALES, setLocale } from '@/i18n';
import { PALETTES } from '@/lib/themes';
import { readBoards } from '@shared/boards';
import type { Settings } from '@shared/settings';

const HOURS = [0, 3, 6, 12, 24];

export default function SettingsPage() {
    const { t } = useTranslation();
    const { data: settings } = useSettings();
    const { hash, key } = useLocation();
    const loaded = !!settings;

    useEffect(() => {
        if (loaded && hash) {
            document.getElementById(hash.slice(1))?.scrollIntoView();
        }
    }, [loaded, hash, key]);

    return (
        <div className="space-y-4">
            <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
            {settings ? (
                <>
                    <Contents settings={settings} />
                    <Columns
                        side={(
                            <>
                                <Part id="sources"><SiteSettings settings={settings} /></Part>
                                <Part id="boards">
                                    <Section
                                        title={t('settings.boards')}
                                        subtitle={t('settings.boardsHint')}
                                    >
                                        <BoardSettings settings={settings} />
                                    </Section>
                                </Part>
                                <AgencySettings settings={settings} />
                            </>
                        )}
                    >
                        <Part id="appearance">
                            <Section title={t('settings.appearance')}>
                                <ThemeSettings />
                            </Section>
                        </Part>
                        <Part id="language">
                            <Section title={t('settings.language')}>
                                <Choices
                                    label={t('settings.language')}
                                    options={LOCALES.map(value => ({
                                        value, label: LANGUAGES[value].name
                                    }))}
                                    value={getCurrentLocale()}
                                    onChange={locale => void setLocale(locale)}
                                />
                            </Section>
                        </Part>
                        <Part id="ai">
                            <Section title={t('settings.ai')}>
                                <AiSettings settings={settings} />
                            </Section>
                        </Part>
                        <Part id="auto"><AutoSettings settings={settings} /></Part>
                        <Part id="mcp">
                            <Section title={t('mcp.title')} subtitle={t('mcp.hint')}>
                                <McpSettings />
                            </Section>
                        </Part>
                        <Part id="dev"><DevSettings settings={settings} /></Part>
                    </Columns>
                </>
            ) : <Skeleton className="h-96" />}
        </div>
    );
}

function Part({ id, children }: { id: string; children: ReactNode }) {
    return <div id={id} className="scroll-mt-24">{children}</div>;
}

function Contents({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const { palette } = useTheme();
    const { data: mcp } = useMcp();
    const { all_sources: sites, auto_hours: hours, sources } = settings;
    const parts = [
        ['appearance', palette === 'contrast' ? t('settings.contrast') : PALETTES[palette]],
        ['language', LANGUAGES[getCurrentLocale()].name],
        ['ai', t(`providers.${settings.provider}`)],
        ['auto', [
            hours > 0 && t('settings.autoEvery', { count: hours }),
            settings.morning_search && t('settings.autoMorning')
        ].filter(Boolean).join(', ') || t('settings.autoOff')],
        ['sources', t('settings.sourcesOn', {
            on: sources.length || sites.length, all: sites.length
        })],
        ['boards', t('settings.boardsFollowing', { count: readBoards(settings.boards).length })],
        ['mcp', mcp?.up ? t('mcp.up') : t('mcp.count', { count: mcp?.tools.length ?? 0 })],
        ['dev', settings.dev_mode ? t('settings.devOn') : t('settings.autoOff')]
    ] as const;
    return (
        <nav
            aria-label={t('settings.contents')}
            className="sticky top-0 z-10 bg-background py-2"
        >
            <ul className="flex overflow-x-auto rounded-lg border bg-card p-1">
                {parts.map(([id, value]) => (
                    <li key={id} className="max-w-44 flex-auto whitespace-nowrap">
                        <Link
                            to={`#${id}`}
                            className="block rounded-md px-3 py-1.5 hover:bg-accent"
                        >
                            <span className="block text-sm font-medium">
                                {id === 'mcp' ? t('mcp.title') : t(`settings.${id}`)}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground" title={value}>
                                {value}
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    );
}

function SiteSettings({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    const { data: stats } = useSourceStats();
    const { all_sources: sites, sources } = settings;
    const on = sources.length ? sources : sites.map(({ id }) => id);

    function toggleSite(id: string) {
        const next = on.includes(id)
            ? on.filter(other => other !== id)
            : [...on, id];
        change.mutate({ sources: next.length === sites.length ? [] : next });
    }

    return (
        <Section
            title={t('settings.sources')}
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
                    const last = on.length === 1 && !off;
                    return (
                        <input
                            type="checkbox"
                            aria-label={name}
                            className="mt-0.5 h-4 w-4"
                            checked={!off}
                            disabled={last}
                            title={last ? t('settings.lastOne') : undefined}
                            onChange={() => toggleSite(id)}
                        />
                    );
                }}
            />
        </Section>
    );
}

function AgencySettings({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const { data: agencies } = useAgencies();
    const keep = useKeepAgencies();
    const { kept_agencies: kept } = settings;
    if (!agencies?.length) {
        return null;
    }
    return (
        <Section title={t('settings.agencies')} subtitle={t('settings.agenciesHint')}>
            <ul className="divide-y">
                {agencies.map(({ name, label, jobs, kept: on }) => (
                    <li key={name}>
                        <label className="flex items-center gap-3 py-2">
                            <input
                                type="checkbox"
                                className="h-4 w-4"
                                checked={on}
                                disabled={keep.isPending}
                                onChange={() => keep.mutate(on
                                    ? kept.filter(other => other !== name)
                                    : [...kept, name])}
                            />
                            <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
                            <span className="text-sm text-muted-foreground">
                                {t('settings.agencyJobs', { count: jobs })}
                            </span>
                        </label>
                    </li>
                ))}
            </ul>
        </Section>
    );
}

function AutoSettings({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    const hours = settings.auto_hours;
    const options = [...new Set([...HOURS, hours])].sort((a, b) => a - b);
    return (
        <Section title={t('settings.auto')} subtitle={t('settings.autoHint')}>
            <Choices
                label={t('settings.auto')}
                options={options.map(value => ({
                    value,
                    label: value
                        ? t('settings.autoEvery', { count: value })
                        : t('settings.autoOff')
                }))}
                value={hours}
                onChange={value => change.mutate({ auto_hours: value })}
            />
            <label className="mt-3 flex items-center gap-3">
                <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={settings.morning_search}
                    disabled={change.isPending}
                    onChange={event => change.mutate({
                        morning_search: event.target.checked
                    })}
                />
                <span>{t('settings.autoMorning')}</span>
            </label>
        </Section>
    );
}

function DevSettings({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    return (
        <Section title={t('settings.dev')} subtitle={t('settings.devHint')}>
            <label className="flex items-center gap-3">
                <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={settings.dev_mode}
                    disabled={change.isPending}
                    onChange={event => change.mutate({ dev_mode: event.target.checked })}
                />
                <span>{t('settings.devMode')}</span>
            </label>
        </Section>
    );
}
