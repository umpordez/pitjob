import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/page';
import { ScoreBadge } from '@/components/score-badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useJobs, useSaveJob } from '@/hooks/use-jobs';
import { useStats } from '@/hooks/use-stats';
import { cn, formatCalendarDate } from '@/lib/utils';
import type { Job, Status } from '@shared/jobs';

const COLUMNS: Status[] = ['saved', 'applied', 'interview', 'offer', 'rejected'];

export default function PipelinePage() {
    const { t } = useTranslation();
    const save = useSaveJob();
    // The card being dragged; dataTransfer can't be read while over a column.
    const [dragging, setDragging] = useState<Job | null>(null);

    function handleDrop(status: Status) {
        if (dragging && dragging.status !== status) {
            save.mutate({ id: dragging.id, status });
        }
        setDragging(null);
    }

    return (
        <div className="space-y-4">
            <PageHeader title={t('pipeline.title')} subtitle={t('pipeline.subtitle')} />
            <StatsRow />
            <div className="grid gap-3 md:grid-cols-5">
                {COLUMNS.map(status => (
                    <Column
                        key={status}
                        status={status}
                        dragging={dragging}
                        onDrag={setDragging}
                        onDrop={() => handleDrop(status)}
                    />
                ))}
            </div>
        </div>
    );
}

function Column({ status, dragging, onDrag, onDrop }: {
    status: Status;
    dragging: Job | null;
    onDrag: (job: Job | null) => void;
    onDrop: () => void;
}) {
    const { t } = useTranslation();
    const [over, setOver] = useState(false);
    const { data } = useJobs({ status, sort: 'score', page: 1, limit: 100 });

    return (
        <section
            onDragOver={e => {
                e.preventDefault();
                setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={e => {
                e.preventDefault();
                setOver(false);
                onDrop();
            }}
            className={cn(
                'min-h-40 rounded-md bg-card/70 p-2',
                over && dragging && dragging.status !== status && 'border-primary bg-primary/10'
            )}
        >
            <h2 className="flex items-center justify-between px-1 pb-2 text-sm font-semibold">
                <Link to={`/jobs?status=${status}`} className="hover:underline">
                    {t(`status.${status}`)}
                </Link>
                <span className="tabular-nums text-muted-foreground">{data?.total}</span>
            </h2>
            <div className="space-y-2">
                {!data && <Skeleton className="h-16" />}
                {data?.rows.map(job => (
                    <Link
                        key={job.id}
                        to={`/jobs?status=${job.status}&job=${job.id}`}
                        draggable
                        onDragStart={e => {
                            // Firefox only starts a drag that carries data.
                            e.dataTransfer.setData('text/plain', job.id);
                            e.dataTransfer.effectAllowed = 'move';
                            onDrag(job);
                        }}
                        onDragEnd={() => onDrag(null)}
                        className={cn(
                            'flex gap-2 rounded-md border bg-background p-2 hover:border-primary',
                            dragging?.id === job.id && 'opacity-50'
                        )}
                    >
                        <ScoreBadge job={job} />
                        <div className="min-w-0">
                            <p className="line-clamp-2 text-sm font-medium leading-tight">
                                {job.title}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                                {job.company}
                            </p>
                            {job.applied_on && (
                                <p className="text-xs text-muted-foreground">
                                    {t('pipeline.applied', {
                                        date: formatCalendarDate(job.applied_on)
                                    })}
                                </p>
                            )}
                        </div>
                    </Link>
                ))}
            </div>
        </section>
    );
}

/** How the search is going, and who is waiting for a second message. */
function StatsRow() {
    const { t } = useTranslation();
    const { data: stats } = useStats();
    if (!stats) {
        return <Skeleton className="h-20" />;
    }
    const most = Math.max(1, ...stats.weeks.map(week => week.applied));
    const rate = stats.applied ? Math.round(stats.answered / stats.applied * 100) : 0;
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-10 border-b pb-5">
                <Stat label={t('pipeline.sent')}>{stats.applied}</Stat>
                <Stat label={t('pipeline.rate')}>
                    {stats.applied ? `${rate}%` : '–'}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {t('pipeline.answered', { count: stats.answered })}
                    </span>
                </Stat>
                <div>
                    <p className="text-xs text-muted-foreground">{t('pipeline.weeks')}</p>
                    <div className="mt-1 flex h-10 items-end gap-1">
                        {stats.weeks.map(({ week, applied }) => (
                            <div
                                key={week}
                                title={t('pipeline.week', {
                                    date: formatCalendarDate(week), count: applied
                                })}
                                className={cn(
                                    'w-5 rounded-sm',
                                    applied ? 'bg-primary' : 'bg-muted'
                                )}
                                style={{ height: `${Math.max(8, applied / most * 100)}%` }}
                            />
                        ))}
                    </div>
                </div>
            </div>
            {stats.follow_ups.length > 0 && (
                <div className="border-l-2 border-maybe pl-3">
                    <h2 className="text-sm font-semibold">
                        {t('pipeline.followUp', { count: stats.follow_ups.length })}
                    </h2>
                    <p className="text-xs text-muted-foreground">{t('pipeline.followUpHint')}</p>
                    <ul className="mt-2 space-y-1 text-sm">
                        {stats.follow_ups.map(job => (
                            <li key={job.id}>
                                <Link to={`/jobs?status=applied&job=${job.id}`} className="hover:underline">
                                    <span className="font-medium">{job.title}</span>
                                    {`, ${job.company}, `}
                                    <span className="text-muted-foreground">
                                        {formatCalendarDate(job.follow_up_on)}
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-2xl font-semibold tabular-nums">{children}</p>
        </div>
    );
}
