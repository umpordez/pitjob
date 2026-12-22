import { useState } from 'react';
import {
    Archive,
    Bookmark,
    Check,
    CircleX,
    Clock,
    Ellipsis,
    MessagesSquare,
    Send,
    Star,
    Trophy,
    type LucideIcon
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ago, isDue, payOf, useFactsLine } from '@/components/job-facts';
import { PageHeader, Section, Stat, Tag } from '@/components/page';
import { ScoreBadge } from '@/components/score-badge';
import { Button } from '@/components/ui/button';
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

// Sent this long ago with no answer: hardly anyone writes back after.
const QUIET_DAYS = 21;

type Move = (job: Job, to: Status) => void;

export default function PipelinePage() {
    const { t } = useTranslation();
    const save = useSaveJob();
    const { data: stats } = useStats();
    // The card being dragged; dataTransfer can't be read while over a column.
    const [dragging, setDragging] = useState<Job | null>(null);
    const [wanted, setWanted] = useState(false);

    function move(job: Job, to: Status) {
        if (job.status === to) {
            return;
        }
        const { id, status: from, applied_on, follow_up_on } = job;
        save.mutate({ id, status: to }, {
            onSuccess: () => toast(
                t('jobs.moved', { title: job.title, status: t(`status.${to}`) }),
                {
                    action: {
                        label: t('common.undo'),
                        // The dates too: applying sets them on the server.
                        onClick: () => save.mutate({
                            id, status: from, applied_on, follow_up_on
                        })
                    }
                }
            )
        });
    }

    function handleDrop(status: Status) {
        if (dragging) {
            move(dragging, status);
        }
        setDragging(null);
    }

    return (
        <div className="space-y-4">
            <PageHeader title={t('pipeline.title')} subtitle={t('pipeline.subtitle')}>
                <Button
                    size="sm"
                    variant={wanted ? 'secondary' : 'outline'}
                    aria-pressed={wanted}
                    onClick={() => setWanted(!wanted)}
                >
                    <Star className={cn(wanted && 'fill-maybe text-maybe')} />
                    {t('pipeline.wanted')}
                </Button>
            </PageHeader>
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
                        wanted={wanted}
                        dragging={dragging}
                        onDrag={setDragging}
                        onMove={move}
                        onDrop={() => handleDrop(stage.status)}
                    />
                ))}
            </div>
            {dragging && <ArchiveDrop onDrop={() => handleDrop('archived')} />}
        </div>
    );
}

/** Where a card can be let go of. `over` is true with one above it. */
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

/** Only there while a card is in the air: giving up has no column. */
function ArchiveDrop({ onDrop }: { onDrop: () => void }) {
    const { t } = useTranslation();
    const { over, handlers } = useDrop(onDrop);
    return (
        <div
            {...handlers}
            className={cn(
                'fixed inset-x-0 bottom-6 z-20 mx-auto flex w-fit items-center gap-2',
                'rounded-lg border border-dashed bg-card px-6 py-4 text-sm shadow-lg',
                over && 'border-solid border-primary text-primary'
            )}
        >
            <Archive className="h-4 w-4" />
            {t('pipeline.archive')}
        </div>
    );
}

/** One with no cards is narrow, and leaves its room to the others. */
function Column({ stage, wanted, dragging, onDrag, onMove, onDrop }: {
    stage: Stage;
    /** Only the favorites. */
    wanted: boolean;
    dragging: Job | null;
    onDrag: (job: Job | null) => void;
    onMove: Move;
    onDrop: () => void;
}) {
    const { status, icon: Icon, tone } = stage;
    const { t } = useTranslation();
    const { over, handlers } = useDrop(onDrop);
    const { data } = useJobs({
        status, favorite: wanted || undefined,
        facets: false, sort: 'score', page: 1, limit: 100
    });
    const empty = data?.total === 0;
    // What they want the most on top, then what has a reminder due.
    const rows = [...data?.rows ?? []].sort((a, b) =>
        Number(b.favorite) - Number(a.favorite)
        || Number(isDue(b)) - Number(isDue(a)));

    return (
        <section
            {...handlers}
            className={cn(
                'min-w-0 rounded-lg md:min-h-60',
                empty ? 'md:w-36 md:shrink-0' : 'md:flex-1',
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
                    {status === 'saved' && !wanted ? (
                        <Link to="/jobs" className="hover:underline">
                            {t('pipeline.savedEmpty')}
                        </Link>
                    ) : t('pipeline.drop')}
                </p>
            )}
            {/* As many side by side as the width of the column takes. */}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-2">
                {rows.map(job => (
                    <Card
                        key={job.id}
                        job={job}
                        faded={dragging?.id === job.id}
                        onDrag={onDrag}
                        onMove={onMove}
                    />
                ))}
            </div>
        </section>
    );
}

/**
 * The whole card opens the job: its title is the link, stretched over
 * it, and the star and the menu sit above.
 */
function Card({ job, faded, onDrag, onMove }: {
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
        <article
            draggable
            onDragStart={e => {
                // Firefox only starts a drag that carries data.
                e.dataTransfer.setData('text/plain', job.id);
                e.dataTransfer.effectAllowed = 'move';
                onDrag(job);
            }}
            onDragEnd={() => onDrag(null)}
            className={cn(
                'relative flex items-start gap-3 rounded-lg border bg-card p-3',
                'hover:border-primary',
                faded && 'opacity-50'
            )}
        >
            <ScoreBadge job={job} />
            <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start gap-1">
                    <Link
                        to={`/jobs?status=${job.status}&job=${job.id}`}
                        // The card is what is dragged, not its link.
                        draggable={false}
                        className={cn(
                            'line-clamp-3 min-w-0 flex-1 font-medium leading-tight',
                            'after:absolute after:inset-0 after:rounded-lg'
                        )}
                    >
                        {job.title}
                    </Link>
                    <button
                        type="button"
                        title={t('jobs.favorite')}
                        aria-label={t('jobs.favorite')}
                        aria-pressed={job.favorite}
                        onClick={() => save.mutate({ id: job.id, favorite: !job.favorite })}
                        className={cn(
                            'relative z-10 -my-1 rounded-md p-1 hover:bg-accent',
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
                                    'relative z-10 -my-1 -mr-1 rounded-md p-1',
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
                <p className="truncate text-sm" title={facts}>
                    {employerOf(job).name}
                    {facts && <span className="text-muted-foreground">{` · ${facts}`}</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                    {sent
                        ? t('pipeline.applied', { date: formatCalendarDate(sent) })
                        : t('pipeline.since', { date: formatDate(job.utc_status_on) })}
                    {!due && job.follow_up_on
                        && ` · ${t('pipeline.next', { date: formatDay(job.follow_up_on) })}`}
                </p>
                <p className="flex flex-wrap gap-1.5 pt-0.5 empty:hidden">
                    {due && <Tag tone="maybe">{t('pipeline.due')}</Tag>}
                    {/* Most apply in the first days: this one should not wait. */}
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
                        <Tag tone="go">
                            <span title={pay} className="max-w-40 truncate">{pay}</span>
                        </Tag>
                    )}
                </p>
                {job.notes && (
                    <p className="truncate text-sm text-muted-foreground">{job.notes}</p>
                )}
                {job.status === 'interview' && (
                    <Link
                        to={`/jobs?status=interview&job=${job.id}&tab=apply`}
                        draggable={false}
                        className="relative z-10 inline-block text-sm text-primary hover:underline"
                    >
                        {t('pipeline.prepare')}
                    </Link>
                )}
            </div>
        </article>
    );
}

/** What the person asked to be reminded of, and the day came. */
function FollowUps({ jobs }: { jobs: Stats['follow_ups'] }) {
    const { t } = useTranslation();
    const save = useSaveJob();
    return (
        <Section
            title={t('pipeline.followUp')}
            subtitle={t('pipeline.followUpHint')}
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

/** How the search is going. */
function Numbers({ stats }: { stats: Stats }) {
    const { t } = useTranslation();
    const { applied, answered, weeks } = stats;
    const most = Math.max(1, ...weeks.map(week => week.applied));
    return (
        <div className="flex flex-wrap gap-x-12 gap-y-4 rounded-lg border bg-card p-5">
            <Stat label={t('pipeline.sent')} value={applied} />
            <Stat
                label={t('pipeline.rate')}
                value={applied ? `${Math.round(answered / applied * 100)}%` : '–'}
                note={t('pipeline.answered', { count: answered })}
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
