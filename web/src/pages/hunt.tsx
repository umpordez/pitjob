import { useEffect, useState } from 'react';
import { ExternalLink, Radar, RefreshCw, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ago } from '@/components/job-facts';
import { PageHeader, Section } from '@/components/page';
import { ScoreBadge } from '@/components/score-badge';
import { Button } from '@/components/ui/button';
import { useHunt, useHunts, useStartHunt, useStopHunt } from '@/hooks/use-hunts';
import { useJobs } from '@/hooks/use-jobs';
import { useProfile } from '@/hooks/use-profile';
import { useSettings } from '@/hooks/use-settings';
import { invalidate } from '@/lib/query-client';
import { cn, formatDateTime } from '@/lib/utils';
import type { Hunt, HuntStatus } from '@shared/hunts';
import { SEARCHERS } from '@shared/settings';

const STATUS_COLORS: Record<HuntStatus, string> = {
    running: 'bg-primary/15 text-primary',
    done: 'bg-go/15 text-go',
    failed: 'bg-blocker/15 text-blocker',
    stopped: 'bg-accent text-muted-foreground'
};

const WAYS = [
    { id: 'quick', web: false, icon: RefreshCw },
    { id: 'deep', web: true, icon: Radar }
] as const;
const BEST = 6;

/** LinkedIn's own search: remote, the last 7 days, newest first. */
function linkedInSearch(title: string, place: string): string {
    return 'https://www.linkedin.com/jobs/search/?' + new URLSearchParams({
        keywords: title, location: place, f_WT: '2', f_TPR: 'r604800', sortBy: 'DD'
    });
}

export default function HuntPage() {
    const { t } = useTranslation();
    const { data } = useHunts();
    const { data: settings } = useSettings();
    const { data: profile } = useProfile();
    const start = useStartHunt();
    const stop = useStopHunt();
    // The hunt on screen: the one clicked in the history, or the latest.
    const [picked, setPicked] = useState<string>();
    const shownId = picked ?? data?.rows[0]?.id;
    const { data: polled } = useHunt(shownId);
    const shown = polled ?? data?.rows.find(hunt => hunt.id === shownId);

    const hasAi = !!settings && settings.provider !== 'none';
    const canWeb = hasAi && SEARCHERS.includes(settings.provider);
    const running = data?.running || shown?.status === 'running';

    // When a hunt ends there are new jobs, and the history changed.
    const status = polled?.status;
    useEffect(() => {
        if (status && status !== 'running') {
            invalidate(['hunts', 'list'], ['jobs']);
        }
    }, [status]);

    function handleStart(web: boolean) {
        start.mutate({ sources: true, web, score: hasAi }, {
            onSuccess: ({ hunt }) => {
                setPicked(hunt.id);
                toast.success(t('hunt.started'));
            }
        });
    }

    return (
        <div className="space-y-6">
            <PageHeader title={t('hunt.title')} subtitle={t('hunt.subtitle')} />

            {running ? (
                <div className="flex flex-wrap items-center gap-3">
                    <p className="flex-1 text-muted-foreground">{t('hunt.leave')}</p>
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
            ) : (
                <div className="divide-y border-y">
                    {WAYS.map(({ id, web, icon: Icon }) => (
                        <div key={id} className="flex flex-wrap items-center gap-4 py-4">
                            <div className="min-w-64 flex-1">
                                <h2 className="font-semibold">{t(`hunt.${id}`)}</h2>
                                <p className="text-sm text-muted-foreground">
                                    {t(web && !canWeb ? 'hunt.deepOff' : `hunt.${id}Hint`)}
                                </p>
                            </div>
                            <Button
                                variant={web ? 'outline' : 'default'}
                                disabled={start.isPending || (web && !canWeb)}
                                aria-label={t(`hunt.${id}`)}
                                onClick={() => handleStart(web)}
                            >
                                <Icon />
                                {t('hunt.start')}
                            </Button>
                        </div>
                    ))}
                </div>
            )}
            <p className="text-sm text-muted-foreground">
                {settings && !hasAi && `${t('hunt.noScore')} `}
                <Link to="/settings" className="text-primary hover:underline">
                    {t('hunt.follows')}
                </Link>
            </p>

            {shown && <HuntView hunt={shown} latest={shown.id === data?.rows[0]?.id} />}

            {!!profile?.titles.length && (
                <Section title={t('hunt.linkedin')} subtitle={t('hunt.linkedinHint')}>
                    <ul className="flex flex-wrap gap-x-5 gap-y-2">
                        {profile.titles.map(title => (
                            <li key={title}>
                                <a
                                    href={linkedInSearch(title, profile.location.split(',')[0])}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1.5 text-primary hover:underline"
                                >
                                    {title}
                                    <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                            </li>
                        ))}
                    </ul>
                </Section>
            )}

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
function HuntView({ hunt, latest }: { hunt: Hunt; latest: boolean }) {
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
            title={t('hunt.of', { when: formatDateTime(hunt.utc_created_on) })}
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
            {latest && <Best hunt={hunt} />}

            <details className="pt-4">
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

/**
 * The jobs are the answer: the best ones it brought, to open. Only
 * for the last hunt: it lists what came in since it started.
 */
function Best({ hunt }: { hunt: Hunt }) {
    const { t } = useTranslation();
    const running = hunt.status === 'running';
    const { data } = useJobs({
        status: 'new', since: hunt.utc_created_on, hideNo: true, sort: 'score',
        page: 1, limit: BEST
    }, running);
    if (!data || !hunt.created) {
        return null;
    }
    return (
        <div className="pt-5">
            <h3 className="font-semibold">{t('hunt.best')}</h3>
            {!data.rows.length && (
                <p className="text-sm text-muted-foreground">{t('hunt.bestNone')}</p>
            )}
            <ul className="divide-y">
                {data.rows.map(job => (
                    <li key={job.id}>
                        <Link
                            to={`/jobs?since=${hunt.utc_created_on}&job=${job.id}`}
                            className="flex items-baseline gap-3 py-2 hover:bg-accent/50"
                        >
                            <ScoreBadge job={job} />
                            <span className="min-w-0 flex-1 truncate">
                                <span className="font-medium">{job.title}</span>
                                <span className="text-muted-foreground">{`, ${job.company}`}</span>
                            </span>
                            <span className="text-xs tabular-nums text-muted-foreground">
                                {ago(job.posted_on)}
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
            {data.total > data.rows.length && (
                <Link
                    to={`/jobs?since=${hunt.utc_created_on}`}
                    className="text-sm text-primary hover:underline"
                >
                    {t('hunt.bestAll', { count: data.total })}
                </Link>
            )}
        </div>
    );
}
