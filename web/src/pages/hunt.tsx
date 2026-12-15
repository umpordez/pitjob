import { useEffect, useState } from 'react';
import { Radar, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PageHeader, Section } from '@/components/page';
import { Button } from '@/components/ui/button';
import { useHunt, useHunts, useStartHunt, useStopHunt } from '@/hooks/use-hunts';
import { useSettings } from '@/hooks/use-settings';
import { invalidate } from '@/lib/query-client';
import { cn, formatDateTime } from '@/lib/utils';
import type { Hunt, HuntInput, HuntStatus } from '@shared/hunts';
import { SEARCHERS } from '@shared/settings';

const STATUS_COLORS: Record<HuntStatus, string> = {
    running: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
    done: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
    failed: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
    stopped: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300'
};

const OPTIONS = ['sources', 'web', 'score'] as const;

export default function HuntPage() {
    const { t } = useTranslation();
    const { data } = useHunts();
    const { data: settings } = useSettings();
    const start = useStartHunt();
    const stop = useStopHunt();
    const [input, setInput] = useState<HuntInput>({
        sources: true, web: true, score: true
    });
    // The hunt on screen: the one clicked in the history, or the latest.
    const [picked, setPicked] = useState<string>();
    const shownId = picked ?? data?.rows[0]?.id;
    const { data: polled } = useHunt(shownId);
    const shown = polled ?? data?.rows.find(hunt => hunt.id === shownId);

    const hasAi = !!settings && settings.provider !== 'none';
    const canWeb = hasAi && SEARCHERS.includes(settings.provider);
    const wanted: HuntInput = {
        sources: input.sources,
        web: input.web && canWeb,
        score: input.score && hasAi
    };
    const running = data?.running || shown?.status === 'running';

    // When a hunt ends there are new jobs, and the history changed.
    const status = polled?.status;
    useEffect(() => {
        if (status && status !== 'running') {
            invalidate(['hunts', 'list'], ['jobs']);
        }
    }, [status]);

    function handleStart() {
        start.mutate(wanted, {
            onSuccess: ({ hunt }) => {
                setPicked(hunt.id);
                toast.success(t('hunt.started'));
            }
        });
    }

    return (
        <div className="space-y-6">
            <PageHeader title={t('hunt.title')} subtitle={t('hunt.subtitle')} />

            <div className="space-y-4 rounded-lg border p-4">
                <div className="space-y-2">
                    {OPTIONS.map(option => {
                        const disabled = (option === 'web' && !canWeb)
                            || (option === 'score' && !hasAi);
                        return (
                            <label key={option} className="flex items-start gap-3 text-sm">
                                <input
                                    type="checkbox"
                                    className="mt-1"
                                    checked={wanted[option]}
                                    disabled={disabled}
                                    onChange={e => setInput({
                                        ...input, [option]: e.target.checked
                                    })}
                                />
                                <span>
                                    <span className="font-medium">{t(`hunt.${option}`)}</span>
                                    <span className="block text-xs text-muted-foreground">
                                        {t(disabled ? `hunt.${option}Off` : `hunt.${option}Hint`)}
                                    </span>
                                </span>
                            </label>
                        );
                    })}
                </div>
                <div className="flex gap-2">
                    <Button
                        disabled={
                            running || start.isPending || !Object.values(wanted).some(Boolean)
                        }
                        onClick={handleStart}
                    >
                        <Radar />
                        {t(running ? 'hunt.running' : 'hunt.now')}
                    </Button>
                    {shown?.status === 'running' && (
                        <Button
                            variant="outline"
                            disabled={stop.isPending}
                            onClick={() => stop.mutate(shown.id)}
                        >
                            <Square />
                            {t('hunt.stop')}
                        </Button>
                    )}
                </div>
            </div>

            {shown && <HuntView hunt={shown} />}

            <Section title={t('hunt.history')}>
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b text-left text-muted-foreground">
                            <th className="p-3 font-medium">{t('hunt.when')}</th>
                            <th className="p-3 font-medium">{t('hunt.status')}</th>
                            <th className="p-3 text-right font-medium">{t('hunt.found')}</th>
                            <th className="p-3 text-right font-medium">{t('hunt.created')}</th>
                            <th className="p-3 text-right font-medium">{t('hunt.scored')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data?.rows.map(hunt => (
                            <tr
                                key={hunt.id}
                                onClick={() => setPicked(hunt.id)}
                                className={cn(
                                    'cursor-pointer border-b last:border-0 hover:bg-muted/30',
                                    hunt.id === shownId && 'bg-muted/50'
                                )}
                            >
                                <td className="p-3">{formatDateTime(hunt.utc_created_on)}</td>
                                <td className="p-3"><StatusPill status={hunt.status} /></td>
                                <td className="p-3 text-right tabular-nums">{hunt.found}</td>
                                <td className="p-3 text-right tabular-nums">{hunt.created}</td>
                                <td className="p-3 text-right tabular-nums">{hunt.scored}</td>
                            </tr>
                        ))}
                        {data && !data.rows.length && (
                            <tr>
                                <td colSpan={5} className="p-8 text-center text-muted-foreground">
                                    {t('hunt.empty')}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </Section>
        </div>
    );
}

function StatusPill({ status }: { status: HuntStatus }) {
    const { t } = useTranslation();
    return (
        <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', STATUS_COLORS[status])}>
            {t(`huntStatus.${status}`)}
        </span>
    );
}

/** What one hunt did: its numbers, each source, and its log. */
function HuntView({ hunt }: { hunt: Hunt }) {
    const { t } = useTranslation();
    return (
        <Section
            title={formatDateTime(hunt.utc_created_on)}
            subtitle={t('hunt.totals', {
                found: hunt.found, created: hunt.created, scored: hunt.scored
            })}
            action={<StatusPill status={hunt.status} />}
        >
            {hunt.error && (
                <p className="border-b p-3 text-sm text-destructive">{hunt.error}</p>
            )}
            {hunt.sources.length > 0 && (
                <table className="w-full border-b text-sm">
                    <thead>
                        <tr className="border-b text-left text-muted-foreground">
                            <th className="p-3 font-medium">{t('hunt.source')}</th>
                            <th className="p-3 text-right font-medium">{t('hunt.read')}</th>
                            <th className="p-3 text-right font-medium">{t('hunt.kept')}</th>
                            <th className="p-3 font-medium">{t('hunt.error')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {hunt.sources.map(source => (
                            <tr key={source.id} className="border-b last:border-0">
                                <td className="p-3">{source.id}</td>
                                <td className="p-3 text-right tabular-nums">{source.read}</td>
                                <td className="p-3 text-right tabular-nums">{source.kept}</td>
                                <td className="p-3 text-destructive">{source.error}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {/* Newest on top, so a running hunt needs no scrolling. */}
            <ol className="max-h-80 space-y-1 overflow-y-auto p-3 font-mono text-xs">
                {[...hunt.log].reverse().map((line, index) => (
                    <li
                        key={hunt.log.length - index}
                        className={cn('flex gap-3', line.level === 'error' && 'text-destructive')}
                    >
                        <span className="shrink-0 text-muted-foreground">
                            {new Date(line.at).toLocaleTimeString()}
                        </span>
                        <span className="whitespace-pre-wrap break-words">{line.text}</span>
                    </li>
                ))}
                {!hunt.log.length && (
                    <li className="text-muted-foreground">{t('hunt.noLog')}</li>
                )}
            </ol>
        </Section>
    );
}
