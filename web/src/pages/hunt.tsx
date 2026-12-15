import { useEffect, useState } from 'react';
import { Radar, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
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
    running: 'bg-primary/15 text-primary',
    done: 'bg-go/15 text-go',
    failed: 'bg-blocker/15 text-blocker',
    stopped: 'bg-accent text-muted-foreground'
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

            <div className="space-y-4">
                <div className="space-y-2">
                    {OPTIONS.map(option => {
                        const disabled = (option === 'web' && !canWeb)
                            || (option === 'score' && !hasAi);
                        return (
                            <label key={option} className="flex items-start gap-3">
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
                                    <span className="block text-sm text-muted-foreground">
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
                            <th className="py-2 pr-3 font-normal">{t('hunt.when')}</th>
                            <th className="py-2 pr-3 font-normal">{t('hunt.status')}</th>
                            <th className="p-2 text-right font-normal">{t('hunt.found')}</th>
                            <th className="p-2 text-right font-normal">{t('hunt.created')}</th>
                            <th className="p-2 text-right font-normal">{t('hunt.scored')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data?.rows.map(hunt => (
                            <tr
                                key={hunt.id}
                                onClick={() => setPicked(hunt.id)}
                                className={cn(
                                    'cursor-pointer border-b last:border-0 hover:bg-accent/50',
                                    hunt.id === shownId && 'bg-card'
                                )}
                            >
                                <td className="py-2 pr-3">{formatDateTime(hunt.utc_created_on)}</td>
                                <td className="py-2 pr-3"><StatusPill status={hunt.status} /></td>
                                <td className="p-2 text-right tabular-nums">{hunt.found}</td>
                                <td className="p-2 text-right tabular-nums">{hunt.created}</td>
                                <td className="p-2 text-right tabular-nums">{hunt.scored}</td>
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
        <span className={cn('rounded-sm px-2 py-0.5 text-sm', STATUS_COLORS[status])}>
            {t(`huntStatus.${status}`)}
        </span>
    );
}

/** "4 min" or "50 s": how long a hunt ran, or has been running. */
function duration(hunt: Hunt): string {
    const end = hunt.utc_finished_on ? new Date(hunt.utc_finished_on).getTime() : Date.now();
    const seconds = Math.max(0, Math.round((end - new Date(hunt.utc_created_on).getTime()) / 1000));
    return seconds < 90 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}

/** What one hunt did: four numbers, with the rest a click away. */
function HuntView({ hunt }: { hunt: Hunt }) {
    const { t } = useTranslation();
    const failed = hunt.sources.filter(source => source.error).length;
    const last = hunt.log.at(-1);
    const numbers = [
        [t('hunt.found'), hunt.found],
        [t('hunt.created'), hunt.created],
        [t('hunt.scored'), hunt.scored],
        [t('hunt.took'), duration(hunt)]
    ];
    return (
        <Section
            title={formatDateTime(hunt.utc_created_on)}
            action={<StatusPill status={hunt.status} />}
        >
            {hunt.error && <p className="pb-3 text-destructive">{hunt.error}</p>}
            <dl className="flex flex-wrap gap-x-10 gap-y-3">
                {numbers.map(([label, value]) => (
                    <div key={label}>
                        <dt className="text-sm text-muted-foreground">{label}</dt>
                        <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
                    </div>
                ))}
            </dl>
            {hunt.status === 'running' && last && (
                <p className="pt-3 text-muted-foreground" role="status">{last.text}</p>
            )}
            {hunt.status !== 'running' && hunt.created > 0 && (
                <p className="pt-3">
                    <Link to="/jobs" className="text-primary hover:underline">
                        {t('hunt.toInbox')}
                    </Link>
                </p>
            )}

            <details className="pt-4" open={hunt.status === 'running'}>
                <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
                    {failed
                        ? t('hunt.detailsFailed', { count: failed })
                        : t('hunt.details')}
                </summary>
                {hunt.sources.length > 0 && (
                    <table className="mt-3 w-full text-sm">
                        <thead>
                            <tr className="border-b text-left text-muted-foreground">
                                <th className="py-2 pr-3 font-normal">{t('hunt.source')}</th>
                                <th className="p-2 text-right font-normal">{t('hunt.read')}</th>
                                <th className="p-2 text-right font-normal">{t('hunt.kept')}</th>
                                <th className="p-2 font-normal">{t('hunt.error')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {hunt.sources.map(source => (
                                <tr key={source.id} className="border-b last:border-0">
                                    <td className="py-2 pr-3">{source.id}</td>
                                    <td className="p-2 text-right tabular-nums">{source.read}</td>
                                    <td className="p-2 text-right tabular-nums">{source.kept}</td>
                                    <td className="p-2 text-destructive">{source.error}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {/* Newest on top, so a running hunt needs no scrolling. */}
                <ol className="mt-3 max-h-80 space-y-1 overflow-y-auto text-sm">
                    {[...hunt.log].reverse().map((line, index) => (
                        <li
                            key={hunt.log.length - index}
                            className={cn('flex gap-3', line.level === 'error' && 'text-destructive')}
                        >
                            <span className="shrink-0 tabular-nums text-muted-foreground">
                                {new Date(line.at).toLocaleTimeString()}
                            </span>
                            <span className="whitespace-pre-wrap break-words">{line.text}</span>
                        </li>
                    ))}
                    {!hunt.log.length && (
                        <li className="text-muted-foreground">{t('hunt.noLog')}</li>
                    )}
                </ol>
            </details>
        </Section>
    );
}
