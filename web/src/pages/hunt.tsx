import { useEffect, useState, type ReactNode } from 'react';
import {
    ExternalLink, LoaderCircle, Radar, RefreshCw, Square, Unplug, type LucideIcon
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ago, postedOn } from '@/components/job-facts';
import { Columns, PageHeader, Section, Stat, Tag } from '@/components/page';
import { ScoreBadge } from '@/components/score-badge';
import { Button } from '@/components/ui/button';
import { useHunt, useHunts, useStartHunt, useStopHunt } from '@/hooks/use-hunts';
import { useJobs } from '@/hooks/use-jobs';
import { useNow } from '@/hooks/use-now';
import { useProfile } from '@/hooks/use-profile';
import { useSettings } from '@/hooks/use-settings';
import { invalidate } from '@/lib/query-client';
import { cn, formatAgo, formatDateTime, formatNumber, formatTime } from '@/lib/utils';
import { employerOf } from '@shared/company';
import { isDeep, lastUpdate, type Hunt, type HuntStatus } from '@shared/hunts';

const STATUS_TONES = {
    running: 'action',
    done: 'go',
    failed: 'blocker',
    stopped: 'quiet'
} as const;

const WAYS = [
    { id: 'quick', web: false, icon: RefreshCw },
    { id: 'deep', web: true, icon: Radar }
] as const;
const BEST = 6;
const DAY = 24 * 60 * 60 * 1000;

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
    const canWeb = !!settings?.can_search;
    // The one running, even with an older one on screen.
    const live = shown?.status === 'running'
        ? shown
        : data?.rows.find(hunt => hunt.status === 'running' && hunt.id !== shownId);
    const running = data?.running || !!live;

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

            <Columns
                side={(
                    <>
                        {!!profile?.titles.length && (
                            <Section title={t('hunt.linkedin')} subtitle={t('hunt.linkedinHint')}>
                                <ul className="flex flex-wrap gap-x-5 gap-y-2">
                                    {profile.titles.map(title => (
                                        <li key={title}>
                                            <a
                                                href={linkedInSearch(
                                                    title, profile.location.split(',')[0]
                                                )}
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
                                        <th className="p-2 font-normal">{t('hunt.when')}</th>
                                        <th className="p-2 font-normal">{t('hunt.status')}</th>
                                        <th className="p-2 text-right font-normal">{t('hunt.found')}</th>
                                        <th className="p-2 text-right font-normal">{t('hunt.created')}</th>
                                        <th className="p-2 text-right font-normal">{t('hunt.scored')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data?.rows.map(hunt => (
                                        <tr
                                            key={hunt.id}
                                            aria-current={hunt.id === shownId || undefined}
                                            onClick={() => setPicked(hunt.id)}
                                            className={cn(
                                                'cursor-pointer border-b last:border-0 hover:bg-background',
                                                hunt.id === shownId && 'bg-background font-medium'
                                            )}
                                        >
                                            <td className="p-2">
                                                {/* For the keyboard: the row takes the click. */}
                                                <button type="button" className="text-left">
                                                    {formatDateTime(hunt.utc_created_on)}
                                                </button>
                                                {isDeep(hunt) && (
                                                    <Radar
                                                        aria-label={t('hunt.deep')}
                                                        className="ml-2 inline h-3.5 w-3.5 text-primary"
                                                    />
                                                )}
                                            </td>
                                            <td className="p-2"><StatusTag status={hunt.status} /></td>
                                            <td className="p-2 text-right tabular-nums">
                                                {formatNumber(hunt.found)}
                                            </td>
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
                    </>
                )}
            >
                {running ? (
                    <Running hunt={live}>
                        {live && (
                            <Button
                                variant="outline"
                                disabled={stop.isPending}
                                onClick={() => stop.mutate(live.id)}
                            >
                                <Square />
                                {t('hunt.stop')}
                            </Button>
                        )}
                    </Running>
                ) : (
                    <section className="divide-y rounded-lg border bg-card">
                        {data && !data.up && (
                            <p role="status" className="flex items-center gap-3 px-5 py-3 text-maybe">
                                <Unplug className="h-5 w-5 shrink-0" />
                                {t('hunt.off')}
                            </p>
                        )}
                        {WAYS.map(({ id, web, icon }) => (
                            <Way
                                key={id}
                                id={id}
                                icon={icon}
                                last={lastUpdate(data?.rows ?? [], web)}
                                off={web && !canWeb}
                                disabled={start.isPending || !data?.up}
                                onStart={() => handleStart(web)}
                            />
                        ))}
                    </section>
                )}
                <p className="text-sm text-muted-foreground">
                    {settings && !hasAi && `${t('hunt.noScore')} `}
                    <Link to="/settings#sources" className="text-primary hover:underline">
                        {t('hunt.follows')}
                    </Link>
                </p>

                {shown && <HuntView hunt={shown} latest={shown.id === data?.rows[0]?.id} />}
            </Columns>
        </div>
    );
}

function StatusTag({ status }: { status: HuntStatus }) {
    const { t } = useTranslation();
    return <Tag tone={STATUS_TONES[status]}>{t(`huntStatus.${status}`)}</Tag>;
}

/** One way to search: how long ago it ran, what came, and run it again. */
function Way({ id, icon: Icon, last, off, disabled, onStart }: {
    id: typeof WAYS[number]['id'];
    icon: LucideIcon;
    last?: Hunt;
    off: boolean;
    disabled: boolean;
    onStart: () => void;
}) {
    const { t } = useTranslation();
    const now = useNow();
    const quick = id === 'quick';
    const when = last && formatAgo(last.utc_finished_on ?? last.utc_created_on, now);
    // Jobs go cold fast: a day without looking is worth a color.
    const old = quick && !!last && now - new Date(last.utc_created_on).getTime() > DAY;
    return (
        <div className="flex flex-wrap items-center gap-4 p-5">
            <span
                className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                    old ? 'bg-maybe/10 text-maybe'
                        : last && quick ? 'bg-go/10 text-go' : 'bg-primary/10 text-primary'
                )}
            >
                <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-52 flex-1">
                <h2 className="text-lg font-semibold leading-tight">
                    {quick && when ? t('hunt.updated', { when }) : t(`hunt.${id}`)}
                </h2>
                {last && when && (
                    <p className={cn('mt-1', old && 'text-maybe')}>
                        {old
                            ? t('hunt.old')
                            : quick
                                ? t('hunt.brought', { count: last.created })
                                : t('hunt.lastRun', { when, jobs: formatNumber(last.created) })}
                    </p>
                )}
                <p className="mt-1 text-sm text-muted-foreground">
                    {t(off ? 'hunt.deepOff' : `hunt.${id}Hint`)}
                    {!off && ` ${t(`hunt.${id}Time`)}`}
                </p>
            </div>
            <Button
                variant={quick ? 'default' : 'outline'}
                disabled={disabled || off}
                aria-label={t(`hunt.${id}`)}
                onClick={onStart}
            >
                {t(last && quick ? 'hunt.updateNow' : 'hunt.start')}
            </Button>
        </div>
    );
}

/** Takes the place of the two ways while one of them runs. */
function Running({ hunt, children }: { hunt?: Hunt; children: ReactNode }) {
    const { t } = useTranslation();
    return (
        <section className="flex flex-wrap items-center gap-4 rounded-lg border-2 border-primary bg-card p-5">
            <LoaderCircle className="h-8 w-8 shrink-0 animate-spin text-primary" />
            <div className="min-w-48 flex-1">
                <h2 className="text-lg font-semibold leading-tight">
                    {t('hunt.running')}
                    {hunt && (
                        <span className="font-normal tabular-nums text-muted-foreground">
                            {` ${duration(hunt)}`}
                        </span>
                    )}
                </h2>
                <p className="mt-1 break-words" role="status">{hunt?.log.at(-1)?.text}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                    {hunt && hunt.created > 0
                        && `${t('hunt.soFar', { count: hunt.created })} `}
                    {t('hunt.leave')}
                </p>
            </div>
            {children}
        </section>
    );
}

/** "4 min" or "50 s": how long a hunt ran, or has been running. */
function duration(hunt: Hunt): string {
    const end = hunt.utc_finished_on ? new Date(hunt.utc_finished_on).getTime() : Date.now();
    const seconds = Math.max(0, Math.round((end - new Date(hunt.utc_created_on).getTime()) / 1000));
    return seconds < 90 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}

/** What one hunt did: four numbers, the best jobs, the rest a click away. */
function HuntView({ hunt, latest }: { hunt: Hunt; latest: boolean }) {
    const { t } = useTranslation();
    const failed = hunt.sources.filter(source => source.error).length;
    return (
        <Section
            title={latest
                ? t('hunt.last')
                : t('hunt.of', { when: formatDateTime(hunt.utc_created_on) })}
            action={<StatusTag status={hunt.status} />}
        >
            {hunt.error && <p className="pb-3 text-destructive">{hunt.error}</p>}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Stat label={t('hunt.created')} value={formatNumber(hunt.created)} />
                <Stat label={t('hunt.scored')} value={formatNumber(hunt.scored)} />
                <Stat label={t('hunt.found')} value={formatNumber(hunt.found)} />
                <Stat label={t('hunt.took')} value={duration(hunt)} />
            </div>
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
                                {formatTime(line.at)}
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
            <h3 className="pb-1 font-semibold">{t('hunt.best')}</h3>
            {!data.rows.length && (
                <p className="text-sm text-muted-foreground">{t('hunt.bestNone')}</p>
            )}
            <ul className="-mx-2">
                {data.rows.map(job => (
                    <li key={job.id}>
                        <Link
                            to={`/jobs?since=${hunt.utc_created_on}&job=${job.id}`}
                            className="flex items-baseline gap-3 rounded-md px-2 py-1.5 hover:bg-background"
                        >
                            <ScoreBadge job={job} />
                            <span className="min-w-0 flex-1 truncate">
                                <span className="font-medium">{job.title}</span>
                                <span className="text-muted-foreground">{`, ${employerOf(job).name}`}</span>
                            </span>
                            <span className="text-xs tabular-nums text-muted-foreground">
                                {ago(t, postedOn(job))}
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
            {data.total > data.rows.length && (
                <Link
                    to={`/jobs?since=${hunt.utc_created_on}`}
                    className="mt-2 inline-block text-sm text-primary hover:underline"
                >
                    {t('hunt.bestAll', { count: data.total })}
                </Link>
            )}
        </div>
    );
}
