import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
    ArrowLeft,
    Ban,
    Check,
    CircleDashed,
    Copy,
    ExternalLink,
    Minus,
    Send,
    Sparkles,
    Star,
    ThumbsUp,
    Trash2,
    TriangleAlert,
    type LucideIcon
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChipInput } from '@/components/chips';
import { Field } from '@/components/field';
import { ago, payOf, sortSkills } from '@/components/job-facts';
import { Section, Tag } from '@/components/page';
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
    useAbout,
    useDeleteJob,
    useDraft,
    useJob,
    useSaveJob,
    useScoreJob,
    useTldr
} from '@/hooks/use-jobs';
import { useProfile } from '@/hooks/use-profile';
import { useSettings } from '@/hooks/use-settings';
import { useSeconds } from '@/hooks/use-seconds';
import { areaName, heatText } from '@/lib/facts';
import { cn, formatCalendarDate, formatNumber } from '@/lib/utils';
import { ABOUT_FACTS, employerOf, type About } from '@shared/company';
import { linkTo } from '@shared/facts';
import {
    KIT_TEXTS,
    STATUSES,
    type Applied,
    type Job,
    type KitText,
    type Status
} from '@shared/jobs';
import { monthlyPay } from '@shared/pay';

const SELECT = 'h-9 rounded-md border border-input bg-transparent px-2 text-sm';

export const TABS = ['read', 'apply', 'notes'] as const;

/** read: should I, and what it says. apply: what to paste. */
export type Tab = typeof TABS[number];

const VERDICT_COLORS = {
    go: 'bg-go/10 text-go',
    maybe: 'bg-maybe/10 text-maybe',
    no: 'bg-accent text-muted-foreground'
};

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
            about={data?.about}
            {...rest}
        />
    );
}

function Detail({
    job, description, applied, about, versions, onVersion, onDropVersions, mine, tab, onTab,
    tagSuggestions, onMove, onClose
}: {
    job: Job;
    /** undefined while it loads. */
    description: string | undefined;
    /** Where they applied in the same company. */
    applied: Applied[];
    /** null when nobody looked the company up. */
    about: About | null | undefined;
} & Shared) {
    const { t } = useTranslation();
    const save = useSaveJob();
    const { setOpen, leaveOut } = useAssistant();
    const link = linkTo(job.url);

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
                                <span className="text-muted-foreground" title={t('jobs.linkAgency')}>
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

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-8">
                {tab === 'read' && (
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
                {tab === 'apply' && <ApplyTab job={job} />}
                {tab === 'notes' && (
                    <NotesTab job={job} tagSuggestions={tagSuggestions} onClose={onClose} />
                )}
            </div>
        </article>
    );
}

const PANELS = {
    go: ['bg-go/10', 'text-go'],
    maybe: ['bg-maybe/10', 'text-maybe'],
    blocker: ['bg-blocker/10', 'text-blocker'],
    action: ['bg-primary/10', 'text-primary']
};

/** What must not be missed, on a tint of what it means. */
function Panel({ tone, icon: Icon, title, children }: {
    tone: keyof typeof PANELS;
    icon: LucideIcon;
    title: string;
    children: ReactNode;
}) {
    const [tint, color] = PANELS[tone];
    return (
        <section className={cn('rounded-lg p-4', tint)}>
            <h3 className={cn('flex items-center gap-2 pb-2 font-semibold', color)}>
                <Icon className="h-4 w-4 shrink-0" />
                {title}
            </h3>
            {children}
        </section>
    );
}

/**
 * One page, in the order people decide: the terms, the verdict, why
 * and why not, what is missing, and then the posting itself.
 */
function ReadTab({
    job, description, about, mine, versions, onVersion, onDropVersions
}: {
    job: Job;
    description: string | undefined;
    about: About | null | undefined;
} & Pick<Shared, 'mine' | 'versions' | 'onVersion' | 'onDropVersions'>) {
    const { t } = useTranslation();
    const scored = job.score !== null;
    return (
        <div className="max-w-4xl space-y-4">
            <div className="space-y-4 rounded-lg border bg-card p-5">
                <TlDr job={job} mine={mine} readable={!!description} />
                <Terms job={job} />
                {versions.length > 0 && (
                    <Versions
                        versions={versions}
                        onVersion={onVersion}
                        onDropVersions={onDropVersions}
                    />
                )}
                <More job={job} />
            </div>

            {job.summary && (
                <p className="max-w-[68ch] py-1 text-lg leading-relaxed">{job.summary}</p>
            )}
            {!scored && (
                <div className="space-y-2">
                    <ScoreButton job={job} />
                    <p className="text-sm text-muted-foreground">{t('jobs.notScoredHint')}</p>
                </div>
            )}

            {job.blockers.length > 0 && (
                <Panel tone="blocker" icon={Ban} title={t('blockers')}>
                    {job.blockers.map(blocker => <p key={blocker}>{`"${blocker}"`}</p>)}
                </Panel>
            )}

            {(job.pros.length > 0 || job.cons.length > 0) && (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(16rem,1fr))] gap-4">
                    <Points tone="go" icon={ThumbsUp} title={t('jobs.pros')} points={job.pros} />
                    <Points
                        tone="maybe"
                        icon={TriangleAlert}
                        title={t('jobs.cons')}
                        points={job.cons}
                    />
                </div>
            )}

            <AboutCompany key={job.id} job={job} about={about} />
            <HowToApply job={job} />
            <Requirements job={job} />

            <Section title={t('read.posting')}>
                {description === undefined
                    ? (
                        <div className="space-y-3">
                            {[1, 2, 3, 4, 5, 6].map(n => <Skeleton key={n} className="h-5" />)}
                        </div>
                    )
                    : description
                        ? <Posting text={description} />
                        : <p className="text-muted-foreground">{t('jobs.noDescription')}</p>}
            </Section>
        </div>
    );
}

const ELIGIBLE_TONES = { yes: 'go', unclear: 'maybe', no: 'blocker' } as const;
const HEAT_TONES = { hot: 'action', warm: 'quiet', cold: 'quiet', ghost: 'blocker' } as const;

/**
 * What the company does, what the work is and with what: enough to know
 * whether to go on reading.
 */
function TlDr({ job, mine, readable }: {
    job: Job;
    mine: Set<string>;
    /** There is a posting to read it from. */
    readable: boolean;
}) {
    const { t } = useTranslation();
    const ask = useTldr();
    const rows: { name: string; value: ReactNode }[] = [];
    if (job.company || job.tldr) {
        rows.push({ name: t('tldr.company'), value: <Company job={job} /> });
    }
    if (job.tldr) {
        rows.push(
            { name: t('tldr.work'), value: job.tldr.work }
        );
    }
    if (job.skills.length) {
        rows.push({
            name: t('tldr.stack'),
            value: (
                <Marked
                    items={sortSkills(job.skills, mine)
                        .map(({ skill, mine: has }) => ({ name: skill, has }))}
                />
            )
        });
    }
    if (!rows.length && !readable) {
        return null;
    }
    return (
        <div className="space-y-3 border-b pb-4">
            <h3 className="font-semibold">{t('tldr.title')}</h3>
            {!job.tldr && readable && (
                <div className="flex flex-wrap items-center gap-3">
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={ask.isPending}
                        onClick={() => ask.mutate(job.id)}
                    >
                        <Sparkles />
                        {t(ask.isPending ? 'tldr.asking' : 'tldr.ask')}
                    </Button>
                    <p className="text-sm text-muted-foreground">{t('tldr.hint')}</p>
                </div>
            )}
            <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[6rem_1fr] sm:gap-y-2">
                {rows.map(({ name, value }) => (
                    <div key={name} className="contents">
                        <dt className="text-sm text-muted-foreground sm:pt-0.5">{name}</dt>
                        <dd className={cn('max-w-[68ch]', !value && 'text-muted-foreground')}>
                            {value || t('tldr.unsaid')}
                        </dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

/** Who the work is for, its site and what it does. */
function Company({ job }: { job: Job }) {
    const { t } = useTranslation();
    const { name, site } = employerOf(job);
    const { client } = job;
    return (
        <>
            <Named name={name} site={site} />
            {job.hirer === 'agency' && (
                <span className="block text-sm text-muted-foreground">
                    {client
                        ? (
                            <>
                                {t('client.postedBy')}
                                {' '}
                                <Named name={job.company} site={job.company_site} quiet />
                            </>
                        )
                        : t('client.unknown')}
                </span>
            )}
            {client?.how === 'found' && (
                <span className="my-1 block border-l-2 border-maybe pl-3 text-sm">
                    <span className="font-semibold text-maybe">{t('client.found')}</span>
                    {` ${client.why}`}
                </span>
            )}
            {job.tldr && (
                <span className={cn('block', !job.tldr.company && 'text-muted-foreground')}>
                    {job.tldr.company || t('tldr.unsaid')}
                </span>
            )}
        </>
    );
}

/** A company and its site, or a search for it. */
function Named({ name, site, quiet = false }: {
    name: string;
    site: string;
    quiet?: boolean;
}) {
    const { t } = useTranslation();
    const link = site && linkTo(site);
    return (
        <>
            <span className={cn(!quiet && 'font-semibold')}>{name}</span>
            {link ? (
                <a
                    href={site}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-2 inline-flex items-center gap-1 text-primary hover:underline"
                >
                    {link.host}
                    <ExternalLink className="h-3 w-3" />
                </a>
            ) : name && !quiet && (
                <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(`"${name}"`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-2 text-sm text-muted-foreground hover:underline"
                >
                    {t('company.search')}
                </a>
            )}
        </>
    );
}

/** What the web says of the company, once someone asks for it. */
function AboutCompany({ job, about }: { job: Job; about: About | null | undefined }) {
    const { t } = useTranslation();
    const { data: settings } = useSettings();
    const ask = useAbout();
    const facts = ABOUT_FACTS.filter(fact => about?.[fact]);
    // Who the client is comes first: the rest is about the agency.
    const hunts = job.hirer === 'agency' && !job.client;
    if (!job.company || about === undefined || (!about && !settings?.can_search)) {
        return null;
    }
    return (
        <Section title={t('company.title', { company: employerOf(job).name })}>
            <Angles angles={job.angles} />
            {about && (
                <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[8rem_1fr] sm:gap-y-2">
                    {facts.map(fact => (
                        <div key={fact} className="contents">
                            <dt className="text-sm text-muted-foreground sm:pt-0.5">
                                {t(`company.${fact}`)}
                            </dt>
                            <dd className={cn('max-w-[68ch]', fact === 'watch' && 'text-maybe')}>
                                {about[fact]}
                            </dd>
                        </div>
                    ))}
                </dl>
            )}
            {about && !facts.length && (
                <p className="text-muted-foreground">{t('company.nothing')}</p>
            )}
            {!!about?.links.length && (
                <p className="flex flex-wrap gap-x-4 gap-y-1 pt-3 text-sm">
                    <span className="text-muted-foreground">{t('company.links')}</span>
                    {about.links.map(url => (
                        <a
                            key={url}
                            href={url}
                            title={url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary hover:underline"
                        >
                            {linkTo(url)?.host}
                        </a>
                    ))}
                </p>
            )}
            {settings?.can_search && (
                <div className={cn('flex flex-wrap items-center gap-3', about && 'pt-3')}>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={ask.isPending}
                        onClick={() => ask.mutate(job.id)}
                    >
                        <Sparkles />
                        {t(ask.isPending
                            ? 'company.asking'
                            : job.utc_researched_on
                                ? 'company.askAgain'
                                : hunts ? 'client.ask' : 'company.ask')}
                    </Button>
                    {!job.utc_researched_on && (
                        <p className="text-sm text-muted-foreground">
                            {t(hunts ? 'client.hint' : 'company.hint')}
                        </p>
                    )}
                </div>
            )}
        </Section>
    );
}

/** What to write about: the company meets what they have done. */
function Angles({ angles }: { angles: string[] }) {
    const { t } = useTranslation();
    if (!angles.length) {
        return null;
    }
    return (
        <div className="mb-4 max-w-[72ch] border-l-2 border-primary pl-4">
            <h4 className="font-semibold">{t('client.angles')}</h4>
            <ol className="mt-1 list-decimal space-y-2 pl-5">
                {angles.map(angle => <li key={angle}>{angle}</li>)}
            </ol>
        </div>
    );
}

/** Names in a row, with a check on the ones the person has. */
function Marked({ items }: { items: { name: string; has: boolean }[] }) {
    return (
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
}

/** The four facts that settle most jobs before reading anything. */
function Terms({ job }: { job: Job }) {
    const { t } = useTranslation();
    const place = job.regions.map(region => t(`regions.${region}`)).join(', ')
        || job.location;
    const monthly = monthlyPay(payOf(job));
    const terms: {
        name: string;
        value: string;
        note?: string;
        tone?: ComponentProps<typeof Tag>['tone'];
    }[] = [
        {
            name: t('facts.pay'),
            value: payOf(job),
            note: monthly
                ? t('facts.aMonth', {
                    pay: `${monthly.currency} ${[...new Set([monthly.min, monthly.max])]
                        .map(formatNumber).join(' – ')}`
                })
                : undefined,
            tone: 'quiet'
        },
        { name: t('facts.contract'), value: job.contract && t(`contracts.${job.contract}`) },
        {
            name: t('facts.where'),
            value: [
                place,
                (job.remote === 'hybrid' || job.remote === 'onsite') && t(`remote.${job.remote}`)
            ].filter(Boolean).join(', '),
            note: job.eligible ? t(`eligible.${job.eligible}`) : undefined,
            tone: job.eligible ? ELIGIBLE_TONES[job.eligible] : undefined
        },
        {
            name: t('facts.posted'),
            value: job.posted_on
                ? `${formatCalendarDate(job.posted_on)} (${ago(t, job.posted_on)})`
                : '',
            note: job.utc_closed_on
                ? t('fit.closed')
                : job.heat && job.heat !== 'warm' ? t(`fit.heat.${job.heat}`) : undefined,
            tone: job.utc_closed_on ? 'blocker' : job.heat ? HEAT_TONES[job.heat] : undefined
        }
    ];
    return (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 xl:grid-cols-4">
            {terms.map(({ name, value, note, tone }) => (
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
                        {note && (
                            <span className="mt-1 block">
                                <Tag tone={tone}>
                                    <span className="whitespace-normal">{note}</span>
                                </Tag>
                            </span>
                        )}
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
        <Section
            title={t('read.meets', { met, total: requirements.length })}
            action={met > 0 && (
                <button
                    type="button"
                    aria-expanded={all}
                    className="text-sm text-primary hover:underline"
                    onClick={() => setAll(!all)}
                >
                    {t(all ? 'read.onlyGaps' : 'read.allRequirements')}
                </button>
            )}
        >
            <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-accent">
                <div
                    className="h-full bg-go"
                    style={{ width: `${met / requirements.length * 100}%` }}
                />
            </div>
            <ul className="space-y-2 pt-4 empty:hidden">
                {shown.map(({ text, has }) => (
                    <li key={text} className="flex items-start gap-2">
                        <Has has={has} />
                        <span>
                            {text}
                            {has !== 'yes' && (
                                <span
                                    className={cn(
                                        'block text-sm',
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
        </Section>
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
function More({ job }: { job: Job }) {
    const { t } = useTranslation();
    const { data: profile } = useProfile();
    const myAreas = new Set(profile?.known.areas);
    const link = linkTo(job.url);
    const facts: [string, ReactNode][] = [
        [t('facts.about'), job.areas.length > 0 && (
            <Marked
                items={job.areas.map(name => ({
                    name: areaName(t, name), has: myAreas.has(name)
                }))}
            />
        )],
        [t('facts.level'), job.seniority && t(`seniorities.${job.seniority}`)],
        [t('facts.where'), job.location],
        [t('facts.hirer'), job.hirer && t(`hirers.${job.hirer}`)],
        [t('facts.timing'), heatText(t, job.heat_why)],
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
        <Panel tone="action" icon={Send} title={t('fit.howToApply')}>
            <p>{job.how_to_apply}</p>
        </Panel>
    );
}

/** A side of the verdict; the signs tell them apart without color. */
function Points({ points, ...panel }: {
    tone: 'go' | 'maybe';
    icon: LucideIcon;
    title: string;
    points: string[];
}) {
    return points.length > 0 && (
        <Panel {...panel}>
            <ul className="space-y-1.5">
                {points.map(point => (
                    <li key={point} className="flex gap-2">
                        <span className={cn('font-semibold', PANELS[panel.tone][1])}>
                            {panel.tone === 'go' ? '+' : '−'}
                        </span>
                        {point}
                    </li>
                ))}
            </ul>
        </Panel>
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
        <div className="max-w-4xl space-y-4">
            <HowToApply job={job} />
            <Section title={t('kit.title')} subtitle={t('kit.hint')}>
                <div className="-mb-3 divide-y">
                    {KIT_TEXTS.map(kind => <TextBlock key={kind} job={job} kind={kind} />)}
                </div>
            </Section>

            <Section title={t('kit.question')}>
                <QuestionBlock jobId={job.id} />
            </Section>

            {!!answers?.length && (
                <Section title={t('kit.answers')}>
                    <ul className="-my-2.5 divide-y">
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
                </Section>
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
    const seconds = useSeconds(writing);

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
        <div className="max-w-4xl space-y-4">
            <Section title={t('jobs.notes')}>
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
            </Section>

            <Section title={t('jobs.tags')}>
                <ChipInput
                    value={job.tags}
                    onChange={tags => save.mutate({ id: job.id, tags })}
                    placeholder={t('jobs.addTag')}
                    suggestions={tagSuggestions}
                />
            </Section>

            <Section title={t('jobs.tracking')}>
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
            </Section>

            <Button variant="ghost" size="sm" className="text-destructive" onClick={handleDelete}>
                <Trash2 />
                {t('jobs.deleteTitle')}
            </Button>
        </div>
    );
}
