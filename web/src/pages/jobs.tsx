import { useEffect, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Download, Plus, Radar, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { SearchInput } from '@/components/data-table';
import { Field } from '@/components/field';
import { EligibleChip, JobDetail } from '@/components/job-detail';
import { PageHeader } from '@/components/page';
import { ScoreBadge } from '@/components/score-badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useConfirm } from '@/hooks/use-confirm';
import { useHunts } from '@/hooks/use-hunts';
import { useAddJobFromUrl, useJobs, useSaveJob, useSweep } from '@/hooks/use-jobs';
import { usePagedSearch } from '@/hooks/use-paged-search';
import { cn, formatCalendarDate } from '@/lib/utils';
import { SORTS, STATUSES, type Job, type Sort, type Status } from '@shared/jobs';

const SELECT = 'h-9 rounded-md border border-input bg-background px-2 text-sm';
const MIN_SCORES = [55, 70, 78];
// "Archive everything under": the first is what the AI calls a "no".
const SWEEP_SCORES = [55, 40, 70];
const SHORTCUTS = ['j', 'k', 'o', 's', 'a', 'x', 'f'] as const;
const MOVES: Record<string, Status> = { s: 'saved', a: 'applied', x: 'archived' };

/** Keys only act on the list when nobody is typing. */
function isTyping(target: EventTarget | null): boolean {
    const element = target as HTMLElement | null;
    return !!element?.closest('input, textarea, select, [contenteditable], [role="dialog"]');
}

export default function JobsPage() {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const paging = usePagedSearch();
    const [params, setParams] = useSearchParams();
    // It opens as an inbox: what is new, without what the AI said no to.
    const [status, setStatus] = useState<Status | undefined>('new');
    const [hideNo, setHideNo] = useState(true);
    const [minScore, setMinScore] = useState<number>();
    const [tag, setTag] = useState<string>();
    const [source, setSource] = useState<string>();
    const [favorite, setFavorite] = useState(false);
    const [sort, setSort] = useState<Sort>('score');
    const [sweepScore, setSweepScore] = useState(SWEEP_SCORES[0]);
    const [adding, setAdding] = useState(false);
    const save = useSaveJob();
    const sweep = useSweep();
    const { data: hunts } = useHunts();
    const hunting = !!hunts?.running;
    const { data } = useJobs({
        ...paging.filters, status, minScore, tag, source, sort,
        favorite: favorite || undefined,
        hideNo: hideNo || undefined
    }, hunting);

    const selectedId = params.get('job');
    const rows = data?.rows ?? [];
    const selected = rows.find(job => job.id === selectedId);
    const all = data && Object.values(data.counts).reduce((sum, n) => sum + n, 0);
    const filtered = !!paging.filters.search || minScore !== undefined
        || !!tag || !!source || favorite;

    function select(id: string | null) {
        setParams(id ? { job: id } : {}, { replace: true });
    }

    /** Any filter change goes back to the first page. */
    function filter<T>(set: (value: T) => void) {
        return (value: T) => {
            set(value);
            paging.setPage(1);
        };
    }

    /**
     * Changes the status and goes on to the next job: in a list of one
     * status the job leaves, and the hand stays on the keys.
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
                if (status && index >= 0) {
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

    async function handleSweep() {
        const ok = await confirm({
            title: t('jobs.sweepTitle'),
            description: t('jobs.sweepBody', { score: sweepScore }),
            confirmLabel: t('jobs.sweepConfirm')
        });
        if (ok) {
            sweep.mutate(sweepScore, {
                onSuccess: ({ archived }) =>
                    toast.success(t('jobs.swept', { count: archived }))
            });
        }
    }

    useEffect(() => {
        function handleKey(e: KeyboardEvent) {
            if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || !rows.length) {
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

    return (
        <div className="space-y-4">
            <PageHeader
                title={t('jobs.title')}
                subtitle={hunting ? t('jobs.hunting') : undefined}
            >
                <div className="flex gap-2">
                    <Button asChild size="sm" variant="outline">
                        <a href="/api/jobs/export.csv" download>
                            <Download />
                            {t('jobs.export')}
                        </a>
                    </Button>
                    <Button size="sm" onClick={() => setAdding(true)}>
                        <Plus />
                        {t('jobs.add')}
                    </Button>
                </div>
            </PageHeader>

            {data && all === 0 && !filtered ? <NoJobs /> : (
                <>
                    <div className="flex flex-wrap gap-2">
                        {[...STATUSES, undefined].map(option => (
                            <Button
                                key={option ?? 'all'}
                                size="sm"
                                variant={option === status ? 'default' : 'outline'}
                                aria-pressed={option === status}
                                onClick={() => filter(setStatus)(option)}
                            >
                                {option ? t(`status.${option}`) : t('jobs.all')}
                                <span className="tabular-nums opacity-70">
                                    {option ? data?.counts[option] : all}
                                </span>
                            </Button>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <SearchInput
                            value={paging.search}
                            onChange={paging.setSearch}
                            placeholder={t('jobs.search')}
                            className="w-64 [&_input]:h-9"
                        />
                        <select
                            aria-label={t('jobs.minScore')}
                            value={minScore ?? ''}
                            onChange={e => filter(setMinScore)(Number(e.target.value) || undefined)}
                            className={SELECT}
                        >
                            <option value="">{t('jobs.anyScore')}</option>
                            {MIN_SCORES.map(score => (
                                <option key={score} value={score}>
                                    {t('jobs.scoreFrom', { score })}
                                </option>
                            ))}
                        </select>
                        <select
                            aria-label={t('jobs.tag')}
                            value={tag ?? ''}
                            onChange={e => filter(setTag)(e.target.value || undefined)}
                            className={SELECT}
                        >
                            <option value="">{t('jobs.anyTag')}</option>
                            {data?.tags.map(({ value, count }) => (
                                <option key={value} value={value}>{`${value} (${count})`}</option>
                            ))}
                        </select>
                        <select
                            aria-label={t('jobs.source')}
                            value={source ?? ''}
                            onChange={e => filter(setSource)(e.target.value || undefined)}
                            className={SELECT}
                        >
                            <option value="">{t('jobs.anySource')}</option>
                            {data?.sources.map(({ value, count }) => (
                                <option key={value} value={value}>{`${value} (${count})`}</option>
                            ))}
                        </select>
                        <Button
                            size="sm"
                            variant={favorite ? 'default' : 'outline'}
                            aria-pressed={favorite}
                            onClick={() => filter(setFavorite)(!favorite)}
                        >
                            <Star />
                            {t('jobs.favorites')}
                        </Button>
                        <select
                            aria-label={t('jobs.sort')}
                            value={sort}
                            onChange={e => filter(setSort)(e.target.value as Sort)}
                            className={cn(SELECT, 'ml-auto')}
                        >
                            {SORTS.map(option => (
                                <option key={option} value={option}>{t(`sort.${option}`)}</option>
                            ))}
                        </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                        {data && (
                            <p className="text-muted-foreground">
                                {t('jobs.count', { count: data.total })}
                            </p>
                        )}
                        {hideNo && !!data?.hidden && (
                            <button
                                type="button"
                                className="text-primary hover:underline"
                                onClick={() => filter(setHideNo)(false)}
                            >
                                {t('jobs.hidden', { count: data.hidden })}
                            </button>
                        )}
                        {!hideNo && (
                            <button
                                type="button"
                                className="text-primary hover:underline"
                                onClick={() => filter(setHideNo)(true)}
                            >
                                {t('jobs.hideNo')}
                            </button>
                        )}
                        {!!data?.counts.new && (
                            <span className="ml-auto flex items-center gap-2">
                                <span className="text-muted-foreground">{t('jobs.sweep')}</span>
                                <select
                                    aria-label={t('jobs.sweep')}
                                    value={sweepScore}
                                    onChange={e => setSweepScore(Number(e.target.value))}
                                    className={cn(SELECT, 'h-8')}
                                >
                                    {SWEEP_SCORES.map(score => (
                                        <option key={score} value={score}>{score}</option>
                                    ))}
                                </select>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={sweep.isPending}
                                    onClick={handleSweep}
                                >
                                    {t('jobs.sweepConfirm')}
                                </Button>
                            </span>
                        )}
                    </div>

                    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                        <div className="space-y-3">
                            <div className="overflow-hidden rounded-lg border">
                                {!data && <Skeleton className="h-64" />}
                                {data && !rows.length && (
                                    <Empty
                                        inbox={status === 'new' && !filtered}
                                        hidden={hideNo ? data.hidden : 0}
                                        onShowHidden={() => filter(setHideNo)(false)}
                                    />
                                )}
                                {rows.map(job => (
                                    <JobRow
                                        key={job.id}
                                        job={job}
                                        selected={job.id === selectedId}
                                        onSelect={() => select(job.id)}
                                    />
                                ))}
                            </div>
                            {data && data.totalPages > 1 && (
                                <div className="flex items-center justify-end gap-2 text-sm">
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        aria-label={t('common.previousPage')}
                                        disabled={data.page <= 1}
                                        onClick={() => paging.setPage(data.page - 1)}
                                    >
                                        <ChevronLeft />
                                    </Button>
                                    <span className="tabular-nums">
                                        {data.page} / {data.totalPages}
                                    </span>
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        aria-label={t('common.nextPage')}
                                        disabled={data.page >= data.totalPages}
                                        onClick={() => paging.setPage(data.page + 1)}
                                    >
                                        <ChevronRight />
                                    </Button>
                                </div>
                            )}
                            <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                {SHORTCUTS.map(key => (
                                    <span key={key}>
                                        <kbd className="rounded border px-1 font-mono">{key}</kbd>
                                        {' '}
                                        {t(`shortcuts.${key}`)}
                                    </span>
                                ))}
                            </p>
                        </div>

                        <div className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
                            {selectedId ? (
                                <JobDetail
                                    id={selectedId}
                                    row={selected}
                                    tagSuggestions={data?.tags.map(({ value }) => value) ?? []}
                                    onMove={move}
                                    onDeleted={() => select(null)}
                                />
                            ) : (
                                <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                                    {t('jobs.pick')}
                                </p>
                            )}
                        </div>
                    </div>
                </>
            )}

            <Dialog open={adding} onOpenChange={setAdding}>
                {adding && (
                    <AddJob
                        onClose={() => setAdding(false)}
                        onAdded={job => {
                            setAdding(false);
                            // A job added by hand is saved, not new.
                            setStatus(undefined);
                            select(job.id);
                        }}
                    />
                )}
            </Dialog>
        </div>
    );
}

function JobRow({ job, selected, onSelect }: {
    job: Job;
    selected: boolean;
    onSelect: () => void;
}) {
    const { t } = useTranslation();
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
                'flex w-full items-start gap-3 border-b p-3 text-left last:border-0 hover:bg-muted/40',
                selected && 'bg-muted'
            )}
        >
            <ScoreBadge job={job} />
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{job.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                    {[job.company, job.location, job.salary].filter(Boolean).join(' · ')}
                </p>
                {job.summary && <p className="mt-1 line-clamp-2 text-xs">{job.summary}</p>}
                <p className="mt-1 flex flex-wrap gap-1 empty:hidden">
                    <EligibleChip job={job} />
                    {job.blockers.map(blocker => (
                        <span
                            key={blocker}
                            title={blocker}
                            className="max-w-full truncate rounded-full bg-red-100 px-1.5 text-[11px] text-red-800 dark:bg-red-900/40 dark:text-red-300"
                        >
                            {blocker}
                        </span>
                    ))}
                    {job.tags.map(tag => (
                        <span key={tag} className="rounded-full bg-muted px-1.5 text-[11px]">
                            {tag}
                        </span>
                    ))}
                </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-muted-foreground">
                <span>{t(`status.${job.status}`)}</span>
                {job.posted_on && <span>{formatCalendarDate(job.posted_on)}</span>}
                {job.favorite && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}
            </div>
        </button>
    );
}

/** An empty list says what to do next. */
function Empty({ inbox, hidden, onShowHidden }: {
    inbox: boolean;
    hidden: number;
    onShowHidden: () => void;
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
        <div className="space-y-3 p-8 text-center text-sm">
            <p className="font-medium">{t('jobs.inboxZero')}</p>
            <p className="text-muted-foreground">{t('jobs.inboxZeroBody')}</p>
            <div className="flex justify-center gap-2">
                <Button asChild size="sm">
                    <Link to="/hunt">
                        <Radar />
                        {t('hunt.now')}
                    </Link>
                </Button>
                {hidden > 0 && (
                    <Button size="sm" variant="outline" onClick={onShowHidden}>
                        {t('jobs.hidden', { count: hidden })}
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
        <div className="space-y-3 rounded-lg border border-dashed p-10 text-center">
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
