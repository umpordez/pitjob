import { useState } from 'react';
import {
    Archive,
    Bookmark,
    Check,
    ChevronRight,
    CircleX,
    Clock,
    Ellipsis,
    Mail,
    MessagesSquare,
    Send,
    Star,
    Trophy,
    type LucideIcon
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ago, isDue, payOf, useFactsLine } from '@/components/job-facts';
import { PageHeader, Section, Stat, Tag } from '@/components/page';
import { ReplyDialog } from '@/components/reply-dialog';
import { ScoreBadge } from '@/components/score-badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useJobs, useSaveJob } from '@/hooks/use-jobs';
import { useMoveJob } from '@/hooks/use-move-job';
import { useStats } from '@/hooks/use-stats';
import {
    cn, daysUntil, formatCalendarDate, formatDate, formatDay
} from '@/lib/utils';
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

const READ_ORDER: Status[] = ['offer', 'interview', 'saved', 'applied', 'rejected'];
const QUIET_DAYS = 21;
const SHOWN = 100;

type Move = (job: Job, to: Status) => void;

export default function PipelinePage() {
    const { t } = useTranslation();
    const move = useMoveJob();
    const { data: stats } = useStats();
    const [dragging, setDragging] = useState<Job | null>(null);
    const [wanted, setWanted] = useState(false);
    const [replying, setReplying] = useState(false);
    const favorite = wanted || undefined;
    const { data: page } = useJobs({
        favorite, facets: false, sort: 'score', page: 1, limit: 1
    });
    const stages = READ_ORDER.flatMap(status =>
        STAGES.filter(stage => stage.status === status && page?.counts[status]));

    function handleDrop(status: Status) {
        if (dragging) {
            move(dragging, status);
        }
        setDragging(null);
    }

    return (
        <div className="space-y-4">
            <PageHeader title={t('pipeline.title')}>
                <div className="flex flex-wrap gap-2">
                    <Button
                        size="sm"
                        variant={wanted ? 'secondary' : 'outline'}
                        aria-pressed={wanted}
                        onClick={() => setWanted(!wanted)}
                    >
                        <Star className={cn(wanted && 'fill-maybe text-maybe')} />
                        {t('pipeline.wanted')}
                    </Button>
                    <Button size="sm" onClick={() => setReplying(true)}>
                        <Mail />
                        {t('reply.got')}
                    </Button>
                </div>
            </PageHeader>
            <Dialog open={replying} onOpenChange={setReplying}>
                {replying && <ReplyDialog onClose={() => setReplying(false)} />}
            </Dialog>
            {stats ? (
                <>
                    {stats.follow_ups.length > 0 && <FollowUps jobs={stats.follow_ups} />}
                    <Numbers stats={stats} />
                </>
            ) : <Skeleton className="h-28" />}
            <StageBar counts={page?.counts} dragging={dragging} onDrop={handleDrop} />
            {page && !stages.length && !wanted && (
                <Link to="/jobs" className="block text-sm text-muted-foreground hover:underline">
                    {t('pipeline.savedEmpty')}
                </Link>
            )}
            {stages.map(stage => (
                <StageList
                    key={stage.status}
                    stage={stage}
                    favorite={favorite}
                    dragging={dragging}
                    onDrag={setDragging}
                    onMove={move}
                />
            ))}
        </div>
    );
}

function useDrop(onDrop: () => void) {
    const [over, setOver] = useState(false);
    return {
        over,
        handlers: {
            onDragOver: (e: React.DragEvent) => {
                e.preventDefault();
                setOver(true);
            },
            onDragLeave: () => setOver(false),
            onDrop: (e: React.DragEvent) => {
                e.preventDefault();
                setOver(false);
                onDrop();
            }
        }
    };
}

const listId = (status: Status) => `stage-${status}`;

function openList(status: Status) {
    const list = document.getElementById(listId(status));
    if (list instanceof HTMLDetailsElement) {
        list.open = true;
        list.scrollIntoView({ behavior: 'smooth' });
    }
}

function StageBar({ counts, dragging, onDrop }: {
    counts?: Record<Status, number>;
    dragging: Job | null;
    onDrop: (status: Status) => void;
}) {
    return (
        <div className="sticky top-0 z-20 flex flex-wrap gap-2 bg-background py-2">
            {STAGES.map(stage => (
                <StageTile
                    key={stage.status}
                    stage={stage}
                    count={counts?.[stage.status]}
                    dragging={dragging}
                    onDrop={onDrop}
                />
            ))}
            {dragging && (
                <StageTile
                    stage={{ status: 'archived', icon: Archive, tone: 'quiet' }}
                    dragging={dragging}
                    onDrop={onDrop}
                />
            )}
        </div>
    );
}

function StageTile({ stage: { status, icon: Icon }, count, dragging, onDrop }: {
    stage: Stage;
    count?: number;
    dragging: Job | null;
    onDrop: (status: Status) => void;
}) {
    const { t } = useTranslation();
    const { over, handlers } = useDrop(() => onDrop(status));
    const target = !!dragging && dragging.status !== status;
    return (
        <button
            type="button"
            {...handlers}
            onClick={() => openList(status)}
            className={cn(
                'flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg',
                'border bg-card px-3 py-2 text-sm hover:border-primary',
                !count && !target && 'text-muted-foreground',
                target && 'border-dashed',
                target && over && 'border-solid border-primary text-primary'
            )}
        >
            <Icon className="h-4 w-4" />
            {t(`status.${status}`)}
            {count !== undefined && (
                <span className="font-semibold tabular-nums">{count}</span>
            )}
        </button>
    );
}

const lastMove = (job: Job): string =>
    (job.status === 'applied' && job.applied_on) || job.utc_status_on;

function StageList({ stage, favorite, dragging, onDrag, onMove }: {
    stage: Stage;
    favorite?: boolean;
    dragging: Job | null;
    onDrag: (job: Job | null) => void;
    onMove: Move;
}) {
    const { status, icon: Icon, tone } = stage;
    const { t } = useTranslation();
    const { data } = useJobs({
        status, favorite, facets: false, sort: 'score', page: 1, limit: SHOWN
    });
    const rows = [...data?.rows ?? []].sort((a, b) =>
        Number(isDue(b)) - Number(isDue(a))
        || Number(b.favorite) - Number(a.favorite)
        || Date.parse(lastMove(b)) - Date.parse(lastMove(a)));

    return (
        <details
            id={listId(status)}
            open={status !== 'rejected'}
            className="group scroll-mt-16"
        >
            <summary className="flex w-fit cursor-pointer list-none items-center gap-2 pb-2">
                <ChevronRight
                    className={cn(
                        'h-4 w-4 text-muted-foreground transition-transform',
                        'group-open:rotate-90'
                    )}
                />
                <Tag tone={tone}>
                    <Icon className="h-3.5 w-3.5" />
                    {t(`status.${status}`)}
                </Tag>
                <span className="text-sm tabular-nums text-muted-foreground">{data?.total}</span>
            </summary>
            {!data && <Skeleton className="h-16" />}
            <ul className="divide-y rounded-lg border bg-card">
                {rows.map(job => (
                    <Row
                        key={job.id}
                        job={job}
                        faded={dragging?.id === job.id}
                        onDrag={onDrag}
                        onMove={onMove}
                    />
                ))}
            </ul>
            {data && data.total > rows.length && (
                <Link
                    to={`/jobs?status=${status}`}
                    className="mt-2 inline-block text-sm text-primary hover:underline"
                >
                    {t('pipeline.all', { count: data.total })}
                </Link>
            )}
        </details>
    );
}

function Row({ job, faded, onDrag, onMove }: {
    job: Job;
    faded: boolean;
    onDrag: (job: Job | null) => void;
    onMove: Move;
}) {
    const { t } = useTranslation();
    const save = useSaveJob();
    const facts = useFactsLine()(job);
    const pay = payOf(job);
    const due = isDue(job);
    const sent = job.status === 'applied' ? job.applied_on : null;
    const quiet = !!sent && daysUntil(sent) <= -QUIET_DAYS;
    return (
        <li
            draggable
            onDragStart={e => {
                e.dataTransfer.setData('text/plain', job.id);
                e.dataTransfer.effectAllowed = 'move';
                onDrag(job);
            }}
            onDragEnd={() => onDrag(null)}
            className={cn(
                'relative flex items-center gap-3 px-3 py-2 hover:bg-accent/50',
                faded && 'opacity-50'
            )}
        >
            <ScoreBadge job={job} />
            <div
                className={cn(
                    'grid min-w-0 flex-1 items-center gap-x-4 gap-y-0.5',
                    'lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,3fr)_6rem]'
                )}
            >
                <Link
                    to={`/jobs?status=${job.status}&job=${job.id}`}
                    draggable={false}
                    title={job.title}
                    className="truncate font-medium after:absolute after:inset-0"
                >
                    {job.title}
                </Link>
                <p className="truncate text-sm" title={facts}>
                    {employerOf(job).name}
                    {facts && <span className="text-muted-foreground">{` · ${facts}`}</span>}
                </p>
                <div className="flex min-w-0 flex-wrap items-center gap-1.5 empty:max-lg:hidden">
                    {due && <Tag tone="maybe">{t('pipeline.due')}</Tag>}
                    {!due && job.follow_up_on && (
                        <Tag>{t('pipeline.next', { date: formatDay(job.follow_up_on) })}</Tag>
                    )}
                    {job.status === 'saved' && job.heat === 'hot' && !job.utc_closed_on && (
                        <Tag tone="action">
                            <Clock className="h-3 w-3" />
                            {t('heats.hot')}
                        </Tag>
                    )}
                    {quiet && (
                        <Tag>
                            <span title={t('pipeline.quietHint')}>
                                {t('pipeline.quiet', { when: ago(t, sent) })}
                            </span>
                        </Tag>
                    )}
                    {job.utc_closed_on && <Tag>{t('heats.closed')}</Tag>}
                    {pay && (
                        <span title={pay} className="max-w-48 truncate text-sm text-go">
                            {pay}
                        </span>
                    )}
                    {job.status === 'interview' && (
                        <Link
                            to={`/jobs?status=interview&job=${job.id}&tab=apply`}
                            draggable={false}
                            className="relative z-10 text-sm text-primary hover:underline"
                        >
                            {t('pipeline.prepare')}
                        </Link>
                    )}
                </div>
                <time
                    title={sent
                        ? t('pipeline.applied', { date: formatCalendarDate(sent) })
                        : t('pipeline.since', { date: formatDate(job.utc_status_on) })}
                    className="text-sm tabular-nums text-muted-foreground lg:text-right"
                >
                    {sent ? formatCalendarDate(sent) : formatDate(job.utc_status_on)}
                </time>
                {job.notes && (
                    <p className="truncate text-sm text-muted-foreground lg:col-span-4">
                        {job.notes}
                    </p>
                )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
                <button
                    type="button"
                    title={t('jobs.favorite')}
                    aria-label={t('jobs.favorite')}
                    aria-pressed={job.favorite}
                    onClick={() => save.mutate({ id: job.id, favorite: !job.favorite })}
                    className={cn(
                        'relative z-10 rounded-md p-1 hover:bg-accent',
                        !job.favorite && 'text-muted-foreground'
                    )}
                >
                    <Star className={cn('h-4 w-4', job.favorite && 'fill-maybe text-maybe')} />
                </button>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            title={t('pipeline.actions')}
                            aria-label={t('pipeline.actions')}
                            className={cn(
                                'relative z-10 rounded-md p-1',
                                'text-muted-foreground hover:bg-accent'
                            )}
                        >
                            <Ellipsis className="h-4 w-4" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        {due && (
                            <>
                                <DropdownMenuItem
                                    onSelect={() => save.mutate({
                                        id: job.id, follow_up_on: null
                                    })}
                                >
                                    <Check />
                                    {t('follow.done')}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                            </>
                        )}
                        <DropdownMenuLabel>{t('pipeline.moveTo')}</DropdownMenuLabel>
                        {STAGES.filter(stage => stage.status !== job.status).map(stage => (
                            <DropdownMenuItem
                                key={stage.status}
                                onSelect={() => onMove(job, stage.status)}
                            >
                                <stage.icon />
                                {t(`status.${stage.status}`)}
                            </DropdownMenuItem>
                        ))}
                        <DropdownMenuItem onSelect={() => onMove(job, 'archived')}>
                            <Archive />
                            {t('status.archived')}
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </li>
    );
}

function FollowUps({ jobs }: { jobs: Stats['follow_ups'] }) {
    const { t } = useTranslation();
    const save = useSaveJob();
    return (
        <Section
            title={t('pipeline.followUp')}
            action={<Tag tone="maybe">{t('pipeline.dueCount', { count: jobs.length })}</Tag>}
        >
            <ul className="-mx-2">
                {jobs.map(job => (
                    <li
                        key={job.id}
                        className="flex items-center gap-2 rounded-md px-2 hover:bg-accent"
                    >
                        <Link
                            to={`/jobs?status=${job.status}&job=${job.id}`}
                            className="flex min-w-0 flex-1 items-baseline gap-3 py-1.5"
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
                        <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-muted-foreground hover:bg-background"
                            disabled={save.isPending}
                            onClick={() => save.mutate({
                                id: job.id, follow_up_on: null
                            })}
                        >
                            <Check />
                            {t('follow.done')}
                        </Button>
                    </li>
                ))}
            </ul>
        </Section>
    );
}

function Numbers({ stats }: { stats: Stats }) {
    const { t } = useTranslation();
    const { applied, answered, weeks, replied, days_to_reply: days } = stats;
    const most = Math.max(1, ...weeks.map(week => week.applied));
    return (
        <div className="flex flex-wrap gap-x-12 gap-y-4 rounded-lg border bg-card p-5">
            <Stat label={t('pipeline.sent')} value={applied} />
            <Stat
                label={t('pipeline.rate')}
                value={applied ? `${Math.round(answered / applied * 100)}%` : '-'}
                note={t('pipeline.answered', { count: answered })}
            />
            {days !== null && (
                <Stat
                    label={t('pipeline.wait')}
                    value={t('pipeline.waitDays', { count: days })}
                    note={t('pipeline.waitNote', { count: replied })}
                />
            )}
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
