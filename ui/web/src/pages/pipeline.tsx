import { useEffect, useMemo, useRef, useState } from 'react';
import {
    Check,
    ChevronRight,
    Clock,
    Copy,
    Ellipsis,
    Mail,
    Search,
    Star
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { ago, DeadlineTag, isDue, payOf, useFactsLine } from '@/components/job-facts';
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
import { useAllJobs, useSaveJob } from '@/hooks/use-jobs';
import { useMarkDuplicate } from '@/hooks/use-mark-duplicate';
import { useMoveJob } from '@/hooks/use-move-job';
import { useStats } from '@/hooks/use-stats';
import {
    FILTER_NAMES,
    hasSentTime,
    isFresh,
    isQuiet,
    passes,
    PIPELINE_SORTS,
    repeatsIn,
    searchJobs,
    SORT_NAMES,
    type PipelineFilter,
    type Repeats
} from '@/lib/pipeline';
import { ARCHIVED, likelyNext, STAGES, type Stage } from '@/lib/stages';
import {
    cn, formatCalendarDate, formatDate, formatDateTime, formatDay, isTyping
} from '@/lib/utils';
import { employerOf } from '@shared/company';
import type { Job, Status } from '@shared/jobs';
import type { Stats } from '@shared/stats';

const READ_ORDER: Status[] = ['offer', 'interview', 'saved', 'applied', 'rejected'];

type Move = (job: Job, to: Status) => void;

export default function PipelinePage() {
    const { t } = useTranslation();
    const move = useMoveJob();
    const { data: stats } = useStats();
    const [dragging, setDragging] = useState<Job | null>(null);
    const [replying, setReplying] = useState(false);
    const [params, setParams] = useSearchParams();
    const search = params.get('q') ?? '';
    const picked = FILTER_NAMES.filter(name => params.getAll('only').includes(name));
    const sort = SORT_NAMES.find(name => name === params.get('sort')) ?? 'latest';
    const { data: jobs } = useAllJobs(READ_ORDER);
    const repeats = useMemo(() => repeatsIn(jobs ?? []), [jobs]);
    const found = searchJobs(jobs ?? [], search);
    const shown = found
        .filter(job => picked.every(name => passes(job, name, repeats)))
        .sort(PIPELINE_SORTS[sort]);
    const narrowed = !!search.trim() || picked.length > 0;
    const inStage = (status: Status) => shown.filter(job => job.status === status);

    function change(edit: (next: URLSearchParams) => void) {
        setParams(current => {
            const next = new URLSearchParams(current);
            edit(next);
            return next;
        }, { replace: true });
    }

    function setSearch(text: string) {
        change(next => text ? next.set('q', text) : next.delete('q'));
    }

    function toggle(name: PipelineFilter) {
        change(next => picked.includes(name)
            ? next.delete('only', name)
            : next.append('only', name));
    }

    function clear() {
        change(next => {
            next.delete('q');
            next.delete('only');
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
            <PageHeader title={t('pipeline.title')}>
                <Button size="sm" onClick={() => setReplying(true)}>
                    <Mail />
                    {t('reply.got')}
                </Button>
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
            <div className="z-20 space-y-2 bg-background py-2 md:sticky md:top-0">
                <div className="flex flex-wrap items-center gap-2">
                    <SearchBox value={search} onChange={setSearch} />
                    {FILTER_NAMES.map(name => (
                        <FilterChip
                            key={name}
                            name={name}
                            count={found.filter(job => passes(job, name, repeats)).length}
                            on={picked.includes(name)}
                            onToggle={() => toggle(name)}
                        />
                    ))}
                    <select
                        value={sort}
                        aria-label={t('jobs.sort')}
                        onChange={e => change(next => next.set('sort', e.target.value))}
                        className="ml-auto h-9 rounded-md border bg-card px-2 text-sm"
                    >
                        {SORT_NAMES.map(name => (
                            <option key={name} value={name}>{t(`pipeline.sorts.${name}`)}</option>
                        ))}
                    </select>
                </div>
                <StageBar
                    countOf={status => jobs && inStage(status).length}
                    dragging={dragging}
                    onDrop={handleDrop}
                />
            </div>
            {!jobs && <Skeleton className="h-60" />}
            {jobs && !shown.length && (narrowed ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                    {t('pipeline.nothing')}
                    {' '}
                    <button
                        type="button"
                        onClick={clear}
                        className="text-primary hover:underline"
                    >
                        {t('pipeline.clear')}
                    </button>
                </p>
            ) : (
                <Link to="/jobs" className="block text-sm text-muted-foreground hover:underline">
                    {t('pipeline.savedEmpty')}
                </Link>
            ))}
            {READ_ORDER.flatMap(status => STAGES.filter(stage => stage.status === status))
                .map(stage => (
                    <StageList
                        key={stage.status}
                        stage={stage}
                        rows={inStage(stage.status)}
                        repeats={repeats}
                        open={narrowed || stage.status !== 'rejected'}
                        dragging={dragging}
                        onDrag={setDragging}
                        onMove={move}
                    />
                ))}
        </div>
    );
}

function SearchBox({ value, onChange }: {
    value: string;
    onChange: (value: string) => void;
}) {
    const { t } = useTranslation();
    const box = useRef<HTMLInputElement>(null);

    useEffect(() => {
        function handleKey(e: KeyboardEvent) {
            if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target)) {
                e.preventDefault();
                box.current?.focus();
            }
        }
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, []);

    return (
        <div className="relative w-full sm:w-72">
            <Search
                className={cn(
                    'absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2',
                    'text-muted-foreground'
                )}
            />
            <input
                ref={box}
                value={value}
                onChange={e => onChange(e.target.value)}
                onKeyDown={e => e.key === 'Escape' && onChange('')}
                placeholder={t('pipeline.search')}
                aria-label={t('pipeline.search')}
                className={cn(
                    'h-9 w-full rounded-md border bg-card pl-8 pr-2 text-sm',
                    'placeholder:text-muted-foreground'
                )}
            />
        </div>
    );
}

function FilterChip({ name, count, on, onToggle }: {
    name: PipelineFilter;
    count: number;
    on: boolean;
    onToggle: () => void;
}) {
    const { t } = useTranslation();
    if (!count && !on) {
        return null;
    }
    return (
        <Button
            size="sm"
            variant="outline"
            className={cn(on && 'border-primary text-primary')}
            aria-pressed={on}
            title={name === 'quiet' ? t('pipeline.quietHint') : undefined}
            onClick={onToggle}
        >
            {t(`pipeline.filters.${name}`)}
            <span className="tabular-nums text-muted-foreground">{count}</span>
        </Button>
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

function StageBar({ countOf, dragging, onDrop }: {
    countOf: (status: Status) => number | undefined;
    dragging: Job | null;
    onDrop: (status: Status) => void;
}) {
    return (
        <div className="flex flex-wrap gap-2">
            {STAGES.map(stage => (
                <StageTile
                    key={stage.status}
                    stage={stage}
                    count={countOf(stage.status)}
                    dragging={dragging}
                    onDrop={onDrop}
                />
            ))}
            {dragging && (
                <StageTile
                    stage={ARCHIVED}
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

function StageList({ stage, rows, repeats, open, dragging, onDrag, onMove }: {
    stage: Stage;
    rows: Job[];
    repeats: Repeats;
    open: boolean;
    dragging: Job | null;
    onDrag: (job: Job | null) => void;
    onMove: Move;
}) {
    const { status, icon: Icon, tone } = stage;
    const { t } = useTranslation();
    if (!rows.length) {
        return null;
    }

    return (
        <details
            id={listId(status)}
            open={open}
            className="group scroll-mt-28"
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
                <span className="text-sm tabular-nums text-muted-foreground">{rows.length}</span>
            </summary>
            <ul className="divide-y rounded-lg border bg-card">
                {rows.map(job => (
                    <Row
                        key={job.id}
                        job={job}
                        first={repeats.get(job.id)}
                        faded={dragging?.id === job.id}
                        onDrag={onDrag}
                        onMove={onMove}
                    />
                ))}
            </ul>
        </details>
    );
}

function Row({ job, first, faded, onDrag, onMove }: {
    job: Job;
    first?: Job;
    faded: boolean;
    onDrag: (job: Job | null) => void;
    onMove: Move;
}) {
    const { t } = useTranslation();
    const save = useSaveJob();
    const markDuplicate = useMarkDuplicate();
    const facts = useFactsLine()(job);
    const pay = payOf(job);
    const due = isDue(job);
    const others = [...STAGES, ARCHIVED].filter(({ status }) => status !== job.status);
    const sent = job.status === 'applied' ? job.applied_on : null;
    const sentOn = sent && (hasSentTime(job)
        ? formatDateTime(job.utc_status_on)
        : formatCalendarDate(sent));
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
                    'lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,3fr)_9rem]'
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
                    {first && (
                        <Tag tone="blocker">
                            <span title={t('duplicate.of', { title: first.title })}>
                                {t('duplicate.maybe')}
                            </span>
                        </Tag>
                    )}
                    {due && <Tag tone="maybe">{t('pipeline.due')}</Tag>}
                    {!due && job.follow_up_on && (
                        <Tag>{t('pipeline.next', { date: formatDay(job.follow_up_on) })}</Tag>
                    )}
                    <DeadlineTag job={job} />
                    {isFresh(job) && (
                        <Tag tone="action">
                            <Clock className="h-3 w-3" />
                            {t('heats.hot')}
                        </Tag>
                    )}
                    {isQuiet(job) && (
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
                    title={sentOn
                        ? t('pipeline.applied', { date: sentOn })
                        : t('pipeline.since', { date: formatDate(job.utc_status_on) })}
                    className={cn(
                        'whitespace-nowrap text-sm tabular-nums',
                        'text-muted-foreground lg:text-right'
                    )}
                >
                    {sentOn ?? formatDate(job.utc_status_on)}
                </time>
                {job.notes && (
                    <p className="truncate text-sm text-muted-foreground lg:col-span-4">
                        {job.notes}
                    </p>
                )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
                {likelyNext(job.status).map(({ status, icon: Icon }) => (
                    <button
                        key={status}
                        type="button"
                        title={`${t('pipeline.moveTo')}: ${t(`status.${status}`)}`}
                        aria-label={`${t('pipeline.moveTo')}: ${t(`status.${status}`)}`}
                        onClick={() => onMove(job, status)}
                        className={cn(
                            'relative z-10 inline-flex h-8 items-center gap-1.5 rounded-md border',
                            'bg-card px-2 text-sm text-muted-foreground',
                            'hover:border-primary hover:text-foreground'
                        )}
                    >
                        <Icon className="h-4 w-4" />
                        <span className="hidden xl:inline">{t(`status.${status}`)}</span>
                    </button>
                ))}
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
                        {first && (
                            <>
                                <DropdownMenuItem onSelect={() => markDuplicate(job, first.id)}>
                                    <Copy />
                                    {t('duplicate.mark')}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                            </>
                        )}
                        <DropdownMenuLabel>{t('pipeline.moveTo')}</DropdownMenuLabel>
                        {others.map(stage => (
                            <DropdownMenuItem
                                key={stage.status}
                                onSelect={() => onMove(job, stage.status)}
                            >
                                <stage.icon />
                                {t(`status.${stage.status}`)}
                            </DropdownMenuItem>
                        ))}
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
