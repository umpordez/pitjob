import { useState, type ComponentProps, type ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { Check, CircleDashed, Minus, Send, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AboutCompany, Company, HowTheyInterview } from '@/components/job-company';
import { JobScore } from '@/components/job-score';
import { Section, Tag } from '@/components/page';
import { Panel } from '@/components/panel';
import { Posting } from '@/components/posting';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDropVersions } from '@/hooks/use-drop-versions';
import { useTldr } from '@/hooks/use-jobs';
import { useOpenJob } from '@/hooks/use-open-job';
import { useProfile } from '@/hooks/use-profile';
import {
    ago, areaName, deadlineOf, ELIGIBLE_TONES, heatText, mySkills,
    payOf, postedOn, sortSkills, whereOf
} from '@/lib/facts';
import { cn, formatCalendarDate, formatNumber } from '@/lib/utils';
import type { About } from '@shared/company';
import { linkTo } from '@shared/parser/links';
import type { Job } from '@shared/jobs';
import { monthlyPay } from '@shared/parser/pay';

export function ReadTab({
    job, description, about, versions
}: {
    job: Job;
    description: string | undefined;
    about: About | null | undefined;
    versions: Job[];
}) {
    const { t } = useTranslation();
    const { data: profile } = useProfile();
    const mine = mySkills(profile?.known.skills);
    return (
        <div className="space-y-4">
            <JobScore job={job} />
            <div className="space-y-4 rounded-lg border bg-card p-5">
                <Terms job={job} />
                <TlDr job={job} mine={mine} readable={!!description} />
                {versions.length > 0 && <Versions versions={versions} />}
                <More job={job} />
            </div>

            <HowToApply job={job} />
            <Requirements job={job} />
            <AboutCompany job={job} about={about} />
            <HowTheyInterview job={job} />

            <Section title={t('read.posting')}>
                <Description text={description} />
            </Section>
        </div>
    );
}

function Description({ text }: { text: string | undefined }) {
    const { t } = useTranslation();
    if (text === undefined) {
        return (
            <div className="space-y-3">
                {[1, 2, 3, 4, 5, 6].map(n => <Skeleton key={n} className="h-5" />)}
            </div>
        );
    }
    return text
        ? <Posting text={text} />
        : <p className="text-muted-foreground">{t('jobs.noDescription')}</p>;
}

const HEAT_TONES = {
    hot: 'action', warm: 'quiet', undated: 'quiet', cold: 'maybe', ghost: 'blocker'
} as const;

function TlDr({ job, mine, readable }: {
    job: Job;
    mine: Set<string>;
    readable: boolean;
}) {
    const { t } = useTranslation();
    const ask = useTldr();
    const rows: { name: string; value: ReactNode }[] = [];
    if (job.company || job.tldr) {
        rows.push({ name: t('tldr.company'), value: <Company job={job} /> });
    }
    if (job.tldr) {
        rows.push({ name: t('tldr.work'), value: job.tldr.work });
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
        <div className="space-y-3 border-t pt-4">
            <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold">{t('tldr.title')}</h3>
                {!job.tldr && readable && (
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={ask.isPending}
                        onClick={() => ask.mutate(job.id)}
                    >
                        <Sparkles />
                        {t(ask.isPending ? 'tldr.asking' : 'tldr.ask')}
                    </Button>
                )}
            </div>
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

interface Term {
    name: string;
    value: string;
    note?: string;
    tone?: ComponentProps<typeof Tag>['tone'];
}

function heatNote(t: TFunction, job: Job): Pick<Term, 'note' | 'tone'> {
    if (job.utc_closed_on) {
        return { note: t('fit.closed'), tone: 'blocker' };
    }
    const why = job.heat === 'ghost' ? job.heat_why : job.heat_why.slice(0, 1);
    return {
        note: heatText(t, why),
        tone: job.heat ? HEAT_TONES[job.heat] : undefined
    };
}

function Terms({ job }: { job: Job }) {
    const { t } = useTranslation();
    const pay = payOf(job);
    const monthly = monthlyPay(pay);
    const posted = postedOn(job);
    const deadline = deadlineOf(job);
    const terms: Term[] = [
        {
            name: t('facts.pay'),
            value: pay,
            note: monthly
                ? t('facts.aMonth', {
                    pay: `${monthly.currency} ${[...new Set([monthly.min, monthly.max])]
                        .map(formatNumber).join(' - ')}`
                })
                : undefined
        },
        { name: t('facts.contract'), value: job.contract && t(`contracts.${job.contract}`) },
        {
            name: t('facts.where'),
            value: whereOf(t, job),
            note: job.eligible ? t(`eligible.${job.eligible}`) : undefined,
            tone: job.eligible ? ELIGIBLE_TONES[job.eligible] : undefined
        },
        {
            name: t('facts.posted'),
            value: posted
                ? `${formatCalendarDate(posted)} (${ago(t, posted)})`
                : '',
            ...heatNote(t, job)
        },
        ...job.apply_by ? [{
            name: t('facts.applyBy'),
            value: formatCalendarDate(job.apply_by),
            note: deadline?.when,
            tone: deadline?.tone
        }] : []
    ];
    return (
        <dl
            className={cn(
                'grid grid-cols-2 gap-x-6 gap-y-4',
                job.apply_by ? '@xl:grid-cols-5' : '@xl:grid-cols-4'
            )}
        >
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

const placeOf = (location: string) => location.split(',')
    .map(part => part.trim())
    .filter(part => part && !/^(remote|full[-_ ]?time|contract)$/i.test(part))
    .join(', ');

function Versions({ versions }: { versions: Job[] }) {
    const { t } = useTranslation();
    const { open } = useOpenJob();
    const dropVersions = useDropVersions();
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
                        onClick={() => open(id)}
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
                        void dropVersions(versions).finally(() => setDropping(false));
                    }}
                >
                    {t('read.dropVersions')}
                </button>
            </p>
        </div>
    );
}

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
                {facts.filter(([, value]) => Boolean(value)).map(([name, value]) => (
                    <div key={name} className="contents">
                        <dt className="text-muted-foreground">{name}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
            </dl>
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
