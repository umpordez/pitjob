import { useState, type ComponentProps, type ReactNode } from 'react';
import {
    Ban,
    Check,
    CircleDashed,
    ExternalLink,
    Minus,
    Send,
    Sparkles,
    ThumbsUp,
    TriangleAlert,
    type LucideIcon
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ago, payOf, postedOn, sortSkills } from '@/components/job-facts';
import { Section, Tag } from '@/components/page';
import { Posting } from '@/components/posting';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { clicked } from '@/hooks/use-history';
import { useAbout, useScoreJob, useTldr } from '@/hooks/use-jobs';
import { useProfile } from '@/hooks/use-profile';
import { useSeconds } from '@/hooks/use-seconds';
import { useSettings } from '@/hooks/use-settings';
import { areaName, heatText } from '@/lib/facts';
import { cn, formatCalendarDate, formatNumber } from '@/lib/utils';
import { ABOUT_FACTS, employerOf, type About } from '@shared/company';
import { linkTo } from '@shared/facts';
import type { Job } from '@shared/jobs';
import { monthlyPay } from '@shared/pay';

export interface VersionProps {
    /** The same opening, posted for other places. */
    versions: Job[];
    onVersion: (id: string) => void;
    onDropVersions: (versions: Job[]) => Promise<void>;
}

const PANELS = {
    go: ['bg-go/10', 'text-go'],
    maybe: ['bg-maybe/10', 'text-maybe'],
    blocker: ['bg-blocker/10', 'text-blocker'],
    action: ['bg-primary/10', 'text-primary']
};

/** What must not be missed, on a tint of what it means. */
export function Panel({ tone, icon: Icon, title, children }: {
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
export function ReadTab({
    job, description, about, mine, versions, onVersion, onDropVersions
}: {
    job: Job;
    description: string | undefined;
    about: About | null | undefined;
    /** The person's skills, to mark the ones a posting asks for. */
    mine: Set<string>;
} & VersionProps) {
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
const HEAT_TONES = {
    hot: 'action', warm: 'quiet', undated: 'quiet', cold: 'maybe', ghost: 'blocker'
} as const;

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
            <Named jobId={job.id} name={name} site={site} />
            {job.hirer === 'agency' && (
                <span className="block text-sm text-muted-foreground">
                    {client
                        ? (
                            <>
                                {t('client.postedBy')}
                                {' '}
                                <Named
                                    jobId={job.id}
                                    name={job.company}
                                    site={job.company_site}
                                    quiet
                                />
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
function Named({ jobId, name, site, quiet = false }: {
    jobId: string;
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
                    {...clicked(jobId, 'site', site)}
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
                    <ResearchButton job={job} />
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

/**
 * Looks the company up on the web. For an agency that does not name
 * its client, who the client is comes first.
 */
export function ResearchButton({ job }: { job: Job }) {
    const { t } = useTranslation();
    const ask = useAbout();
    const seconds = useSeconds(ask.isPending);
    const hunts = job.hirer === 'agency' && !job.client;
    return (
        <Button
            size="sm"
            variant="outline"
            className="tabular-nums"
            disabled={ask.isPending}
            onClick={() => ask.mutate(job.id)}
        >
            <Sparkles />
            {ask.isPending
                ? `${t('company.asking')} ${t('chat.seconds', { seconds })}`
                : t(job.utc_researched_on
                    ? 'company.askAgain'
                    : hunts ? 'client.ask' : 'company.ask')}
        </Button>
    );
}

/** What to write about: the company meets what they have done. */
export function Angles({ angles }: { angles: string[] }) {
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
    const posted = postedOn(job);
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
            value: posted
                ? `${formatCalendarDate(posted)} (${ago(t, posted)})`
                : '',
            note: job.utc_closed_on
                ? t('fit.closed')
                : heatText(t, job.heat === 'ghost' ? job.heat_why : job.heat_why.slice(0, 1)),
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
function Versions({ versions, onVersion, onDropVersions }: VersionProps) {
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
        [t('facts.timing'), job.heat === 'ghost' ? '' : heatText(t, job.heat_why.slice(1))],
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
export function HowToApply({ job }: { job: Job }) {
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
