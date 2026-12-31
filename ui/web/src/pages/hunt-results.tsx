import { ArrowLeft, ThumbsDown, ThumbsUp, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import {
    HuntLog, HuntSources, HuntStats, HuntStatusTag
} from '@/components/hunt-parts';
import { useFactsLine } from '@/components/job-facts';
import { JobLink } from '@/components/job-link';
import { Columns, PageHeader, Section, Tag } from '@/components/page';
import { ScoreBadge } from '@/components/score-badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useHunt } from '@/hooks/use-hunts';
import { useJobsOfHunt } from '@/hooks/use-jobs';
import { payOf } from '@/lib/facts';
import { formatDateTime } from '@/lib/utils';
import { employerOf } from '@shared/company';
import { periodOf, type Hunt } from '@shared/hunts';
import { PILES, type Job } from '@shared/jobs';

export default function HuntResultsPage() {
    const { t } = useTranslation();
    const { id } = useParams();
    const { data: hunt, error } = useHunt(id);
    return (
        <div className="space-y-6">
            <Link
                to="/hunt"
                className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
            >
                <ArrowLeft className="h-4 w-4" />
                {t('hunt.title')}
            </Link>
            {error && <p className="text-muted-foreground">{t('errors.notFound')}</p>}
            {hunt && <Results hunt={hunt} />}
        </div>
    );
}

function Results({ hunt }: { hunt: Hunt }) {
    const { t } = useTranslation();
    return (
        <>
            <PageHeader title={t('hunt.of', { when: formatDateTime(hunt.utc_created_on) })}>
                <HuntStatusTag status={hunt.status} />
            </PageHeader>
            {hunt.error && <p className="text-destructive">{hunt.error}</p>}
            <HuntStats hunt={hunt} />
            <Columns
                side={(
                    <>
                        {hunt.sources.length > 0 && (
                            <Section title={t('hunt.sites')}>
                                <HuntSources hunt={hunt} />
                            </Section>
                        )}
                        <Section title={t('hunt.log')}>
                            <HuntLog hunt={hunt} />
                        </Section>
                    </>
                )}
            >
                <Found hunt={hunt} />
            </Columns>
        </>
    );
}

function Found({ hunt }: { hunt: Hunt }) {
    const { t } = useTranslation();
    const { data: jobs } = useJobsOfHunt(hunt);
    if (!jobs) {
        return <Skeleton className="h-40" />;
    }
    if (!jobs.length) {
        return <p className="text-muted-foreground">{t('hunt.noJobs')}</p>;
    }
    const piles = PILES.map(pile => ({
        pile, jobs: jobs.filter(({ verdict }) => (verdict ?? 'unread') === pile)
    }));
    return (
        <>
            {jobs.some(({ status }) => status === 'new') && (
                <Link
                    to={`/jobs?${new URLSearchParams(periodOf(hunt))}`}
                    className="text-sm text-primary hover:underline"
                >
                    {t('hunt.inInbox')}
                </Link>
            )}
            {piles.filter(({ jobs: its }) => its.length > 0).map(({ pile, jobs: its }) => (
                <Section
                    key={pile}
                    title={t(`piles.${pile}`)}
                    action={(
                        <span className="tabular-nums text-muted-foreground">{its.length}</span>
                    )}
                >
                    <ul className="divide-y">
                        {its.map(job => <Answer key={job.id} job={job} />)}
                    </ul>
                </Section>
            ))}
        </>
    );
}

function Answer({ job }: { job: Job }) {
    const { t } = useTranslation();
    const facts = useFactsLine()(job);
    const pay = payOf(job);
    const line = [employerOf(job).name, facts, pay].filter(Boolean).join(' · ');
    return (
        <li className="-mx-3 flex items-start gap-3 rounded-md px-3 py-3 has-[[aria-current]]:bg-primary/10">
            <ScoreBadge job={job} />
            <div className="min-w-0 flex-1 space-y-1">
                <p className="flex flex-wrap items-baseline gap-2">
                    <JobLink
                        id={job.id}
                        className="font-semibold hover:underline"
                    >
                        {job.title}
                    </JobLink>
                    {job.status !== 'new' && <Tag>{t(`status.${job.status}`)}</Tag>}
                    {job.utc_closed_on && <Tag>{t('heats.closed')}</Tag>}
                </p>
                <p className="text-sm text-muted-foreground">{line}</p>
                {job.summary && <p>{job.summary}</p>}
                {job.blockers.length > 0 && (
                    <p className="text-sm text-blocker">{job.blockers.join(' ')}</p>
                )}
                <Points icon={ThumbsUp} title={t('jobs.pros')} points={job.pros} />
                <Points icon={ThumbsDown} title={t('jobs.cons')} points={job.cons} />
            </div>
        </li>
    );
}

function Points({ icon: Icon, title, points }: {
    icon: LucideIcon;
    title: string;
    points: string[];
}) {
    return points.length > 0 && (
        <div className="flex gap-2 text-sm text-muted-foreground">
            <Icon aria-label={title} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>{points.join(' · ')}</p>
        </div>
    );
}
