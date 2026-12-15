import { useEffect, useState, type ReactNode } from 'react';
import {
    ArrowLeft, Check, CircleDashed, Copy, ExternalLink, Minus, Sparkles, Star, Trash2
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChipInput } from '@/components/chips';
import { Field } from '@/components/field';
import { ago, payOf, sortSkills } from '@/components/job-facts';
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
    useSaveJob,
    useScoreJob
} from '@/hooks/use-jobs';
import { useProfile } from '@/hooks/use-profile';
import { cn, formatCalendarDate } from '@/lib/utils';
import { linkTo } from '@shared/facts';
import {
    KIT_TEXTS,
    STATUSES,
    type Applied,
    type Job,
    type KitText,
    type Status
} from '@shared/jobs';

const SELECT = 'h-9 rounded-md border border-input bg-transparent px-2 text-sm';

export const TABS = ['read', 'apply', 'notes'] as const;

/** read: should I, and what it says. apply: what to paste. */
export type Tab = typeof TABS[number];

const VERDICT_COLORS = { go: 'text-go', maybe: 'text-maybe', no: 'text-no' };

interface Shared {
    /** The same opening, posted for other places. */
    versions: Job[];
    onVersion: (id: string) => void;
    onDropVersions: (versions: Job[]) => Promise<void>;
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
            {...rest}
        />
    );
}

function Detail({
    job, description, applied, versions, onVersion, onDropVersions, mine, tab, onTab,
    tagSuggestions, onMove, onClose
}: {
    job: Job;
    /** undefined while it loads. */
    description: string | undefined;
    /** Where they applied in the same company. */
    applied: Applied[];
} & Shared) {
    const { t } = useTranslation();
    const save = useSaveJob();
    const { setOpen, leaveOut } = useAssistant();
    const link = linkTo(job.url);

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
                        <p>
                            {job.company}
                            {job.hirer === 'agency' && (
                                <span className="text-muted-foreground" title={t('jobs.linkAgency')}>
                                    {` (${t('hirers.agency').toLowerCase()})`}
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
                {tab === 'read' && (
                    <ReadTab
                        job={job}
                        description={description}
                        mine={mine}
                        versions={versions}
                        onVersion={onVersion}
                        onDropVersions={onDropVersions}
                    />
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

/**
 * One page, in the order people decide: the terms, the verdict, what
 * to check, what is missing, and then the posting itself.
 */
function ReadTab({
    job, description, mine, versions, onVersion, onDropVersions
}: {
    job: Job;
    description: string | undefined;
} & Pick<Shared, 'mine' | 'versions' | 'onVersion' | 'onDropVersions'>) {
    const { t } = useTranslation();
    const scored = job.score !== null;
    return (
        <div className="max-w-[72ch] space-y-7">
            <Terms job={job} />

            {versions.length > 0 && (
                <Versions
                    versions={versions}
                    onVersion={onVersion}
                    onDropVersions={onDropVersions}
                />
            )}

            {job.summary && <p className="text-lg leading-relaxed">{job.summary}</p>}
            {!scored && (
                <div className="space-y-2">
                    <ScoreButton job={job} />
                    <p className="text-sm text-muted-foreground">{t('jobs.notScoredHint')}</p>
                </div>
            )}

            <HowToApply job={job} />

            {job.blockers.length > 0 && (
                <div className="border-l-2 border-blocker pl-3">
                    <p className="font-semibold">{t('eligibleHints.no')}</p>
                    {job.blockers.map(blocker => (
                        <p key={blocker} className="text-muted-foreground">{`"${blocker}"`}</p>
                    ))}
                </div>
            )}

            {(job.pros.length > 0 || job.cons.length > 0) && (
                <div className="grid gap-6 sm:grid-cols-2">
                    <Points title={t('jobs.cons')} points={job.cons} mark="−" color="text-maybe" />
                    <Points title={t('jobs.pros')} points={job.pros} mark="+" color="text-go" />
                </div>
            )}

            <Requirements job={job} />
            <More job={job} mine={mine} />

            <section className="border-t pt-6">
                <h3 className="pb-4 text-xl font-semibold">{t('read.posting')}</h3>
                {description === undefined
                    ? (
                        <div className="space-y-3">
                            {[1, 2, 3, 4, 5, 6].map(n => <Skeleton key={n} className="h-5" />)}
                        </div>
                    )
                    : description
                        ? <Posting text={description} />
                        : <p className="text-muted-foreground">{t('jobs.noDescription')}</p>}
            </section>
        </div>
    );
}

const ELIGIBLE_COLORS = { yes: 'text-go', unclear: 'text-maybe', no: 'text-blocker' };

/** The four facts that settle most jobs before reading anything. */
function Terms({ job }: { job: Job }) {
    const { t } = useTranslation();
    const place = job.regions.map(region => t(`regions.${region}`)).join(', ')
        || job.location;
    const terms: { name: string; value: string; note?: string; color?: string }[] = [
        { name: t('facts.pay'), value: payOf(job) },
        { name: t('facts.contract'), value: job.contract && t(`contracts.${job.contract}`) },
        {
            name: t('facts.where'),
            value: [
                place,
                (job.remote === 'hybrid' || job.remote === 'onsite') && t(`remote.${job.remote}`)
            ].filter(Boolean).join(', '),
            note: job.eligible ? t(`eligible.${job.eligible}`) : undefined,
            color: job.eligible ? ELIGIBLE_COLORS[job.eligible] : undefined
        },
        {
            name: t('facts.posted'),
            value: job.posted_on
                ? `${formatCalendarDate(job.posted_on)} (${ago(job.posted_on)})`
                : '',
            note: job.utc_closed_on
                ? t('fit.closed')
                : job.heat && job.heat !== 'warm' ? t(`fit.heat.${job.heat}`) : undefined,
            color: job.utc_closed_on ? 'text-blocker' : job.heat ? HEAT_COLORS[job.heat] : undefined
        }
    ];
    return (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-b pb-5 xl:grid-cols-4">
            {terms.map(({ name, value, note, color }) => (
                <div key={name} className="min-w-0">
                    <dt className="text-sm text-muted-foreground">{name}</dt>
                    <dd>
                        <span
                            title={value || undefined}
                            className={cn(
                                'line-clamp-2 break-words',
                                value ? 'font-semibold' : 'text-muted-foreground'
                            )}
                        >
                            {value || t('facts.unknown')}
                        </span>
                        {note && <span className={cn('block text-sm', color)}>{note}</span>}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** "Bogota, Remote, FullTime" is "Bogota": the rest is said already. */
const placeOf = (location: string) => location.split(',')
    .map(part => part.trim())
    .filter(part => part && !/^(remote|full[-_ ]?time|contract)$/i.test(part))
    .join(', ');

/** The same opening for other places: pick the right one, drop the rest. */
function Versions({ versions, onVersion, onDropVersions }:
    Pick<Shared, 'versions' | 'onVersion' | 'onDropVersions'>) {
    const { t } = useTranslation();
    const [dropping, setDropping] = useState(false);
    return (
        <div className="space-y-1 text-sm">
            <p className="text-muted-foreground">{t('read.versions')}</p>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {versions.map(({ id, title, location }) => (
                    <button
                        key={id}
                        type="button"
                        title={title}
                        className="max-w-64 truncate text-primary hover:underline"
                        onClick={() => onVersion(id)}
                    >
                        {placeOf(location) || title}
                    </button>
                ))}
                <button
                    type="button"
                    disabled={dropping}
                    className="text-muted-foreground hover:text-foreground hover:underline"
                    onClick={() => {
                        setDropping(true);
                        void onDropVersions(versions).finally(() => setDropping(false));
                    }}
                >
                    {t('read.dropVersions')}
                </button>
            </p>
        </div>
    );
}

/** Only what is missing; what they have is a count until asked for. */
function Requirements({ job }: { job: Job }) {
    const { t } = useTranslation();
    const [all, setAll] = useState(false);
    const { requirements } = job;
    if (!requirements.length) {
        return null;
    }
    const gaps = requirements.filter(({ has }) => has !== 'yes');
    const met = requirements.length - gaps.length;
    const shown = all ? requirements : gaps;
    return (
        <section>
            <div className="flex flex-wrap items-baseline gap-x-3 pb-2">
                <h3 className="font-semibold">
                    {t('read.meets', { met, total: requirements.length })}
                </h3>
                {met > 0 && (
                    <button
                        type="button"
                        aria-expanded={all}
                        className="text-sm text-primary hover:underline"
                        onClick={() => setAll(!all)}
                    >
                        {t(all ? 'read.onlyGaps' : 'read.allRequirements')}
                    </button>
                )}
            </div>
            <ul className="space-y-1.5">
                {shown.map(({ text, has }) => (
                    <li key={text} className="flex items-start gap-2">
                        <Has has={has} />
                        <span>
                            {text}
                            {has !== 'yes' && (
                                <span
                                    className={cn(
                                        'ml-2 text-sm',
                                        has === 'partly' ? 'text-maybe' : 'text-muted-foreground'
                                    )}
                                >
                                    {t(`fit.has.${has}`)}
                                </span>
                            )}
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
}

function ScoreButton({ job }: { job: Job }) {
    const { t } = useTranslation();
    const score = useScoreJob();
    return (
        <Button
            size="sm"
            variant="outline"
            disabled={score.isPending}
            onClick={() => score.mutate(job.id)}
        >
            <Sparkles />
            {score.isPending
                ? t('jobs.scoring')
                : t(job.score === null ? 'jobs.score' : 'jobs.scoreAgain')}
        </Button>
    );
}

/** True and sometimes useful, but not what decides: closed at first. */
function More({ job, mine }: { job: Job; mine: Set<string> }) {
    const { t } = useTranslation();
    const { data: profile } = useProfile();
    const myAreas = new Set(profile?.known.areas);
    const link = linkTo(job.url);
    const mark = (items: { name: string; has: boolean }[]) => items.length > 0 && (
        <span className="flex flex-wrap gap-x-4">
            {items.map(({ name, has }) => (
                <span
                    key={name}
                    className={cn(
                        'inline-flex items-center gap-1',
                        !has && 'text-muted-foreground'
                    )}
                >
                    {has && <Check className="h-3 w-3 text-go" />}
                    {name}
                </span>
            ))}
        </span>
    );
    const facts: [string, ReactNode][] = [
        [t('facts.skills'), mark(sortSkills(job.skills, mine)
            .map(({ skill, mine: has }) => ({ name: skill, has })))],
        [t('facts.about'), mark(job.areas.map(name => ({ name, has: myAreas.has(name) })))],
        [t('facts.level'), job.seniority && t(`seniorities.${job.seniority}`)],
        [t('facts.where'), job.location],
        [t('facts.hirer'), job.hirer && t(`hirers.${job.hirer}`)],
        [t('facts.timing'), job.heat_why.length > 0 && job.heat_why.join('. ')],
        [t('facts.found'), (
            <>
                {[job.source, link && link.host !== job.source && link.host]
                    .filter(Boolean).join(', ')}
                {/* Where the button really leads: often not the employer. */}
                {link?.kind === 'board' && (
                    <span className="block text-muted-foreground">{t('jobs.linkBoard')}</span>
                )}
            </>
        )]
    ];
    return (
        <details className="group">
            <summary className="w-fit cursor-pointer text-sm text-primary hover:underline">
                {t('read.more')}
            </summary>
            <dl className="grid grid-cols-[7.5rem_1fr] gap-x-4 gap-y-2 pt-3 text-sm">
                {facts.filter(([, value]) => value).map(([name, value]) => (
                    <div key={name} className="contents">
                        <dt className="text-muted-foreground">{name}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
            </dl>
            {job.score !== null && <div className="pt-4"><ScoreButton job={job} /></div>}
        </details>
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

function Points({ title, points, mark, color }: {
    title: string;
    points: string[];
    mark: string;
    color: string;
}) {
    if (!points.length) {
        return null;
    }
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
    const copy = useCopy();
    const { data: answers } = useAnswers();

    return (
        <div className="max-w-3xl space-y-8">
            <HowToApply job={job} />
            <section>
                <p className="max-w-[68ch] text-muted-foreground">{t('kit.hint')}</p>
                <div className="mt-3 divide-y border-y">
                    {KIT_TEXTS.map(kind => <TextBlock key={kind} job={job} kind={kind} />)}
                </div>
            </section>

            <section>
                <Heading>{t('kit.question')}</Heading>
                <QuestionBlock jobId={job.id} />
            </section>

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
        </div>
    );
}

const ROWS: Partial<Record<KitText, number>> = { cover: 12, pitch: 2, resume: 18 };

/** One text of the application: written when asked, kept with the job. */
function TextBlock({ job, kind }: { job: Job; kind: KitText }) {
    const { t } = useTranslation();
    const draft = useDraft();
    const save = useSaveJob();
    const copy = useCopy();
    const saved = job.kit?.[kind] ?? '';
    const [text, setText] = useState(saved);

    // What the AI wrote arrives with the job.
    useEffect(() => {
        setText(saved);
    }, [saved]);

    return (
        <section className="space-y-2 py-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-48 flex-1">
                    <h3 className="font-semibold">{t(`kit.texts.${kind}`)}</h3>
                    <p className="text-sm text-muted-foreground">{t(`kit.hints.${kind}`)}</p>
                </div>
                {text && (
                    <>
                        <span className="text-xs tabular-nums text-muted-foreground">
                            {t('kit.words', { count: words(text) })}
                        </span>
                        <Button size="sm" variant="outline" onClick={() => void copy(text)}>
                            <Copy />
                            {t('jobs.copy')}
                        </Button>
                    </>
                )}
                <WriteButton
                    label={t(text ? 'kit.again' : 'kit.write')}
                    about={t(`kit.texts.${kind}`)}
                    // The one most forms ask for.
                    main={kind === 'cover' && !text}
                    writing={draft.isPending}
                    onClick={() => draft.mutate({ id: job.id, kind, question: '' })}
                />
            </div>
            {text && (
                <Textarea
                    rows={ROWS[kind] ?? 6}
                    value={text}
                    aria-label={t(`kit.texts.${kind}`)}
                    className="text-base leading-relaxed"
                    onChange={e => setText(e.target.value)}
                    onBlur={() => {
                        if (text !== saved) {
                            save.mutate({ id: job.id, kit: { [kind]: text } });
                        }
                    }}
                />
            )}
            {text && <TellSummary text={text} />}
            <MissingFacts facts={draft.data?.missing} />
        </section>
    );
}

/** The answer to a question only this form asks. */
function QuestionBlock({ jobId }: { jobId: string }) {
    const { t } = useTranslation();
    const draft = useDraft();
    const copy = useCopy();
    const [question, setQuestion] = useState('');
    const [text, setText] = useState('');

    return (
        <div className="space-y-3">
            <Field
                label={t('jobs.question')}
                value={question}
                onChange={e => setQuestion(e.target.value)}
            />
            <div className="flex gap-2">
                <WriteButton
                    label={t(text ? 'kit.again' : 'kit.write')}
                    about={t('kit.question')}
                    writing={draft.isPending}
                    disabled={!question.trim()}
                    onClick={() => draft.mutate({ id: jobId, kind: 'answer', question }, {
                        onSuccess: data => setText(data.text)
                    })}
                />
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
                        rows={8}
                        value={text}
                        aria-label={t('jobs.draft')}
                        className="text-base leading-relaxed"
                        onChange={e => setText(e.target.value)}
                    />
                    <TellSummary text={text} />
                </>
            )}
            <MissingFacts facts={draft.data?.missing} />
        </div>
    );
}

/** Says for how long the AI has been writing. */
function WriteButton({ label, about, main = false, writing, disabled = false, onClick }: {
    label: string;
    /** The text it writes, for who does not see where the button is. */
    about: string;
    main?: boolean;
    writing: boolean;
    disabled?: boolean;
    onClick: () => void;
}) {
    const { t } = useTranslation();
    const [seconds, setSeconds] = useState(0);

    useEffect(() => {
        if (!writing) {
            return;
        }
        setSeconds(0);
        const timer = setInterval(() => setSeconds(n => n + 1), 1000);
        return () => clearInterval(timer);
    }, [writing]);

    return (
        <Button
            size="sm"
            variant={main ? 'default' : 'outline'}
            className="tabular-nums"
            aria-label={`${label}: ${about}`}
            disabled={writing || disabled}
            onClick={onClick}
        >
            <Sparkles />
            {writing ? t('kit.writing', { seconds }) : label}
        </Button>
    );
}

function MissingFacts({ facts = [] }: { facts?: string[] }) {
    const { t } = useTranslation();
    return facts.length > 0 && (
        <div className="border-l-2 border-maybe pl-3 text-sm">
            <p className="font-semibold">{t('kit.missing')}</p>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">
                {facts.map(fact => <li key={fact}>{fact}</li>)}
            </ul>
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
