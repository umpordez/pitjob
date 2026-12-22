import type { KeyboardEvent } from 'react';
import { ArrowLeft, Check, ExternalLink, Sparkles, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ApplyTab, MESSAGE_ID } from '@/components/job-apply';
import { isDue } from '@/components/job-facts';
import { NotesTab } from '@/components/job-notes';
import { ReadTab, type VersionProps } from '@/components/job-read';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAssistant } from '@/hooks/use-assistant';
import { clicked } from '@/hooks/use-history';
import { useJob, useSaveJob } from '@/hooks/use-jobs';
import { useNow } from '@/hooks/use-now';
import {
    cn,
    dayIn,
    formatAgo,
    formatCalendarDate,
    formatRelativeDay
} from '@/lib/utils';
import { employerOf, type About } from '@shared/company';
import { linkTo } from '@shared/facts';
import type { HistoryEntry } from '@shared/history';
import {
    FOLLOW_UP_DAYS,
    STATUSES,
    type Applied,
    type Job,
    type Status
} from '@shared/jobs';

const SELECT = 'h-9 rounded-md border border-input bg-transparent px-2 text-sm';

export const TABS = ['read', 'apply', 'notes'] as const;

/** read: should I, and what it says. apply: what to paste. */
export type Tab = typeof TABS[number];

const VERDICT_COLORS = {
    go: 'bg-go/10 text-go',
    maybe: 'bg-maybe/10 text-maybe',
    no: 'bg-accent text-muted-foreground'
};

interface Shared extends VersionProps {
    /** The person's skills, to mark the ones a posting asks for. */
    mine: Set<string>;
    tab: Tab;
    onTab: (tab: Tab) => void;
    tagSuggestions: string[];
    /** A change of status: the page moves on to the next job. */
    onMove: (job: Job, status: Status) => void;
    onClose: () => void;
}

/**
 * Everything about one job. `row` is what the list already has, shown
 * while the whole job (with the description) loads.
 */
export function JobDetail({ id, row, ...rest }: {
    id: string;
    row?: Job;
} & Shared) {
    const { data } = useJob(id);
    const full = data?.job;
    const job = full ?? row;
    if (!job) {
        return (
            <div className="space-y-4 p-8">
                <Skeleton className="h-7 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-9 w-72" />
                <Skeleton className="h-64" />
            </div>
        );
    }
    // The key gives each job its own notes and drafts.
    return (
        <Detail
            key={job.id}
            job={job}
            description={full?.description}
            applied={data?.applied ?? []}
            about={data?.about}
            history={data?.history ?? []}
            {...rest}
        />
    );
}

function Detail({
    job, description, applied, about, history, versions, onVersion, onDropVersions, mine, tab,
    onTab, tagSuggestions, onMove, onClose
}: {
    job: Job;
    /** undefined while it loads. */
    description: string | undefined;
    /** Where they applied in the same company. */
    applied: Applied[];
    /** null when nobody looked the company up. */
    about: About | null | undefined;
    /** What was done with it, the newest first. */
    history: HistoryEntry[];
} & Shared) {
    const { t } = useTranslation();
    const now = useNow();
    const opened = history.find(({ kind }) => kind === 'opened');
    const save = useSaveJob();
    const { setOpen, leaveOut } = useAssistant();
    const link = linkTo(job.url);

    /** Left and right walk the tabs, as in any tab list. */
    function handleTabKey(e: KeyboardEvent) {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) {
            return;
        }
        const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
        onTab(next);
        document.getElementById(`tab-${next}`)?.focus();
    }

    function writeFollowUp() {
        onTab('apply');
        // The tab shows on the next frame: only then is there where to go.
        requestAnimationFrame(() =>
            document.getElementById(MESSAGE_ID)?.scrollIntoView({ block: 'start' }));
    }

    return (
        <article className="flex h-full flex-col">
            <header className="border-b bg-card px-5 pt-5 md:px-8">
                <div className="flex items-start gap-4">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="-ml-2 h-8 w-8 lg:hidden"
                        aria-label={t('jobs.back')}
                        onClick={onClose}
                    >
                        <ArrowLeft />
                    </Button>
                    <div className="min-w-0 flex-1">
                        <h2 className="text-xl font-semibold leading-tight md:text-2xl">
                            {job.title}
                        </h2>
                        <p className="mt-1">
                            {employerOf(job).name}
                            {job.hirer === 'agency' && (
                                <span
                                    className="text-muted-foreground"
                                    title={t('jobs.linkAgency')}
                                >
                                    {job.client
                                        ? ` (${t('client.via', { agency: job.company })})`
                                        : ` (${t('hirers.agency').toLowerCase()})`}
                                </span>
                            )}
                        </p>
                        {applied.map(other => (
                            <button
                                key={other.id}
                                type="button"
                                onClick={() => onVersion(other.id)}
                                className="block text-left text-sm text-maybe hover:underline"
                            >
                                {t('jobs.appliedHere', {
                                    title: other.title,
                                    date: other.applied_on
                                        && formatCalendarDate(other.applied_on)
                                })}
                            </button>
                        ))}
                    </div>
                    <p
                        className={cn(
                            'shrink-0 rounded-lg px-3 py-2 text-center leading-tight',
                            VERDICT_COLORS[job.verdict ?? 'no']
                        )}
                    >
                        <span className="block text-2xl font-semibold tabular-nums">
                            {job.score ?? '–'}
                        </span>
                        <span className="text-sm font-medium">
                            {job.verdict ? t(`verdict.${job.verdict}`) : t('jobs.notScored')}
                        </span>
                    </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                    {link && (
                        <Button asChild size="sm">
                            <a
                                href={job.url}
                                target="_blank"
                                rel="noreferrer"
                                title={keyed(t('shortcuts.o'), 'o')}
                                {...clicked(job.id, 'opened', job.url)}
                            >
                                <ExternalLink />
                                {t(job.via ? 'jobs.openVia' : 'jobs.openOn', {
                                    host: link.host, via: job.via
                                })}
                            </a>
                        </Button>
                    )}
                    {link && opened && (
                        <span className="text-sm text-muted-foreground">
                            {t('history.openedAgo', {
                                when: formatAgo(opened.utc_created_on, now)
                            })}
                        </span>
                    )}
                    {job.status === 'new' ? (
                        <>
                            {([['saved', 's'], ['archived', 'x']] as const).map(([to, key]) => (
                                <Button
                                    key={to}
                                    size="sm"
                                    variant="outline"
                                    title={keyed(t(`shortcuts.${key}`), key)}
                                    aria-keyshortcuts={key}
                                    onClick={() => onMove(job, to)}
                                >
                                    {t(to === 'saved' ? 'jobs.save' : 'jobs.dismiss')}
                                </Button>
                            ))}
                        </>
                    ) : (
                        <select
                            aria-label={t('jobs.status')}
                            value={job.status}
                            onChange={e => onMove(job, e.target.value as Status)}
                            className={SELECT}
                        >
                            {STATUSES.map(status => (
                                <option key={status} value={status}>{t(`status.${status}`)}</option>
                            ))}
                        </select>
                    )}
                    {/* Also from the inbox: many apply without saving first. */}
                    {['new', 'saved', 'archived'].includes(job.status) && (
                        <Button
                            size="sm"
                            variant="outline"
                            title={keyed(t('shortcuts.a'), 'a')}
                            aria-keyshortcuts="a"
                            onClick={() => onMove(job, 'applied')}
                        >
                            <Check />
                            {t('jobs.markApplied')}
                        </Button>
                    )}
                </div>

                <FollowUp job={job} onWrite={writeFollowUp} />

                <div className="mt-3 flex items-end gap-1">
                    <div role="tablist" className="-mb-px flex flex-1 gap-5">
                        {TABS.map(option => (
                            <button
                                key={option}
                                id={`tab-${option}`}
                                type="button"
                                role="tab"
                                aria-selected={option === tab}
                                aria-controls={`panel-${option}`}
                                tabIndex={option === tab ? 0 : -1}
                                onClick={() => onTab(option)}
                                onKeyDown={handleTabKey}
                                className={cn(
                                    'border-b-2 border-transparent pb-2.5 text-muted-foreground',
                                    'hover:text-foreground',
                                    option === tab && 'border-primary font-semibold text-foreground'
                                )}
                            >
                                {t(`tabs.${option}`)}
                            </button>
                        ))}
                    </div>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="mb-1 text-muted-foreground"
                        onClick={() => {
                            leaveOut(null);
                            setOpen(true);
                        }}
                    >
                        <Sparkles />
                        {t('nav.ask')}
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="mb-1 h-9 w-9"
                        title={keyed(t('jobs.favorite'), 'f')}
                        aria-label={t('jobs.favorite')}
                        aria-keyshortcuts="f"
                        aria-pressed={job.favorite}
                        onClick={() => save.mutate({ id: job.id, favorite: !job.favorite })}
                    >
                        <Star className={cn(job.favorite && 'fill-maybe text-maybe')} />
                    </Button>
                </div>
            </header>

            {/* All three stay: a text being written goes on, and each
                keeps its place when they come back to it. */}
            {TABS.map(option => (
                <div
                    key={option}
                    id={`panel-${option}`}
                    role="tabpanel"
                    aria-labelledby={`tab-${option}`}
                    hidden={option !== tab}
                    className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-8"
                >
                    {option === 'read' && (
                        <ReadTab
                            about={about}
                            job={job}
                            description={description}
                            mine={mine}
                            versions={versions}
                            onVersion={onVersion}
                            onDropVersions={onDropVersions}
                        />
                    )}
                    {option === 'apply' && (
                        <ApplyTab job={job} onApplied={() => onMove(job, 'applied')} />
                    )}
                    {option === 'notes' && (
                        <NotesTab
                            job={job}
                            history={history}
                            tagSuggestions={tagSuggestions}
                            onClose={onClose}
                        />
                    )}
                </div>
            ))}
        </article>
    );
}

/** "Save (s)": a button says its key where the mouse stops. */
const keyed = (label: string, key: string) => `${label} (${key})`;

/**
 * After applying: when it went and when to write again. On the day,
 * it asks for the one thing there is to do.
 */
function FollowUp({ job, onWrite }: { job: Job; onWrite: () => void }) {
    const { t } = useTranslation();
    const save = useSaveJob();
    const { applied_on: sent, follow_up_on: next } = job;
    if (!sent || !['applied', 'interview', 'offer'].includes(job.status)) {
        return null;
    }
    const due = isDue(job);
    return (
        <div
            className={cn(
                'mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md px-3 py-2 text-sm',
                due ? 'bg-maybe/10' : 'bg-accent'
            )}
        >
            <p className="min-w-48 flex-1">
                {t('follow.sent', {
                    date: formatCalendarDate(sent), when: formatRelativeDay(sent)
                })}
                {due && (
                    <span className="font-semibold text-maybe">{` ${t('follow.due')}`}</span>
                )}
                {!due && next && job.status === 'applied' && ` ${t('follow.next', {
                    date: formatCalendarDate(next), when: formatRelativeDay(next)
                })}`}
            </p>
            {due && (
                <>
                    <Button size="sm" variant="outline" className="h-8" onClick={onWrite}>
                        {t('follow.write')}
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-8"
                        disabled={save.isPending}
                        onClick={() => save.mutate({
                            id: job.id, follow_up_on: dayIn(FOLLOW_UP_DAYS)
                        })}
                    >
                        <Check />
                        {t('follow.done', { count: FOLLOW_UP_DAYS })}
                    </Button>
                </>
            )}
        </div>
    );
}
