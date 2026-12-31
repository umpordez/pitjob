import { useEffect, type ReactNode } from 'react';
import {
    ExternalLink, LoaderCircle, Radar, RefreshCw, Square, Unplug, type LucideIcon
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
    duration, HuntLog, HuntSources, HuntStats, HuntStatusTag
} from '@/components/hunt-parts';
import { ago, postedOn } from '@/components/job-facts';
import { Columns, PageHeader, Section, Tag } from '@/components/page';
import { ScoreBadge } from '@/components/score-badge';
import { Button } from '@/components/ui/button';
import { useHunt, useHunts, useStartHunt, useStopHunt } from '@/hooks/use-hunts';
import { useJobs } from '@/hooks/use-jobs';
import { useNow } from '@/hooks/use-now';
import { useProfile } from '@/hooks/use-profile';
import { useSettings } from '@/hooks/use-settings';
import { invalidate } from '@/lib/query-client';
import { cn, formatAgo, formatDateTime, formatNumber } from '@/lib/utils';
import { employerOf } from '@shared/company';
import { isDeep, lastUpdate, periodOf, type Hunt } from '@shared/hunts';

const WAYS = [
    { id: 'quick', web: false, icon: RefreshCw },
    { id: 'deep', web: true, icon: Radar }
] as const;
const BEST = 6;
const DAY = 24 * 60 * 60 * 1000;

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
    const navigate = useNavigate();
    const start = useStartHunt();
    const stop = useStopHunt();
    const [latest] = data?.rows ?? [];
    const { data: polled } = useHunt(latest?.id);
    const shown = polled ?? latest;

    const hasAi = !!settings && settings.provider !== 'none';
    const canWeb = !!settings?.can_search;
    const live = shown?.status === 'running'
        ? shown
        : data?.rows.find(hunt => hunt.status === 'running' && hunt.id !== latest?.id);
    const running = data?.running || !!live;

    const status = polled?.status;
    useEffect(() => {
        if (status && status !== 'running') {
            invalidate(['hunts', 'list'], ['jobs']);
        }
    }, [status]);

    function handleStart(web: boolean) {
        start.mutate({ sources: true, web, score: hasAi }, {
            onSuccess: () => toast.success(t('hunt.started'))
        });
    }

    return (
        <div className="space-y-6">
            <PageHeader title={t('hunt.title')} />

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
                                                    title, profile.location.split(',')[0] ?? ''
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
                                            onClick={() => void navigate(`/hunt/${hunt.id}`)}
                                            className="cursor-pointer border-b last:border-0 hover:bg-background"
                                        >
                                            <td className="p-2">
                                                <Link
                                                    to={`/hunt/${hunt.id}`}
                                                    onClick={e => e.stopPropagation()}
                                                    className="text-primary hover:underline"
                                                >
                                                    {formatDateTime(hunt.utc_created_on)}
                                                </Link>
                                                {isDeep(hunt) && (
                                                    <Radar
                                                        aria-label={t('hunt.deep')}
                                                        className="ml-2 inline h-3.5 w-3.5 text-primary"
                                                    />
                                                )}
                                            </td>
                                            <td className="p-2"><HuntStatusTag status={hunt.status} /></td>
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

                {shown && <Latest hunt={shown} />}
            </Columns>
        </div>
    );
}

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

function Latest({ hunt }: { hunt: Hunt }) {
    const { t } = useTranslation();
    const failed = hunt.sources.filter(source => source.error).length;
    return (
        <Section title={t('hunt.last')} action={<HuntStatusTag status={hunt.status} />}>
            {hunt.error && <p className="pb-3 text-destructive">{hunt.error}</p>}
            <HuntStats hunt={hunt} />
            <Best hunt={hunt} />
            <Link
                to={`/hunt/${hunt.id}`}
                className="mt-3 inline-block text-sm text-primary hover:underline"
            >
                {t('hunt.all')}
            </Link>

            <details className="pt-4">
                <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
                    {failed
                        ? t('hunt.detailsFailed', { count: failed })
                        : t('hunt.details')}
                </summary>
                <div className="mt-3 space-y-3">
                    {hunt.sources.length > 0 && <HuntSources hunt={hunt} />}
                    <div className="max-h-80 overflow-y-auto">
                        <HuntLog hunt={hunt} />
                    </div>
                </div>
            </details>
        </Section>
    );
}

function Best({ hunt }: { hunt: Hunt }) {
    const { t } = useTranslation();
    const running = hunt.status === 'running';
    const { data } = useJobs({
        ...periodOf(hunt), hideNo: true, sort: 'score', page: 1, limit: BEST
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
                            to={`/jobs?${new URLSearchParams({
                                ...periodOf(hunt), status: job.status, job: job.id
                            })}`}
                            className="flex items-baseline gap-3 rounded-md px-2 py-1.5 hover:bg-background"
                        >
                            <ScoreBadge job={job} />
                            <span className="min-w-0 flex-1 truncate">
                                <span className="font-medium">{job.title}</span>
                                <span className="text-muted-foreground">{`, ${employerOf(job).name}`}</span>
                            </span>
                            {job.status !== 'new' && <Tag>{t(`status.${job.status}`)}</Tag>}
                            <span className="text-xs tabular-nums text-muted-foreground">
                                {ago(t, postedOn(job))}
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}
