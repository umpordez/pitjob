import { useState, type ReactNode } from 'react';
import { Copy, ExternalLink, Sparkles, Star, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChipInput } from '@/components/chips';
import { Field } from '@/components/field';
import { ScoreBadge } from '@/components/score-badge';
import { TellSummary } from '@/components/tells';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useConfirm } from '@/hooks/use-confirm';
import {
    useDeleteJob,
    useDraft,
    useJob,
    useSaveJob,
    useScoreJob
} from '@/hooks/use-jobs';
import { copyText } from '@/lib/read-file';
import { cn, formatCalendarDate } from '@/lib/utils';
import { DRAFTS, STATUSES, type DraftKind, type Job, type Status } from '@shared/jobs';

const SELECT = 'h-9 rounded-md border border-input bg-background px-2 text-sm';

/**
 * Everything about one job. `row` is what the list already has, shown
 * while the whole job (with the description) loads.
 */
export function JobDetail({ id, row, tagSuggestions, onMove, onDeleted }: {
    id: string;
    row?: Job;
    tagSuggestions: string[];
    /** A change of status: the page moves on to the next job. */
    onMove: (job: Job, status: Status) => void;
    onDeleted: () => void;
}) {
    const { data: full } = useJob(id);
    const job = full ?? row;
    if (!job) {
        return <Skeleton className="h-96" />;
    }
    // The key gives each job its own notes and draft.
    return (
        <Detail
            key={job.id}
            job={job}
            description={full?.description}
            tagSuggestions={tagSuggestions}
            onMove={onMove}
            onDeleted={onDeleted}
        />
    );
}

const ELIGIBLE_COLORS = {
    yes: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
    unclear: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
    no: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
};

/** Whether they can be hired from where they live. Nothing until scored. */
export function EligibleChip({ job }: { job: Pick<Job, 'eligible'> }) {
    const { t } = useTranslation();
    return job.eligible && (
        <span className={cn('rounded-full px-1.5 text-[11px]', ELIGIBLE_COLORS[job.eligible])}>
            {t(`eligible.${job.eligible}`)}
        </span>
    );
}

function Detail({ job, description, tagSuggestions, onMove, onDeleted }: {
    job: Job;
    /** undefined while it loads. */
    description: string | undefined;
    tagSuggestions: string[];
    onMove: (job: Job, status: Status) => void;
    onDeleted: () => void;
}) {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const save = useSaveJob();
    const remove = useDeleteJob();
    const [notes, setNotes] = useState(job.notes);

    async function handleDelete() {
        const ok = await confirm({
            title: t('jobs.deleteTitle'),
            description: t('jobs.deleteBody', { title: job.title }),
            confirmLabel: t('common.delete'),
            variant: 'destructive'
        });
        if (ok) {
            remove.mutate(job.id, {
                onSuccess: () => {
                    toast.success(t('jobs.deleted'));
                    onDeleted();
                }
            });
        }
    }

    return (
        <div className="space-y-5 rounded-lg border p-5">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold leading-tight">{job.title}</h2>
                    <p className="text-sm text-muted-foreground">
                        {[job.company, job.location, job.salary].filter(Boolean).join(' · ')}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                        {job.source}
                        {job.posted_on && ` · ${formatCalendarDate(job.posted_on)}`}
                    </p>
                </div>
                <Button
                    variant="ghost"
                    size="icon"
                    title={t('jobs.favorite')}
                    aria-pressed={job.favorite}
                    onClick={() => save.mutate({ id: job.id, favorite: !job.favorite })}
                >
                    <Star className={cn(job.favorite && 'fill-amber-400 text-amber-400')} />
                </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                {job.url && (
                    <Button asChild size="sm">
                        <a href={job.url} target="_blank" rel="noreferrer">
                            <ExternalLink />
                            {t('jobs.open')}
                        </a>
                    </Button>
                )}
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
                {job.status === 'new' && (
                    <>
                        <Button size="sm" variant="outline" onClick={() => onMove(job, 'saved')}>
                            {t('jobs.save')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => onMove(job, 'archived')}>
                            {t('jobs.dismiss')}
                        </Button>
                    </>
                )}
                <Button
                    variant="ghost"
                    size="icon"
                    className="ml-auto text-destructive"
                    title={t('common.delete')}
                    onClick={handleDelete}
                >
                    <Trash2 />
                </Button>
            </div>

            {(job.applied_on || job.status === 'applied') && (
                <div className="flex flex-wrap gap-4">
                    {(['applied_on', 'follow_up_on'] as const).map(field => (
                        <label key={field} className="space-y-1 text-xs text-muted-foreground">
                            {t(`jobs.${field}`)}
                            <Input
                                type="date"
                                value={job[field]?.slice(0, 10) ?? ''}
                                onChange={e => save.mutate({
                                    id: job.id, [field]: e.target.value || null
                                })}
                                className="h-9 w-40 text-foreground"
                            />
                        </label>
                    ))}
                </div>
            )}

            {job.eligible && (
                <div
                    className={cn(
                        'space-y-1 rounded-md border p-3 text-sm',
                        job.eligible === 'no' && 'border-red-500/50 bg-red-500/10',
                        job.eligible === 'unclear' && 'border-amber-500/50 bg-amber-500/10'
                    )}
                >
                    <p className="flex items-center gap-2 font-medium">
                        <EligibleChip job={job} />
                        {t(`eligibleHints.${job.eligible}`)}
                    </p>
                    {job.blockers.map(blocker => (
                        <p key={blocker} className="text-xs">{`"${blocker}"`}</p>
                    ))}
                    {job.remote && job.remote !== 'unclear' && (
                        <p className="text-xs text-muted-foreground">{t(`remote.${job.remote}`)}</p>
                    )}
                </div>
            )}

            <AiBlock job={job} />

            <Block title={t('jobs.tags')}>
                <ChipInput
                    value={job.tags}
                    onChange={tags => save.mutate({ id: job.id, tags })}
                    placeholder={t('jobs.addTag')}
                    suggestions={tagSuggestions}
                />
            </Block>

            <Block title={t('jobs.notes')}>
                <Textarea
                    rows={3}
                    value={notes}
                    placeholder={t('jobs.notesHint')}
                    aria-label={t('jobs.notes')}
                    onChange={e => setNotes(e.target.value)}
                    onBlur={() => {
                        if (notes !== job.notes) {
                            save.mutate({ id: job.id, notes });
                        }
                    }}
                />
            </Block>

            <WriteBlock jobId={job.id} />

            <Block title={t('jobs.description')}>
                {description === undefined
                    ? <Skeleton className="h-40" />
                    : (
                        <p className="whitespace-pre-wrap break-words text-sm">
                            {description || t('jobs.noDescription')}
                        </p>
                    )}
            </Block>
        </div>
    );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {title}
            </h3>
            {children}
        </section>
    );
}

function AiBlock({ job }: { job: Job }) {
    const { t } = useTranslation();
    const score = useScoreJob();
    const scored = job.score !== null;

    return (
        <Block title={t('jobs.ai')}>
            <div className="space-y-3 rounded-md bg-muted/40 p-3">
                <div className="flex items-center gap-3">
                    <ScoreBadge job={job} />
                    <p className="flex-1 text-sm font-medium">
                        {job.verdict ? t(`verdict.${job.verdict}`) : t('jobs.notScored')}
                    </p>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={score.isPending}
                        onClick={() => score.mutate(job.id)}
                    >
                        <Sparkles />
                        {score.isPending
                            ? t('jobs.scoring')
                            : t(scored ? 'jobs.scoreAgain' : 'jobs.score')}
                    </Button>
                </div>
                {job.summary && <p className="text-sm">{job.summary}</p>}
                {(job.pros.length > 0 || job.cons.length > 0) && (
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Points title={t('jobs.pros')} points={job.pros} mark="+" />
                        <Points title={t('jobs.cons')} points={job.cons} mark="−" />
                    </div>
                )}
            </div>
        </Block>
    );
}

function Points({ title, points, mark }: {
    title: string;
    points: string[];
    mark: string;
}) {
    return (
        <div>
            <p className="text-xs font-medium text-muted-foreground">{title}</p>
            <ul className="mt-1 space-y-1 text-sm">
                {points.map(point => (
                    <li key={point} className="flex gap-2">
                        <span className="text-muted-foreground">{mark}</span>
                        {point}
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** The AI writes a cover letter, an answer or a message for this job. */
function WriteBlock({ jobId }: { jobId: string }) {
    const { t } = useTranslation();
    const draft = useDraft();
    const [kind, setKind] = useState<DraftKind>('cover');
    const [question, setQuestion] = useState('');
    const [text, setText] = useState('');
    const [missing, setMissing] = useState<string[]>([]);

    function handleGenerate() {
        draft.mutate({ id: jobId, kind, question }, {
            onSuccess: data => {
                setText(data.text);
                setMissing(data.missing);
            }
        });
    }

    async function handleCopy() {
        if (await copyText(text)) {
            toast.success(t('jobs.copied'));
        } else {
            toast.error(t('jobs.copyFailed'));
        }
    }

    return (
        <Block title={t('jobs.write')}>
            <div className="flex flex-wrap gap-2">
                {DRAFTS.map(option => (
                    <Button
                        key={option}
                        size="sm"
                        variant={option === kind ? 'default' : 'outline'}
                        aria-pressed={option === kind}
                        onClick={() => setKind(option)}
                    >
                        {t(`drafts.${option}`)}
                    </Button>
                ))}
            </div>
            {(kind === 'answer' || kind === 'message') && (
                <Field
                    label={t(kind === 'answer' ? 'jobs.question' : 'jobs.messageAbout')}
                    value={question}
                    onChange={e => setQuestion(e.target.value)}
                />
            )}
            <div className="flex gap-2">
                <Button
                    size="sm"
                    disabled={draft.isPending || (kind === 'answer' && !question.trim())}
                    onClick={handleGenerate}
                >
                    <Sparkles />
                    {t(draft.isPending ? 'jobs.generating' : 'jobs.generate')}
                </Button>
                {text && (
                    <Button size="sm" variant="outline" onClick={handleCopy}>
                        <Copy />
                        {t('jobs.copy')}
                    </Button>
                )}
            </div>
            {text && (
                <>
                    <Textarea
                        rows={10}
                        value={text}
                        aria-label={t('jobs.draft')}
                        onChange={e => setText(e.target.value)}
                    />
                    <TellSummary text={text} />
                    {missing.length > 0 && (
                        <div className="rounded-md bg-muted/40 p-3 text-xs">
                            <p className="font-medium">{t('jobs.missing')}</p>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4">
                                {missing.map(fact => <li key={fact}>{fact}</li>)}
                            </ul>
                        </div>
                    )}
                </>
            )}
        </Block>
    );
}
