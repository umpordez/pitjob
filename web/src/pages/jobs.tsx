import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
    ChevronLeft,
    ChevronRight,
    Ellipsis,
    Flame,
    Plus,
    Radar,
    Search,
    Star,
    X
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Field } from '@/components/field';
import { JobDetail, type Tab } from '@/components/job-detail';
import { ago, mySkills, payOf, useFactsLine } from '@/components/job-facts';
import { ActiveFilters, FilterMenu, type Picked } from '@/components/job-filters';
import { Tag } from '@/components/page';
import { ScoreBadge } from '@/components/score-badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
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
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useConfirm } from '@/hooks/use-confirm';
import { useHunts, useStartHunt } from '@/hooks/use-hunts';
import { useAddJobFromUrl, useJobs, useSaveJob, useSweep } from '@/hooks/use-jobs';
import { usePagedSearch } from '@/hooks/use-paged-search';
import { useProfile } from '@/hooks/use-profile';
import { heatText } from '@/lib/facts';
import { cn } from '@/lib/utils';
import { employerOf } from '@shared/company';
import { PILES, SORTS, STATUSES, type Job, type Pile, type Sort, type Status } from '@shared/jobs';
import { groupVersions } from '@shared/versions';

// "Archive everything under": the first is what the AI calls a "no".
const SWEEP_SCORES = [55, 40, 70];
const SHORTCUTS = ['j', 'k', 'o', 's', 'a', 'x', 'f', '/', '?'] as const;
const MOVES: Record<string, Status> = { s: 'saved', a: 'applied', x: 'archived' };

/** Keys only act on the list when nobody is typing. */
function isTyping(target: EventTarget | null): boolean {
    const element = target as HTMLElement | null;
    return !!element?.closest('input, textarea, select, [contenteditable], [role="dialog"]');
}

/**
 * Three panes, like mail: the folders are in the sidebar, the list is
 * here on the left, and the job being read on the right.
 */
export default function JobsPage() {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const paging = usePagedSearch();
    const [params, setParams] = useSearchParams();
    const searchBox = useRef<HTMLInputElement>(null);
    // The folder comes from the address, so the sidebar links to it.
    const folder = params.get('status');
    const status = STATUSES.find(option => option === folder) ?? 'new';
    const inbox = status === 'new';
    // The inbox opens on the first pile with something in it, until
    // another one is picked.
    const [chosen, setChosen] = useState<Pile>();
    const [firstPile, setFirstPile] = useState<Pile>('go');
    const pile = chosen ?? firstPile;
    const [picked, setPicked] = useState<Picked>(() => {
        // Settings links here with the site already picked.
        const source = params.get('source');
        return source ? { source } : {};
    });
    // Set by the link of a search: only what that one brought.
    const since = params.get('since') ?? undefined;
    const [sort, setSort] = useState<Sort>('score');
    const [tab, setTab] = useState<Tab>('read');
    const [adding, setAdding] = useState(false);
    const [helping, setHelping] = useState(false);
    const save = useSaveJob();
    const sweep = useSweep();
    const startHunt = useStartHunt();
    const { data: hunts } = useHunts();
    const { data: profile } = useProfile();
    const hunting = !!hunts?.running;
    const { data, isPlaceholderData } = useJobs({
        ...paging.filters, ...picked, status, sort, since,
        favorite: picked.favorite || undefined,
        pile: inbox ? pile : undefined
    }, hunting);

    const selectedId = params.get('job');
    const groups = groupVersions(data?.rows ?? []);
    // One line per job: its best version, or the one being read.
    const rows = groups.map(group =>
        group.find(job => job.id === selectedId) ?? group[0]);
    const selected = rows.find(job => job.id === selectedId);
    const versions = groups.find(jobs =>
        jobs.some(job => job.id === selectedId))?.filter(job => job.id !== selectedId);
    const all = data && Object.values(data.counts).reduce((sum, n) => sum + n, 0);
    const filtered = !!paging.filters.search || !!since || Object.values(picked).some(Boolean);
    // In the words the facts of a job use, so they compare as they are.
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

    /** Any filter change goes back to the first page. */
    function narrow(next: Picked) {
        setPicked(next);
        paging.setPage(1);
    }

    // Another folder starts at its first page.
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

    // The reading pane is never empty while there is something to read.
    // While another list loads, the rows are still those of the last one.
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

    /** Keeps the version being read and puts the others away. */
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

    /**
     * Changes the status and goes on to the next job: the job leaves
     * the folder, and the hand stays on the keys.
     */
    function move(job: Job, to: Status) {
        if (job.status === to) {
            return;
        }
        const index = rows.findIndex(row => row.id === job.id);
        const next = rows[index + 1] ?? rows[index - 1];
        const { id, status: from, applied_on, follow_up_on } = job;
        save.mutate({ id, status: to }, {
            onSuccess: () => {
                if (index >= 0) {
                    select(next?.id ?? null);
                }
                toast(t('jobs.moved', { title: job.title, status: t(`status.${to}`) }), {
                    action: {
                        label: t('common.undo'),
                        // The dates too: applying sets them on the server.
                        onClick: () => save.mutate({
                            id, status: from, applied_on, follow_up_on
                        })
                    }
                });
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
            if (!rows.length) {
                return;
            }
            const index = rows.findIndex(job => job.id === selectedId);
            const job = rows[index];
            if (e.key === 'j' || e.key === 'k') {
                const next = index + (e.key === 'j' ? 1 : -1);
                select(rows[Math.max(0, Math.min(rows.length - 1, next))].id);
                return;
            }
            if (!job) {
                return;
            }
            if (MOVES[e.key]) {
                move(job, MOVES[e.key]);
            } else if (e.key === 'f') {
                save.mutate({ id: job.id, favorite: !job.favorite });
            } else if (e.key === 'o' && job.url) {
                window.open(job.url, '_blank', 'noreferrer');
            }
        }
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    });

    if (data && all === 0 && !filtered && !Object.values(data.counts).some(Boolean)) {
        return (
            <div className="mx-auto max-w-xl p-10">
                <NoJobs />
            </div>
        );
    }

    return (
        <div className="flex h-full">
            <section
                aria-label={t(`folders.${status}`)}
                className={cn(
                    'flex h-full w-full shrink-0 flex-col border-r lg:w-[25rem]',
                    selectedId && 'hidden lg:flex'
                )}
            >
                <header className="relative space-y-3 border-b p-3">
                    <div className="flex items-baseline gap-2 px-1">
                        <h1 className="text-xl font-semibold">{t(`folders.${status}`)}</h1>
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
                            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <input
                                ref={searchBox}
                                value={paging.search}
                                onChange={e => paging.setSearch(e.target.value)}
                                onKeyDown={e => e.key === 'Escape' && e.currentTarget.blur()}
                                placeholder={t('jobs.search')}
                                aria-label={t('jobs.search')}
                                className="h-9 w-full rounded-md border bg-transparent pl-8 pr-2 text-sm placeholder:text-muted-foreground"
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
                            className="inline-flex items-center gap-1 rounded-sm bg-primary/10 px-2 py-0.5 text-sm text-primary"
                        >
                            {t('jobs.fromLastHunt')}
                            <X className="h-3 w-3" aria-label={t('filters.remove')} />
                        </button>
                    )}
                    {inbox && piles && (
                        <div role="group" aria-label={t('jobs.piles')} className="flex flex-wrap gap-0.5">
                            {PILES.map(option => (
                                <button
                                    key={option}
                                    type="button"
                                    aria-pressed={option === pile}
                                    title={t(`pileHints.${option}`)}
                                    onClick={() => pickPile(option)}
                                    className={cn(
                                        'whitespace-nowrap rounded-md px-1.5 py-1 text-sm',
                                        option === pile
                                            ? 'bg-primary/10 font-medium text-primary'
                                            : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                                    )}
                                >
                                    {t(`piles.${option}`)}
                                    <span className="ml-1 text-xs font-normal tabular-nums">
                                        {piles[option]}
                                    </span>
                                </button>
                            ))}
                        </div>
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
                                'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 hover:border-primary',
                                picked.heat === 'hot'
                                    && 'border-primary bg-primary/10 font-medium text-primary'
                            )}
                        >
                            <Flame className="h-3.5 w-3.5" />
                            {t('jobs.hotOnly')}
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
                                    <option key={option} value={option}>{t(`sort.${option}`)}</option>
                                ))}
                            </select>
                        </label>
                    </div>
                </header>

                <div className="min-h-0 flex-1 overflow-y-auto">
                    {inbox && rows.length > 0 && (
                        <p className="px-4 pt-3 text-xs text-muted-foreground">
                            {t(`pileHints.${pile}`)}
                            {pile === 'unread' && !hunting && (
                                <button
                                    type="button"
                                    disabled={startHunt.isPending}
                                    onClick={() => startHunt.mutate({
                                        sources: false, web: false, score: true
                                    })}
                                    className="ml-1 text-primary hover:underline"
                                >
                                    {t('jobs.unreadScore')}
                                </button>
                            )}
                        </p>
                    )}
                    {!data && (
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
                        {rows.map((job, at) => (
                            <JobRow
                                key={groups[at][0].id}
                                job={job}
                                others={groups[at].length - 1}
                                selected={job.id === selectedId}
                                onSelect={() => select(job.id)}
                            />
                        ))}
                    </div>
                </div>

                {data && data.totalPages > 1 && (
                    <footer className="flex items-center justify-end gap-1 border-t px-4 py-2 text-sm text-muted-foreground">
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
                    <div className="flex h-full items-center justify-center p-10 text-center text-muted-foreground">
                        <div className="max-w-sm space-y-2">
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
                            // A job added by hand is saved, not new.
                            setParams({ status: 'saved', job: job.id });
                        }}
                    />
                )}
            </Dialog>

            <Dialog open={helping} onOpenChange={setHelping}>
                <DialogContent className="max-w-sm" aria-describedby={undefined}>
                    <DialogHeader>
                        <DialogTitle>{t('jobs.shortcuts')}</DialogTitle>
                    </DialogHeader>
                    <dl className="grid grid-cols-[2.5rem_1fr] gap-y-2 text-sm">
                        {SHORTCUTS.map(key => (
                            <div key={key} className="contents">
                                <dt>
                                    <kbd className="rounded-sm border px-1.5 py-0.5">{key}</kbd>
                                </dt>
                                <dd>{t(`shortcuts.${key === '/' ? 'slash' : key === '?' ? 'help' : key}`)}</dd>
                            </div>
                        ))}
                    </dl>
                </DialogContent>
            </Dialog>
        </div>
    );
}

const ELIGIBLE_TONES = { yes: 'go', unclear: 'maybe', no: 'blocker' } as const;

/**
 * What it takes to choose which one to open, and no more. Color only
 * for what decides: is it fresh, does it pay, can they be hired.
 */
function JobRow({ job, others, selected, onSelect }: {
    job: Job;
    /** How many more versions of it there are. */
    others: number;
    selected: boolean;
    onSelect: () => void;
}) {
    const { t } = useTranslation();
    const facts = useFactsLine()(job);
    const pay = payOf(job);
    const closed = !!job.utc_closed_on;
    return (
        <button
            type="button"
            aria-current={selected}
            onClick={onSelect}
            ref={element => {
                // j and k can walk past the edge of the screen.
                if (selected) {
                    element?.scrollIntoView({ block: 'nearest' });
                }
            }}
            className={cn(
                'flex w-full items-start gap-3 rounded-lg border border-transparent px-2 py-2.5',
                'text-left hover:bg-card focus-visible:-outline-offset-2',
                selected && 'border-primary bg-card'
            )}
        >
            <ScoreBadge job={job} />
            <span className="min-w-0 flex-1 space-y-1">
                <span className="line-clamp-2 font-semibold leading-snug">{job.title}</span>
                <span className="flex items-baseline gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate" title={facts}>
                        {employerOf(job).name}
                        {job.client && (
                            <span className="text-muted-foreground">
                                {` ${t('client.via', { agency: job.company })}`}
                            </span>
                        )}
                        {facts && (
                            <span className="text-muted-foreground">{` · ${facts}`}</span>
                        )}
                    </span>
                    {job.favorite && (
                        <Star className="h-3.5 w-3.5 shrink-0 self-center fill-maybe text-maybe" />
                    )}
                    <span
                        title={heatText(t, job.heat_why)}
                        className="shrink-0 text-xs tabular-nums text-muted-foreground"
                    >
                        {ago(t, job.posted_on)}
                    </span>
                </span>
                <span className="flex flex-wrap gap-1.5 pt-0.5 empty:hidden">
                    {closed && <Tag>{t('heats.closed')}</Tag>}
                    {!closed && job.heat === 'hot' && (
                        <Tag tone="action">
                            <Flame className="h-3 w-3" />
                            {t('heats.hot')}
                        </Tag>
                    )}
                    {!closed && job.heat === 'ghost' && (
                        <Tag tone="blocker">{t('heats.ghost')}</Tag>
                    )}
                    {job.eligible && (
                        <Tag tone={ELIGIBLE_TONES[job.eligible]}>
                            {t(`eligible.${job.eligible}`)}
                        </Tag>
                    )}
                    {pay && (
                        <Tag tone="go">
                            <span title={pay} className="max-w-56 truncate">{pay}</span>
                        </Tag>
                    )}
                    {others > 0 && <Tag>{t('jobs.versions', { count: others })}</Tag>}
                </span>
            </span>
        </button>
    );
}

/** An empty list says what to do next. */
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

/** Shown before there is any job: one button to the next step. */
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

// Mounts with its dialog, so it always starts clean.
function AddJob({ onClose, onAdded }: {
    onClose: () => void;
    onAdded: (job: Job) => void;
}) {
    const { t } = useTranslation();
    const fromUrl = useAddJobFromUrl();
    const save = useSaveJob();
    const [byHand, setByHand] = useState(false);
    const [values, setValues] = useState({
        url: '', title: '', company: '', description: ''
    });
    const change = (changes: Partial<typeof values>) =>
        setValues(current => ({ ...current, ...changes }));
    const pending = fromUrl.isPending || save.isPending;

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const onSuccess = ({ job }: { job: Job }) => {
            toast.success(t('jobs.added'));
            onAdded(job);
        };
        if (byHand) {
            save.mutate(values, { onSuccess });
        } else {
            fromUrl.mutate(values.url, { onSuccess });
        }
    }

    return (
        <DialogContent className="max-w-md" aria-describedby={undefined}>
            <DialogHeader>
                <DialogTitle>{t('jobs.add')}</DialogTitle>
            </DialogHeader>
            <div className="flex gap-2">
                {[false, true].map(option => (
                    <Button
                        key={String(option)}
                        size="sm"
                        variant={option === byHand ? 'default' : 'outline'}
                        aria-pressed={option === byHand}
                        onClick={() => setByHand(option)}
                    >
                        {t(option ? 'jobs.byHand' : 'jobs.fromUrl')}
                    </Button>
                ))}
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
                {byHand && (
                    <>
                        <Field
                            label={t('jobs.jobTitle')}
                            value={values.title}
                            onChange={e => change({ title: e.target.value })}
                            maxLength={300}
                            required
                            autoFocus
                        />
                        <Field
                            label={t('jobs.company')}
                            value={values.company}
                            onChange={e => change({ company: e.target.value })}
                            maxLength={200}
                        />
                    </>
                )}
                <Field
                    label={t('jobs.url')}
                    type="url"
                    placeholder="https://"
                    value={values.url}
                    onChange={e => change({ url: e.target.value })}
                    required={!byHand}
                    autoFocus={!byHand}
                />
                {byHand ? (
                    <div className="space-y-2">
                        <Label htmlFor="add-description">{t('jobs.description')}</Label>
                        <Textarea
                            id="add-description"
                            rows={6}
                            value={values.description}
                            onChange={e => change({ description: e.target.value })}
                        />
                    </div>
                ) : (
                    <p className="text-xs text-muted-foreground">{t('jobs.fromUrlHint')}</p>
                )}
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        {t('common.cancel')}
                    </Button>
                    <Button type="submit" disabled={pending}>
                        {t(pending
                            ? (byHand ? 'common.saving' : 'jobs.reading')
                            : 'jobs.add')}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
    );
}
