import { useEffect, useRef, useState } from 'react';
import {
    ChevronLeft,
    ChevronRight,
    Clock,
    Ellipsis,
    Plus,
    Radar,
    Search,
    Sparkles,
    X
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AddJob } from '@/components/add-job';
import { JobDetail, TABS, type Tab } from '@/components/job-detail';
import { mySkills } from '@/components/job-facts';
import { ActiveFilters, FilterMenu, type Picked } from '@/components/job-filters';
import { JobRow } from '@/components/job-row';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useConfirm } from '@/hooks/use-confirm';
import { recordClick } from '@/hooks/use-history';
import { useHunts, useStartHunt } from '@/hooks/use-hunts';
import { useJobs, useSaveJob, useSweep } from '@/hooks/use-jobs';
import { useMoveJob } from '@/hooks/use-move-job';
import { usePagedSearch } from '@/hooks/use-paged-search';
import { useProfile } from '@/hooks/use-profile';
import { useStats } from '@/hooks/use-stats';
import { cn, formatDateTime, isTyping } from '@/lib/utils';
import { PILES, SORTS, STATUSES, type Job, type Pile, type Sort, type Status } from '@shared/jobs';
import { groupVersions } from '@shared/parser/versions';

const SWEEP_SCORES = [55, 40, 70];
const SHORTCUTS = [
    ['j', 'j'], ['k', 'k'], ['o', 'o'], ['f', 'f'], ['a', 'a'], ['x', 'x'],
    ['1 2 3', 'tabs'], ['/', 'slash'], ['?', 'help']
] as const;
const MOVES: Record<string, Status> = { a: 'applied', x: 'archived' };

export default function JobsPage() {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const paging = usePagedSearch();
    const [params, setParams] = useSearchParams();
    const searchBox = useRef<HTMLInputElement>(null);
    const folder = params.get('status');
    const starred = params.has('favorite');
    const status = starred
        ? undefined
        : STATUSES.find(option => option === folder) ?? 'new';
    const title = `folders.${status ?? 'favorite'}` as const;
    const inbox = status === 'new';
    const [chosen, setChosen] = useState<Pile>();
    const [firstPile, setFirstPile] = useState<Pile>('go');
    const searching = !!paging.filters.search;
    const pile = chosen ?? (searching ? undefined : firstPile);
    const [picked, setPicked] = useState<Picked>(() => {
        const source = params.get('source');
        return source ? { source } : {};
    });
    const since = params.get('since') ?? undefined;
    const until = params.get('until') ?? undefined;
    const [sort, setSort] = useState<Sort>('score');
    const [tab, setTab] = useState<Tab>(() =>
        TABS.find(option => option === params.get('tab')) ?? 'read');
    const [adding, setAdding] = useState(false);
    const [helping, setHelping] = useState(false);
    const save = useSaveJob();
    const moveJob = useMoveJob();
    const sweep = useSweep();
    const startHunt = useStartHunt();
    const { data: hunts } = useHunts();
    const { data: stats } = useStats();
    const { data: profile } = useProfile();
    const hunting = !!hunts?.running;
    const { data, isPlaceholderData, error, refetch, isFetching } = useJobs({
        ...paging.filters, ...picked, status, sort, since, until,
        favorite: starred || picked.favorite || undefined,
        pile: inbox ? pile : undefined
    }, hunting);

    const selectedId = params.get('job');
    const groups = groupVersions(data?.rows ?? []);
    const shown = groups.flatMap(group => {
        const [head] = group;
        const job = group.find(one => one.id === selectedId) ?? head;
        return job && head
            ? [{ job, key: head.id, others: group.length - 1 }]
            : [];
    });
    const rows = shown.map(({ job }) => job);
    const selected = rows.find(job => job.id === selectedId);
    const versions = groups.find(jobs =>
        jobs.some(job => job.id === selectedId))?.filter(job => job.id !== selectedId);
    const noJobs = !!stats && !Object.values(stats.counts).some(Boolean);
    const filtered = !!paging.filters.search || !!since || Object.values(picked).some(Boolean);
    const mine = mySkills(profile?.known.skills);
    const myAreas = new Set(profile?.known.areas);

    function select(id: string | null) {
        setParams(current => {
            const next = new URLSearchParams(current);
            if (id) {
                next.set('job', id);
            } else {
                next.delete('job');
            }
            return next;
        }, { replace: true });
    }

    function narrow(next: Picked) {
        setPicked(next);
        paging.setPage(1);
    }

    useEffect(() => {
        paging.setPage(1);
        setChosen(undefined);
    }, [status]);

    const piles = data?.piles;
    useEffect(() => {
        if (piles) {
            setFirstPile(PILES.find(option => piles[option] > 0) ?? 'go');
        }
    }, [piles]);

    const firstId = isPlaceholderData ? undefined : rows[0]?.id;
    useEffect(() => {
        if (firstId && !selectedId && matchMedia('(min-width: 1024px)').matches) {
            select(firstId);
        }
    }, [firstId, selectedId]);

    function pickPile(next: Pile) {
        setChosen(next);
        paging.setPage(1);
        select(null);
    }

    async function dropVersions(others: Job[]) {
        for (const { id } of others) {
            await save.mutateAsync({ id, status: 'archived' });
        }
        toast(t('jobs.versionsDropped', { count: others.length }), {
            action: {
                label: t('common.undo'),
                onClick: () => others.forEach(({ id, status: from }) =>
                    save.mutate({ id, status: from }))
            }
        });
    }

    function move(job: Job, to: Status) {
        const index = rows.findIndex(row => row.id === job.id);
        const next = rows[index + 1] ?? rows[index - 1];
        moveJob(job, to, () => {
            if (index >= 0 && to !== 'interview' && to !== 'offer') {
                select(next?.id ?? null);
            }
        });
    }

    async function handleSweep(score: number) {
        const ok = await confirm({
            title: t('jobs.sweepTitle'),
            description: t('jobs.sweepBody', { score }),
            confirmLabel: t('jobs.sweepConfirm')
        });
        if (ok) {
            sweep.mutate(score, {
                onSuccess: ({ archived }) =>
                    toast.success(t('jobs.swept', { count: archived }))
            });
        }
    }

    useEffect(() => {
        function handleKey(e: KeyboardEvent) {
            if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) {
                return;
            }
            if (e.key === '/') {
                e.preventDefault();
                searchBox.current?.focus();
                return;
            }
            if (e.key === '?') {
                setHelping(true);
                return;
            }
            const wanted = TABS[Number(e.key) - 1];
            if (wanted && selectedId) {
                setTab(wanted);
                return;
            }
            if (!rows.length) {
                return;
            }
            const index = rows.findIndex(job => job.id === selectedId);
            const job = rows[index];
            if (e.key === 'j' || e.key === 'k') {
                const next = index + (e.key === 'j' ? 1 : -1);
                const to = rows[Math.max(0, Math.min(rows.length - 1, next))];
                if (to) {
                    select(to.id);
                }
                return;
            }
            if (!job) {
                return;
            }
            const status = MOVES[e.key];
            if (status) {
                move(job, status);
            } else if (e.key === 'f') {
                save.mutate({ id: job.id, favorite: !job.favorite });
            } else if (e.key === 'o' && job.url) {
                window.open(job.url, '_blank', 'noreferrer');
                recordClick(job.id, 'opened', job.url);
            }
        }
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    });

    if (noJobs) {
        return (
            <div className="mx-auto max-w-xl p-10">
                <NoJobs />
            </div>
        );
    }

    return (
        <div className="flex h-full">
            <section
                aria-label={t(title)}
                className={cn(
                    'flex h-full w-full shrink-0 flex-col border-r lg:w-[25rem]',
                    selectedId && 'hidden lg:flex'
                )}
            >
                <header className="relative space-y-3 border-b p-3">
                    <div className="flex items-baseline gap-2 px-1">
                        <h1 className="text-xl font-semibold">{t(title)}</h1>
                        {data && !inbox && (
                            <span className="text-sm tabular-nums text-muted-foreground">
                                {data.total}
                            </span>
                        )}
                        {hunting && (
                            <Link to="/hunt" className="ml-auto text-sm text-primary">
                                {t('jobs.hunting')}
                            </Link>
                        )}
                    </div>
                    <div className="flex gap-2">
                        <div className="relative min-w-0 flex-1">
                            <Search
                                className={cn(
                                    'absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2',
                                    'text-muted-foreground'
                                )}
                            />
                            <input
                                ref={searchBox}
                                value={paging.search}
                                onChange={e => {
                                    paging.setSearch(e.target.value);
                                    setChosen(undefined);
                                }}
                                onKeyDown={e => e.key === 'Escape' && e.currentTarget.blur()}
                                placeholder={t('jobs.search')}
                                aria-label={t('jobs.search')}
                                className={cn(
                                    'h-9 w-full rounded-md border bg-transparent pl-8 pr-2',
                                    'text-sm placeholder:text-muted-foreground'
                                )}
                            />
                        </div>
                        <FilterMenu
                            page={data}
                            picked={picked}
                            mine={mine}
                            myAreas={myAreas}
                            onChange={narrow}
                        />
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button size="sm" variant="outline" aria-label={t('jobs.more')}>
                                    <Ellipsis />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onSelect={() => setAdding(true)}>
                                    <Plus />
                                    {t('jobs.add')}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                {SWEEP_SCORES.map(score => (
                                    <DropdownMenuItem
                                        key={score}
                                        onSelect={() => void handleSweep(score)}
                                    >
                                        {t('jobs.sweep', { score })}
                                    </DropdownMenuItem>
                                ))}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem asChild>
                                    <a href="/api/jobs/export.csv" download>{t('jobs.export')}</a>
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => setHelping(true)}>
                                    {t('jobs.shortcuts')}
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                    <ActiveFilters picked={picked} onChange={narrow} />
                    {since && (
                        <button
                            type="button"
                            onClick={() => setParams({}, { replace: true })}
                            className={cn(
                                'inline-flex items-center gap-1 rounded-sm bg-primary/10',
                                'px-2 py-0.5 text-sm text-primary'
                            )}
                        >
                            {t('hunt.of', { when: formatDateTime(since) })}
                            <X className="h-3 w-3" aria-label={t('filters.remove')} />
                        </button>
                    )}
                    {inbox && piles && <Piles counts={piles} pile={pile} onPick={pickPile} />}
                    {searching && data && (
                        <OtherFolders counts={data.counts} current={status} />
                    )}
                    <div className="flex items-center gap-2 text-sm">
                        <button
                            type="button"
                            aria-pressed={picked.heat === 'hot'}
                            title={t('jobs.hotHint')}
                            onClick={() => narrow({
                                ...picked, heat: picked.heat === 'hot' ? undefined : 'hot'
                            })}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5',
                                'hover:border-primary',
                                picked.heat === 'hot'
                                    && 'border-primary bg-primary/10 font-medium text-primary'
                            )}
                        >
                            <Clock className="h-3.5 w-3.5" />
                            {t('heats.hot')}
                        </button>
                        <label className="ml-auto flex items-center gap-1.5 text-muted-foreground">
                            {t('jobs.sort')}
                            <select
                                value={sort}
                                onChange={e => {
                                    setSort(e.target.value as Sort);
                                    paging.setPage(1);
                                }}
                                className="rounded-sm bg-background py-0.5 text-foreground"
                            >
                                {SORTS.map(option => (
                                    <option key={option} value={option}>
                                        {t(`sort.${option}`)}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>
                </header>

                <div className="min-h-0 flex-1 overflow-y-auto">
                    {inbox && rows.length > 0 && pile === 'unread' && !hunting && (
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={startHunt.isPending}
                            onClick={() => startHunt.mutate({
                                sources: false, web: false, score: true
                            })}
                            className="mx-4 mt-3"
                        >
                            <Sparkles />
                            {t('jobs.unreadScore')}
                        </Button>
                    )}
                    {!data && error && (
                        <div className="space-y-3 p-8 text-center">
                            <p className="text-sm text-destructive">{error.message}</p>
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={isFetching}
                                onClick={() => void refetch()}
                            >
                                {t('common.retry')}
                            </Button>
                        </div>
                    )}
                    {!data && !error && (
                        <div className="space-y-4 p-4">
                            {[1, 2, 3, 4, 5].map(n => <Skeleton key={n} className="h-14" />)}
                        </div>
                    )}
                    {data && !rows.length && (
                        <Empty
                            inbox={inbox && !filtered}
                            unread={inbox ? data.piles.unread : 0}
                            onUnread={() => pickPile('unread')}
                        />
                    )}
                    <div className="space-y-1 p-2">
                        {shown.map(({ job, key, others }) => (
                            <JobRow
                                key={key}
                                job={job}
                                others={others}
                                selected={job.id === selectedId}
                                onSelect={() => select(job.id)}
                            />
                        ))}
                    </div>
                </div>

                {data && data.totalPages > 1 && (
                    <footer
                        className={cn(
                            'flex items-center justify-end gap-1 border-t px-4 py-2',
                            'text-sm text-muted-foreground'
                        )}
                    >
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            aria-label={t('common.previousPage')}
                            disabled={data.page <= 1}
                            onClick={() => paging.setPage(data.page - 1)}
                        >
                            <ChevronLeft />
                        </Button>
                        <span className="tabular-nums">
                            {t('jobs.page', { page: data.page, pages: data.totalPages })}
                        </span>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            aria-label={t('common.nextPage')}
                            disabled={data.page >= data.totalPages}
                            onClick={() => paging.setPage(data.page + 1)}
                        >
                            <ChevronRight />
                        </Button>
                    </footer>
                )}
            </section>

            <section className={cn('h-full min-w-0 flex-1', !selectedId && 'hidden lg:block')}>
                {selectedId ? (
                    <JobDetail
                        id={selectedId}
                        row={selected}
                        versions={versions ?? []}
                        onVersion={select}
                        onDropVersions={dropVersions}
                        mine={mine}
                        tab={tab}
                        onTab={setTab}
                        tagSuggestions={data?.tags.map(({ value }) => value) ?? []}
                        onMove={move}
                        onClose={() => select(null)}
                    />
                ) : (
                    <div className="flex h-full items-center justify-center p-10">
                        <div className="max-w-sm space-y-2 text-center text-muted-foreground">
                            <p>{t('jobs.pick')}</p>
                            <p className="text-sm">{t('jobs.pickKeys')}</p>
                        </div>
                    </div>
                )}
            </section>

            <Dialog open={adding} onOpenChange={setAdding}>
                {adding && (
                    <AddJob
                        onClose={() => setAdding(false)}
                        onAdded={job => {
                            setAdding(false);
                            setParams({ favorite: '1', job: job.id });
                        }}
                    />
                )}
            </Dialog>

            <Dialog open={helping} onOpenChange={setHelping}>
                <Shortcuts />
            </Dialog>
        </div>
    );
}

function Piles({ counts, pile, onPick }: {
    counts: Record<Pile, number>;
    pile: Pile | undefined;
    onPick: (pile: Pile) => void;
}) {
    const { t } = useTranslation();
    return (
        <div role="group" aria-label={t('jobs.piles')} className="flex flex-wrap gap-0.5">
            {PILES.map(option => (
                <button
                    key={option}
                    type="button"
                    aria-pressed={option === pile}
                    onClick={() => onPick(option)}
                    className={cn(
                        'whitespace-nowrap rounded-md px-1.5 py-1 text-sm',
                        option === pile
                            ? 'bg-primary/10 font-medium text-primary'
                            : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                    )}
                >
                    {t(`piles.${option}`)}
                    <span className="ml-1 text-xs font-normal tabular-nums">
                        {counts[option]}
                    </span>
                </button>
            ))}
        </div>
    );
}

function OtherFolders({ counts, current }: {
    counts: Record<Status, number>;
    current: Status | undefined;
}) {
    const { t } = useTranslation();
    const others = STATUSES.filter(status => status !== current && counts[status] > 0);
    return others.length > 0 && (
        <p className="flex flex-wrap gap-x-3 px-1 text-sm text-muted-foreground">
            {t('jobs.alsoIn')}
            {others.map(status => (
                <Link
                    key={status}
                    to={status === 'new' ? '?' : `?status=${status}`}
                    className="text-primary hover:underline"
                >
                    {`${t(`folders.${status}`)} ${counts[status]}`}
                </Link>
            ))}
        </p>
    );
}

function Shortcuts() {
    const { t } = useTranslation();
    return (
        <DialogContent className="max-w-sm" aria-describedby={undefined}>
            <DialogHeader>
                <DialogTitle>{t('jobs.shortcuts')}</DialogTitle>
            </DialogHeader>
            <dl className="grid grid-cols-[4rem_1fr] gap-y-2 text-sm">
                {SHORTCUTS.map(([key, name]) => (
                    <div key={key} className="contents">
                        <dt>
                            <kbd className="rounded-sm border px-1.5 py-0.5">{key}</kbd>
                        </dt>
                        <dd>{t(`shortcuts.${name}`)}</dd>
                    </div>
                ))}
            </dl>
        </DialogContent>
    );
}

function Empty({ inbox, unread, onUnread }: {
    inbox: boolean;
    unread: number;
    onUnread: () => void;
}) {
    const { t } = useTranslation();
    if (!inbox) {
        return (
            <p className="p-8 text-center text-sm text-muted-foreground">
                {t('common.noResults')}
            </p>
        );
    }
    return (
        <div className="space-y-3 p-8 text-center">
            <p className="font-semibold">{t('jobs.inboxZero')}</p>
            <p className="text-sm text-muted-foreground">{t('jobs.inboxZeroBody')}</p>
            <div className="flex justify-center gap-2">
                <Button asChild size="sm">
                    <Link to="/hunt">
                        <Radar />
                        {t('hunt.now')}
                    </Link>
                </Button>
                {unread > 0 && (
                    <Button size="sm" variant="outline" onClick={onUnread}>
                        {t('jobs.seeUnread', { count: unread })}
                    </Button>
                )}
            </div>
        </div>
    );
}

function NoJobs() {
    const { t } = useTranslation();
    return (
        <div className="space-y-3 pt-16 text-center">
            <h2 className="font-semibold">{t('jobs.empty')}</h2>
            <p className="text-sm text-muted-foreground">{t('jobs.emptyBody')}</p>
            <Button asChild>
                <Link to="/welcome">{t('welcome.open')}</Link>
            </Button>
        </div>
    );
}
