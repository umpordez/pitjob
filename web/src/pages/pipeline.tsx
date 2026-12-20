import { useState } from 'react';
import {
    Bookmark,
    CircleX,
    MessagesSquare,
    Send,
    Trophy,
    type LucideIcon
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { isDue } from '@/components/job-facts';
import { PageHeader, Section, Stat, Tag } from '@/components/page';
import { ScoreBadge } from '@/components/score-badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useJobs, useSaveJob } from '@/hooks/use-jobs';
import { useStats } from '@/hooks/use-stats';
import { cn, formatCalendarDate, formatDay } from '@/lib/utils';
import { employerOf } from '@shared/company';
import type { Job, Status } from '@shared/jobs';
import type { Stats } from '@shared/stats';

interface Stage {
    status: Status;
    icon: LucideIcon;
    tone: 'quiet' | 'action' | 'maybe' | 'go' | 'blocker';
}

const STAGES: Stage[] = [
    { status: 'saved', icon: Bookmark, tone: 'quiet' },
    { status: 'applied', icon: Send, tone: 'action' },
    { status: 'interview', icon: MessagesSquare, tone: 'maybe' },
    { status: 'offer', icon: Trophy, tone: 'go' },
    { status: 'rejected', icon: CircleX, tone: 'blocker' }
];

export default function PipelinePage() {
    const { t } = useTranslation();
    const save = useSaveJob();
    const { data: stats } = useStats();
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
            {stats ? (
                <>
                    {stats.follow_ups.length > 0 && <FollowUps jobs={stats.follow_ups} />}
                    <Numbers stats={stats} />
                </>
            ) : <Skeleton className="h-28" />}
            <div className="flex flex-col gap-x-3 gap-y-5 pt-2 md:flex-row">
                {STAGES.map(stage => (
                    <Column
                        key={stage.status}
                        stage={stage}
                        dragging={dragging}
                        onDrag={setDragging}
                        onDrop={() => handleDrop(stage.status)}
                    />
                ))}
            </div>
        </div>
    );
}

/** One with no cards is narrow, and leaves its room to the others. */
function Column({ stage, dragging, onDrag, onDrop }: {
    stage: Stage;
    dragging: Job | null;
    onDrag: (job: Job | null) => void;
    onDrop: () => void;
}) {
    const { status, icon: Icon, tone } = stage;
    const { t } = useTranslation();
    const [over, setOver] = useState(false);
    const { data } = useJobs({
        status, facets: false, sort: 'score', page: 1, limit: 100
    });
    const empty = data?.total === 0;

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
                'min-w-0 rounded-lg md:min-h-60',
                empty ? 'md:w-32 md:shrink-0' : 'md:flex-1',
                over && dragging && dragging.status !== status
                    && 'outline-2 outline-offset-4 outline-primary'
            )}
        >
            <h2 className="flex items-center gap-2 pb-2">
                <Link to={`/jobs?status=${status}`} className="hover:underline">
                    <Tag tone={tone}>
                        <Icon className="h-3.5 w-3.5" />
                        {t(`status.${status}`)}
                    </Tag>
                </Link>
                <span className="text-sm tabular-nums text-muted-foreground">{data?.total}</span>
            </h2>
            {!data && <Skeleton className="h-16" />}
            {empty && (
                <p
                    className={cn(
                        'hidden rounded-lg border border-dashed p-3 text-xs',
                        'text-muted-foreground md:block'
                    )}
                >
                    {t('pipeline.drop')}
                </p>
            )}
            {/* As many side by side as the width of the column takes. */}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-2">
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
                            'flex items-start gap-3 rounded-lg border bg-card p-3',
                            'hover:border-primary',
                            dragging?.id === job.id && 'opacity-50'
                        )}
                    >
                        <ScoreBadge job={job} />
                        <div className="min-w-0 flex-1">
                            <p className="line-clamp-3 font-medium leading-tight">{job.title}</p>
                            <p className="truncate pt-0.5 text-sm">{employerOf(job).name}</p>
                            {job.applied_on && (
                                <p className="pt-1.5 text-xs text-muted-foreground">
                                    {t('pipeline.applied', {
                                        date: formatCalendarDate(job.applied_on)
                                    })}
                                </p>
                            )}
                            {isDue(job) && (
                                <p className="pt-1.5">
                                    <Tag tone="maybe">{t('pipeline.due')}</Tag>
                                </p>
                            )}
                            {!isDue(job) && job.status === 'applied' && job.follow_up_on && (
                                <p className="text-xs text-muted-foreground">
                                    {t('pipeline.next', {
                                        date: formatDay(job.follow_up_on)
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

/** Who is waiting for a second message: the one thing to do here. */
function FollowUps({ jobs }: { jobs: Stats['follow_ups'] }) {
    const { t } = useTranslation();
    return (
        <Section
            title={t('pipeline.followUp')}
            subtitle={t('pipeline.followUpHint')}
            action={<Tag tone="maybe">{t('pipeline.dueCount', { count: jobs.length })}</Tag>}
        >
            <ul className="-mx-2">
                {jobs.map(job => (
                    <li key={job.id}>
                        <Link
                            to={`/jobs?status=applied&job=${job.id}`}
                            className={cn(
                                'flex items-baseline gap-3 rounded-md px-2 py-1.5',
                                'hover:bg-accent'
                            )}
                        >
                            <span className="min-w-0 flex-1">
                                <span className="font-medium">{job.title}</span>
                                <span className="text-muted-foreground">{`, ${job.company}`}</span>
                            </span>
                            <span className="text-sm tabular-nums text-muted-foreground">
                                {t('pipeline.since', {
                                    date: formatCalendarDate(job.follow_up_on)
                                })}
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </Section>
    );
}

/** How the search is going. */
function Numbers({ stats }: { stats: Stats }) {
    const { t } = useTranslation();
    const { applied, answered, follow_ups: due, weeks } = stats;
    const most = Math.max(1, ...weeks.map(week => week.applied));
    return (
        <div className="flex flex-wrap gap-x-12 gap-y-4 rounded-lg border bg-card p-5">
            <Stat label={t('pipeline.sent')} value={applied} />
            <Stat
                label={t('pipeline.rate')}
                value={applied ? `${Math.round(answered / applied * 100)}%` : '–'}
                note={t('pipeline.answered', { count: answered })}
            />
            <Stat
                label={t('pipeline.dueToday')}
                value={due.length}
                note={!due.length && t('pipeline.dueNone')}
            />
            <div>
                <p className="text-sm text-muted-foreground">{t('pipeline.weeks')}</p>
                <div className="mt-1 flex gap-1.5">
                    {weeks.map(({ week, applied: sent }) => (
                        <div
                            key={week}
                            title={t('pipeline.week', {
                                date: formatCalendarDate(week), count: sent
                            })}
                            className="w-6 text-center text-xs tabular-nums text-muted-foreground"
                        >
                            <div className="flex h-8 items-end">
                                <div
                                    className={cn(
                                        'w-full rounded-sm',
                                        sent ? 'bg-primary' : 'bg-accent'
                                    )}
                                    style={{ height: `${Math.max(12, sent / most * 100)}%` }}
                                />
                            </div>
                            {sent}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
