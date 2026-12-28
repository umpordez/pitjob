import { useState, type KeyboardEvent } from 'react';
import {
    ArrowLeft,
    Ban,
    Bell,
    Check,
    Copy,
    ExternalLink,
    Inbox,
    Mail,
    RotateCcw,
    Sparkles,
    Star
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DayPicks } from '@/components/day-picks';
import { ApplyTab, MESSAGE_ID } from '@/components/job-apply';
import { isDue } from '@/components/job-facts';
import { NotesTab } from '@/components/job-notes';
import { ReadTab, type VersionProps } from '@/components/job-read';
import { JobStage } from '@/components/job-stage';
import { ReplyDialog } from '@/components/reply-dialog';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useAssistant } from '@/hooks/use-assistant';
import { clicked } from '@/hooks/use-history';
import { useCloseJob, useJob, useSaveJob } from '@/hooks/use-jobs';
import { useMarkDuplicate } from '@/hooks/use-mark-duplicate';
import { useNow } from '@/hooks/use-now';
import {
    cn,
    formatAgo,
    formatCalendarDate,
    formatRelativeDay
} from '@/lib/utils';
import { employerOf, type About } from '@shared/company';
import { linkTo } from '@shared/facts';
import type { HistoryEntry } from '@shared/history';
import {
    APPLIED,
    WAITING,
    type Applied,
    type Job,
    type Status
} from '@shared/jobs';

export const TABS = ['read', 'apply', 'notes'] as const;

export type Tab = typeof TABS[number];

const VERDICT_COLORS = {
    go: 'bg-go/10 text-go',
    maybe: 'bg-maybe/10 text-maybe',
    no: 'bg-accent text-muted-foreground'
};

interface Shared extends VersionProps {
    mine: Set<string>;
    tab: Tab;
    onTab: (tab: Tab) => void;
    tagSuggestions: string[];
    onMove: (job: Job, status: Status) => void;
    onClose: () => void;
}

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
    return (
        <Detail
            key={job.id}
            job={job}
            description={full?.description}
            applied={data?.applied ?? []}
            original={data?.original ?? null}
            same={data?.same ?? []}
            about={data?.about}
            history={data?.history ?? []}
            {...rest}
        />
    );
}

function Detail({
    job, description, applied, original, same, about, history, versions, onVersion,
    onDropVersions, mine, tab, onTab, tagSuggestions, onMove, onClose
}: {
    job: Job;
    description: string | undefined;
    applied: Applied[];
    original: Applied | null;
    same: Applied[];
    about: About | null | undefined;
    history: HistoryEntry[];
} & Shared) {
    const { t } = useTranslation();
    const now = useNow();
    const opened = history.find(({ kind }) => kind === 'opened');
    const save = useSaveJob();
    const close = useCloseJob();
    const closed = !!job.utc_closed_on;
    const [replying, setReplying] = useState(false);
    const { setOpen, leaveOut } = useAssistant();
    const link = linkTo(job.url);

    function handleTabKey(e: KeyboardEvent) {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) {
            return;
        }
        const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length] ?? tab;
        onTab(next);
        document.getElementById(`tab-${next}`)?.focus();
    }

    function writeFollowUp() {
        onTab('apply');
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
                            {closed && (
                                <span className="ml-2 inline-block rounded bg-destructive/10 px-2 py-0.5 align-middle text-sm font-medium text-destructive">
                                    {t('heats.closed')}
                                </span>
                            )}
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
                            {link && opened && (
                                <span className="text-sm text-muted-foreground">
                                    {employerOf(job).name && ' · '}
                                    {t('history.openedAgo', {
                                        when: formatAgo(opened.utc_created_on, now)
                                    })}
                                </span>
                            )}
                        </p>
                        {original && (
                            <button
                                type="button"
                                onClick={() => onVersion(original.id)}
                                className="block text-left text-sm text-maybe hover:underline"
                            >
                                {t('duplicate.of', { title: jobLine(original) })}
                            </button>
                        )}
                        {!original && applied.map(other => (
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
                            {job.score ?? '-'}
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
                    {job.status === 'new' && (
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
                        </>
                    )}
                    {APPLIED.some(status => status === job.status) && (
                        <Button size="sm" variant="outline" onClick={() => setReplying(true)}>
                            <Mail />
                            {t('reply.got')}
                        </Button>
                    )}
                    {!original && ['saved', 'archived'].includes(job.status) && (
                        <Button
                            size="sm"
                            variant="ghost"
                            className="text-muted-foreground"
                            onClick={() => onMove(job, 'new')}
                        >
                            <Inbox />
                            {t('jobs.toInbox')}
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground"
                        disabled={close.isPending}
                        onClick={() => close.mutate({ id: job.id, closed: !closed })}
                    >
                        {closed ? <RotateCcw /> : <Ban />}
                        {t(closed ? 'jobs.markOpen' : 'jobs.markClosed')}
                    </Button>
                    {original && (
                        <Button
                            size="sm"
                            variant="ghost"
                            className="text-muted-foreground"
                            onClick={() => onMove(job, job.applied_on ? 'applied' : 'new')}
                        >
                            <RotateCcw />
                            {t('duplicate.unmark')}
                        </Button>
                    )}
                    {same.length > 0 && (
                        <DuplicateMenu job={job} same={same} onMarked={onVersion} />
                    )}
                </div>

                {job.status !== 'new' && <JobStage job={job} onMove={onMove} />}
                <FollowUp job={job} onWrite={writeFollowUp} />
                <Dialog open={replying} onOpenChange={setReplying}>
                    {replying && <ReplyDialog job={job} onClose={() => setReplying(false)} />}
                </Dialog>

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

const keyed = (label: string, key: string) => `${label} (${key})`;

const jobLine = ({ title, applied_on }: Applied): string =>
    applied_on ? `${title}, ${formatCalendarDate(applied_on)}` : title;

function DuplicateMenu({ job, same, onMarked }: {
    job: Job;
    same: Applied[];
    onMarked: (id: string) => void;
}) {
    const { t } = useTranslation();
    const mark = useMarkDuplicate();
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button size="sm" variant="ghost" className="text-muted-foreground">
                    <Copy />
                    {t('duplicate.mark')}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 max-w-md overflow-y-auto">
                <DropdownMenuLabel>{t('duplicate.which')}</DropdownMenuLabel>
                {same.map(other => (
                    <DropdownMenuItem
                        key={other.id}
                        onSelect={() => mark(job, other.id, () => onMarked(other.id))}
                    >
                        {jobLine(other)}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function FollowUp({ job, onWrite }: { job: Job; onWrite: () => void }) {
    const { t } = useTranslation();
    const save = useSaveJob();
    const [picking, setPicking] = useState(false);
    const { applied_on, follow_up_on: next } = job;
    const sent = APPLIED.some(status => status === job.status) && applied_on;
    if (!WAITING.some(status => status === job.status)) {
        return null;
    }
    const due = isDue(job);
    const asking = job.status === 'interview' && !next;

    function remind(day: string) {
        setPicking(false);
        save.mutate({ id: job.id, follow_up_on: day || null });
    }

    return (
        <div
            className={cn(
                'mt-3 space-y-2 rounded-md px-3 py-2 text-sm', due ? 'bg-maybe/10' : 'bg-accent'
            )}
        >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="min-w-48 flex-1">
                    {sent && `${t('follow.sent', {
                        date: formatCalendarDate(sent), when: formatRelativeDay(sent)
                    })} `}
                    {due && <span className="font-semibold text-maybe">{t('follow.due')}</span>}
                    {!due && next && t('follow.next', {
                        date: formatCalendarDate(next), when: formatRelativeDay(next)
                    })}
                    {asking && <span className="font-semibold">{t('follow.ask')}</span>}
                </p>
                {due && job.status === 'applied' && (
                    <Button size="sm" variant="outline" className="h-8" onClick={onWrite}>
                        {t('follow.write')}
                    </Button>
                )}
                {next && (
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-8"
                        disabled={save.isPending}
                        onClick={() => remind('')}
                    >
                        <Check />
                        {t('follow.done')}
                    </Button>
                )}
                {!asking && (
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-8"
                        aria-expanded={picking}
                        onClick={() => setPicking(!picking)}
                    >
                        <Bell />
                        {t(next ? 'follow.change' : 'follow.remind')}
                    </Button>
                )}
            </div>
            {(picking || asking) && (
                <DayPicks
                    label={t('jobs.follow_up_on')}
                    value={next?.slice(0, 10) ?? ''}
                    onChange={remind}
                />
            )}
        </div>
    );
}
