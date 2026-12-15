import { useEffect, useState, type ReactNode } from 'react';
import {
    ArrowLeft, Check, CircleDashed, Copy, ExternalLink, Minus, Sparkles, Star, Trash2
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChipInput } from '@/components/chips';
import { Field } from '@/components/field';
import { ago, sortSkills, useFactsLine } from '@/components/job-facts';
import { Posting } from '@/components/posting';
import { TellSummary } from '@/components/tells';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAnswers } from '@/hooks/use-answers';
import { useAssistant } from '@/hooks/use-assistant';
import { useConfirm } from '@/hooks/use-confirm';
import { useCopy } from '@/hooks/use-copy';
import {
    useDeleteJob,
    useDraft,
    useJob,
    useKit,
    useSaveJob,
    useScoreJob
} from '@/hooks/use-jobs';
import { useProfile } from '@/hooks/use-profile';
import { cn, formatCalendarDate } from '@/lib/utils';
import { linkTo } from '@shared/facts';
import {
    DRAFTS,
    KIT_FIELDS,
    STATUSES,
    type DraftKind,
    type Job,
    type Kit,
    type Status
} from '@shared/jobs';

const SELECT = 'h-9 rounded-md border border-input bg-transparent px-2 text-sm';

export const TABS = ['fit', 'posting', 'apply', 'notes'] as const;

/** fit: should I? posting: what it says. apply: what to paste. */
export type Tab = typeof TABS[number];

const VERDICT_COLORS = { go: 'text-go', maybe: 'text-maybe', no: 'text-no' };

/**
 * Everything about one job. `row` is what the list already has, shown
 * while the whole job (with the description) loads.
 */
export function JobDetail({ id, row, mine, tab, onTab, tagSuggestions, onMove, onClose }: {
    id: string;
    row?: Job;
    /** The person's skills, to mark the ones a posting asks for. */
    mine: Set<string>;
    tab: Tab;
    onTab: (tab: Tab) => void;
    tagSuggestions: string[];
    /** A change of status: the page moves on to the next job. */
    onMove: (job: Job, status: Status) => void;
    onClose: () => void;
}) {
    const { data: full } = useJob(id);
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
            mine={mine}
            tab={tab}
            onTab={onTab}
            tagSuggestions={tagSuggestions}
            onMove={onMove}
            onClose={onClose}
        />
    );
}

function Detail({ job, description, mine, tab, onTab, tagSuggestions, onMove, onClose }: {
    job: Job;
    /** undefined while it loads. */
    description: string | undefined;
    mine: Set<string>;
    tab: Tab;
    onTab: (tab: Tab) => void;
    tagSuggestions: string[];
    onMove: (job: Job, status: Status) => void;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const save = useSaveJob();
    const { setOpen, leaveOut } = useAssistant();
    const factsLine = useFactsLine();
    const link = linkTo(job.url);
    const facts = factsLine(job);

    return (
        <article className="flex h-full flex-col">
            <header className="border-b px-5 pt-5 md:px-8">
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
                        <h2 className="text-xl font-semibold leading-snug">{job.title}</h2>
                        <p className="text-muted-foreground">
                            <span className="text-foreground">{job.company}</span>
                            {facts && `, ${facts}`}
                        </p>
                    </div>
                    <p className={cn('shrink-0 text-right leading-tight', VERDICT_COLORS[job.verdict ?? 'no'])}>
                        <span className="block text-2xl font-semibold tabular-nums">
                            {job.score ?? '–'}
                        </span>
                        <span className="text-sm">
                            {job.verdict ? t(`verdict.${job.verdict}`) : t('jobs.notScored')}
                        </span>
                    </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                    {link && (
                        <Button asChild size="sm">
                            <a href={job.url} target="_blank" rel="noreferrer">
                                <ExternalLink />
                                {t('jobs.openOn', { host: link.host })}
                            </a>
                        </Button>
                    )}
                    {job.status === 'new' ? (
                        <>
                            {(['saved', 'archived'] as const).map(to => (
                                <Button
                                    key={to}
                                    size="sm"
                                    variant="outline"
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
                        <Button size="sm" variant="outline" onClick={() => onMove(job, 'applied')}>
                            <Check />
                            {t('jobs.markApplied')}
                        </Button>
                    )}
                    <Button
                        variant="ghost"
                        size="sm"
                        className="ml-auto text-muted-foreground"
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
                        className="h-9 w-9"
                        title={t('jobs.favorite')}
                        aria-pressed={job.favorite}
                        onClick={() => save.mutate({ id: job.id, favorite: !job.favorite })}
                    >
                        <Star className={cn(job.favorite && 'fill-maybe text-maybe')} />
                    </Button>
                </div>

                {/* Where the button really leads: often not the employer. */}
                {(link?.kind === 'board' || job.hirer === 'agency') && (
                    <div className="mt-3 space-y-1 text-sm text-maybe">
                        {link?.kind === 'board' && <p>{t('jobs.linkBoard')}</p>}
                        {job.hirer === 'agency' && <p>{t('jobs.linkAgency')}</p>}
                    </div>
                )}

                <div role="tablist" className="-mb-px mt-4 flex gap-5">
                    {TABS.map(option => (
                        <button
                            key={option}
                            type="button"
                            role="tab"
                            aria-selected={option === tab}
                            onClick={() => onTab(option)}
                            className={cn(
                                'border-b-2 border-transparent pb-2.5 text-muted-foreground hover:text-foreground',
                                option === tab && 'border-primary font-semibold text-foreground'
                            )}
                        >
                            {t(`tabs.${option}`)}
                        </button>
                    ))}
                </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 md:px-8">
                {tab === 'fit' && <FitTab job={job} mine={mine} />}
                {tab === 'posting' && (
                    description === undefined
                        ? (
                            <div className="max-w-[68ch] space-y-3">
                                {[1, 2, 3, 4, 5, 6].map(n => <Skeleton key={n} className="h-5" />)}
                            </div>
                        )
                        : description
                            ? <Posting text={description} />
                            : <p className="text-muted-foreground">{t('jobs.noDescription')}</p>
                )}
                {tab === 'apply' && <ApplyTab job={job} />}
                {tab === 'notes' && (
                    <NotesTab job={job} tagSuggestions={tagSuggestions} onClose={onClose} />
                )}
            </div>
        </article>
    );
}

function Heading({ children }: { children: ReactNode }) {
    return <h3 className="pb-2 font-semibold">{children}</h3>;
}

/** Should I apply: the facts, what stops me, and why or why not. */
function FitTab({ job, mine }: { job: Job; mine: Set<string> }) {
    const { t } = useTranslation();
    const score = useScoreJob();
    const { data: profile } = useProfile();
    const myAreas = new Set(profile?.known.areas);
    const scored = job.score !== null;
    const link = linkTo(job.url);
    const skills = sortSkills(job.skills, mine);
    const have = skills.filter(skill => skill.mine).length;
    const facts: [string, ReactNode][] = [
        [t('facts.where'), job.location
            || job.regions.map(region => t(`regions.${region}`)).join(', ')],
        [t('facts.mode'), job.remote && t(`remote.${job.remote}`)],
        [t('facts.contract'), job.contract && t(`contracts.${job.contract}`)],
        [t('facts.level'), job.seniority && t(`seniorities.${job.seniority}`)],
        [t('facts.pay'), job.salary],
        [t('facts.about'), job.areas.length > 0 && (
            <span className="flex flex-wrap gap-x-3">
                {job.areas.map(area => (
                    <span
                        key={area}
                        title={myAreas.has(area) ? t('facts.aboutMine') : undefined}
                        className={cn(
                            'inline-flex items-center gap-1',
                            !myAreas.has(area) && 'text-muted-foreground'
                        )}
                    >
                        {myAreas.has(area) && <Check className="h-3 w-3 text-go" />}
                        {area}
                    </span>
                ))}
            </span>
        )],
        [t('facts.hirer'), job.hirer && t(`hirers.${job.hirer}`)],
        [t('facts.found'), [job.source, link && link.host !== job.source && link.host]
            .filter(Boolean).join(', ')],
        [t('facts.posted'), job.posted_on
            && `${formatCalendarDate(job.posted_on)} (${ago(job.posted_on)})`]
    ];

    return (
        <div className="max-w-3xl space-y-7">
            <Timing job={job} />
            <HowToApply job={job} />
            {job.eligible && (
                <div
                    className={cn(
                        'border-l-2 pl-3',
                        job.eligible === 'yes' && 'border-go',
                        job.eligible === 'unclear' && 'border-maybe',
                        job.eligible === 'no' && 'border-blocker'
                    )}
                >
                    <p className="font-semibold">{t(`eligibleHints.${job.eligible}`)}</p>
                    {job.blockers.map(blocker => (
                        <p key={blocker} className="text-sm text-muted-foreground">{`"${blocker}"`}</p>
                    ))}
                </div>
            )}

            {job.summary && <p className="max-w-[68ch] text-lg leading-relaxed">{job.summary}</p>}

            {job.requirements.length > 0 && (
                <section>
                    <Heading>{t('fit.requires')}</Heading>
                    <ul className="space-y-1.5">
                        {job.requirements.map(({ text, has }) => (
                            <li key={text} className="flex items-start gap-2">
                                <Has has={has} />
                                <span className={cn(has === 'no' && 'text-muted-foreground')}>
                                    {text}
                                    {has === 'partly' && (
                                        <span className="ml-2 text-sm text-maybe">
                                            {t('fit.close')}
                                        </span>
                                    )}
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {(job.pros.length > 0 || job.cons.length > 0) && (
                <div className="grid gap-6 sm:grid-cols-2">
                    <Points title={t('jobs.pros')} points={job.pros} mark="+" color="text-go" />
                    <Points title={t('jobs.cons')} points={job.cons} mark="−" color="text-maybe" />
                </div>
            )}

            <section>
                <Heading>{t('facts.title')}</Heading>
                <dl className="grid grid-cols-[7.5rem_1fr] gap-x-4 gap-y-1.5">
                    {facts.map(([name, value]) => (
                        <div key={name} className="contents">
                            <dt className="text-muted-foreground">{name}</dt>
                            <dd className={cn(!value && 'text-muted-foreground')}>
                                {value || t('facts.unknown')}
                            </dd>
                        </div>
                    ))}
                </dl>
            </section>

            {job.skills.length > 0 && (
                <section>
                    <Heading>{t('facts.skills')}</Heading>
                    <p className="flex flex-wrap gap-1.5">
                        {skills.map(({ skill, mine: has }) => (
                            <span
                                key={skill}
                                className={cn(
                                    'inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-sm',
                                    has ? 'border-go/50 text-foreground' : 'text-muted-foreground'
                                )}
                            >
                                {has && <Check className="h-3 w-3 text-go" />}
                                {skill}
                            </span>
                        ))}
                    </p>
                    <p className="pt-2 text-sm text-muted-foreground">
                        {t('fit.haveSkills', { have, total: skills.length })}
                    </p>
                </section>
            )}

            <div className="flex items-center gap-3">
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
                {!scored && (
                    <p className="text-sm text-muted-foreground">{t('jobs.notScoredHint')}</p>
                )}
            </div>
        </div>
    );
}

const HAS_ICONS = {
    yes: <Check className="mt-1 h-4 w-4 shrink-0 text-go" />,
    partly: <CircleDashed className="mt-1 h-4 w-4 shrink-0 text-maybe" />,
    no: <Minus className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
};

function Has({ has }: { has: keyof typeof HAS_ICONS }) {
    const { t } = useTranslation();
    return <span title={t(`fit.has.${has}`)}>{HAS_ICONS[has]}</span>;
}

/** What the posting asks of whoever applies: it says where this goes. */
function HowToApply({ job }: { job: Job }) {
    const { t } = useTranslation();
    if (!job.how_to_apply) {
        return null;
    }
    return (
        <div className="max-w-[68ch] border-l-2 border-primary bg-primary/10 py-2 pl-3 pr-3">
            <p className="text-sm font-semibold">{t('fit.howToApply')}</p>
            <p>{job.how_to_apply}</p>
        </div>
    );
}

const HEAT_COLORS = {
    hot: 'text-go',
    warm: 'text-foreground',
    cold: 'text-muted-foreground',
    ghost: 'text-blocker'
};

/** Whether it is worth the time today, and why. */
function Timing({ job }: { job: Job }) {
    const { t } = useTranslation();
    if (job.utc_closed_on) {
        return <p className="font-semibold text-blocker">{t('fit.closed')}</p>;
    }
    if (!job.heat) {
        return null;
    }
    return (
        <div>
            <p className={cn('font-semibold', HEAT_COLORS[job.heat])}>
                {t(`fit.heat.${job.heat}`)}
            </p>
            {job.heat_why.length > 0 && (
                <ul className="list-disc pl-5 text-sm text-muted-foreground">
                    {job.heat_why.map(why => <li key={why}>{why}</li>)}
                </ul>
            )}
        </div>
    );
}

function Points({ title, points, mark, color }: {
    title: string;
    points: string[];
    mark: string;
    color: string;
}) {
    return (
        <section>
            <Heading>{title}</Heading>
            <ul className="space-y-1.5">
                {points.map(point => (
                    <li key={point} className="flex gap-2">
                        <span className={cn('font-semibold', color)}>{mark}</span>
                        {point}
                    </li>
                ))}
            </ul>
        </section>
    );
}

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * What the application form will ask, written once for this job and
 * kept: open the form in the other tab and copy field by field.
 */
function ApplyTab({ job }: { job: Job }) {
    const { t } = useTranslation();
    const kit = useKit();
    const save = useSaveJob();
    const copy = useCopy();
    const { data: answers } = useAnswers();
    const [texts, setTexts] = useState<Kit | null>(job.kit);
    const [seconds, setSeconds] = useState(0);

    // What the AI wrote arrives with the job.
    useEffect(() => {
        setTexts(job.kit);
    }, [job.kit]);

    useEffect(() => {
        if (!kit.isPending) {
            return;
        }
        setSeconds(0);
        const timer = setInterval(() => setSeconds(n => n + 1), 1000);
        return () => clearInterval(timer);
    }, [kit.isPending]);

    return (
        <div className="max-w-3xl space-y-8">
            <HowToApply job={job} />
            <section className="space-y-3">
                <p className="max-w-[68ch] text-muted-foreground">{t('kit.hint')}</p>
                <div className="flex items-center gap-3">
                    <Button
                        variant={texts ? 'outline' : 'default'}
                        size="sm"
                        disabled={kit.isPending}
                        onClick={() => kit.mutate(job.id)}
                    >
                        <Sparkles />
                        {t(kit.isPending ? 'kit.writing' : texts ? 'kit.again' : 'kit.write')}
                    </Button>
                    {kit.isPending && (
                        <p className="text-sm tabular-nums text-muted-foreground" role="status">
                            {t('kit.progress', { seconds })}
                        </p>
                    )}
                </div>
                {kit.isPending && (
                    <div className="h-1 overflow-hidden rounded-sm bg-accent">
                        <div
                            className="h-full bg-primary transition-[width] duration-1000 ease-linear"
                            // Most runs take about a minute; it never claims to be done.
                            style={{ width: `${Math.min(95, seconds * 1.5)}%` }}
                        />
                    </div>
                )}
            </section>

            {texts && KIT_FIELDS.map(field => (
                <section key={field} className="space-y-1.5">
                    <div className="flex items-end gap-3">
                        <div className="flex-1">
                            <h3 className="font-semibold">{t(`kit.fields.${field}`)}</h3>
                            <p className="text-sm text-muted-foreground">{t(`kit.hints.${field}`)}</p>
                        </div>
                        <span className="text-xs tabular-nums text-muted-foreground">
                            {t('kit.words', { count: words(texts[field]) })}
                        </span>
                        <Button size="sm" variant="outline" onClick={() => void copy(texts[field])}>
                            <Copy />
                            {t('jobs.copy')}
                        </Button>
                    </div>
                    <Textarea
                        rows={field === 'pitch' ? 2 : field === 'note' ? 9 : 6}
                        value={texts[field]}
                        aria-label={t(`kit.fields.${field}`)}
                        className="text-base leading-relaxed"
                        onChange={e => setTexts({ ...texts, [field]: e.target.value })}
                        onBlur={() => {
                            if (texts[field] !== job.kit?.[field]) {
                                save.mutate({ id: job.id, kit: texts });
                            }
                        }}
                    />
                </section>
            ))}

            {texts && texts.missing.length > 0 && (
                <section className="border-l-2 border-maybe pl-3">
                    <p className="font-semibold">{t('kit.missing')}</p>
                    <ul className="mt-1 space-y-0.5 text-muted-foreground">
                        {texts.missing.map(fact => <li key={fact}>{fact}</li>)}
                    </ul>
                </section>
            )}

            {!!answers?.length && (
                <section className="border-t pt-5">
                    <Heading>{t('kit.answers')}</Heading>
                    <ul className="divide-y">
                        {answers.map(answer => (
                            <li key={answer.id} className="flex items-start gap-3 py-2.5">
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm text-muted-foreground">{answer.question}</p>
                                    <p className="whitespace-pre-wrap">{answer.answer}</p>
                                </div>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    aria-label={t('jobs.copy')}
                                    onClick={() => void copy(answer.answer)}
                                >
                                    <Copy />
                                </Button>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <section className="border-t pt-5">
                <Heading>{t('kit.more')}</Heading>
                <WriteBlock jobId={job.id} />
            </section>
        </div>
    );
}

// The cover letter is the note of the kit; these are the one-offs.
const ONE_OFFS = DRAFTS.filter(kind => kind !== 'cover');

/** One more text for this job: a form answer, a message, the resume. */
function WriteBlock({ jobId }: { jobId: string }) {
    const { t } = useTranslation();
    const draft = useDraft();
    const copy = useCopy();
    const [kind, setKind] = useState<DraftKind>('answer');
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

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
                {ONE_OFFS.map(option => (
                    <Button
                        key={option}
                        size="sm"
                        variant={option === kind ? 'secondary' : 'ghost'}
                        aria-pressed={option === kind}
                        className={cn(option === kind && 'border border-primary')}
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
                    variant="outline"
                    disabled={draft.isPending || (kind === 'answer' && !question.trim())}
                    onClick={handleGenerate}
                >
                    <Sparkles />
                    {t(draft.isPending ? 'jobs.generating' : 'jobs.generate')}
                </Button>
                {text && (
                    <Button size="sm" variant="outline" onClick={() => void copy(text)}>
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
                        className="text-base leading-relaxed"
                        onChange={e => setText(e.target.value)}
                    />
                    <TellSummary text={text} />
                    {missing.length > 0 && (
                        <div className="border-l-2 border-maybe pl-3 text-sm">
                            <p className="font-semibold">{t('jobs.missing')}</p>
                            <ul className="mt-1 space-y-0.5 text-muted-foreground">
                                {missing.map(fact => <li key={fact}>{fact}</li>)}
                            </ul>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

/** What the person keeps about this job: notes, tags, dates. */
function NotesTab({ job, tagSuggestions, onClose }: {
    job: Job;
    tagSuggestions: string[];
    onClose: () => void;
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
                    onClose();
                }
            });
        }
    }

    return (
        <div className="max-w-2xl space-y-7">
            <section>
                <Heading>{t('jobs.notes')}</Heading>
                <Textarea
                    rows={6}
                    value={notes}
                    placeholder={t('jobs.notesHint')}
                    aria-label={t('jobs.notes')}
                    className="text-base leading-relaxed"
                    onChange={e => setNotes(e.target.value)}
                    onBlur={() => {
                        if (notes !== job.notes) {
                            save.mutate({ id: job.id, notes });
                        }
                    }}
                />
            </section>

            <section>
                <Heading>{t('jobs.tags')}</Heading>
                <ChipInput
                    value={job.tags}
                    onChange={tags => save.mutate({ id: job.id, tags })}
                    placeholder={t('jobs.addTag')}
                    suggestions={tagSuggestions}
                />
            </section>

            <section>
                <Heading>{t('jobs.tracking')}</Heading>
                <div className="flex flex-wrap items-end gap-4">
                    <label className="space-y-1 text-sm text-muted-foreground">
                        {t('jobs.status')}
                        <select
                            value={job.status}
                            onChange={e => save.mutate({
                                id: job.id, status: e.target.value as Status
                            })}
                            className={cn(SELECT, 'block text-foreground')}
                        >
                            {STATUSES.map(status => (
                                <option key={status} value={status}>{t(`status.${status}`)}</option>
                            ))}
                        </select>
                    </label>
                    {(['applied_on', 'follow_up_on'] as const).map(field => (
                        <label key={field} className="space-y-1 text-sm text-muted-foreground">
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
            </section>

            <Button variant="ghost" size="sm" className="text-destructive" onClick={handleDelete}>
                <Trash2 />
                {t('jobs.deleteTitle')}
            </Button>
        </div>
    );
}
