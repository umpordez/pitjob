import { ExternalLink, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/page';
import { Button } from '@/components/ui/button';
import { clickHandlers } from '@/hooks/use-history';
import { useAbout, useInterview } from '@/hooks/use-jobs';
import { useSeconds } from '@/hooks/use-seconds';
import { useSettings } from '@/hooks/use-settings';
import { cn } from '@/lib/utils';
import { ABOUT_FACTS, employerOf, type About } from '@shared/company';
import type { Job } from '@shared/jobs';
import { linkTo } from '@shared/parser/links';

const WHITEBOARDS = 'https://github.com/poteto/hiring-without-whiteboards';

const isClientHidden = (job: Job) => job.hirer === 'agency' && !job.client;

export function Company({ job }: { job: Job }) {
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
            {job.tldr?.company && <span className="block">{job.tldr.company}</span>}
        </>
    );
}

function Named({ jobId, name, site, quiet = false }: {
    jobId: string;
    name: string;
    site: string;
    quiet?: boolean;
}) {
    const { t } = useTranslation();
    const link = linkTo(site);
    return (
        <>
            <span className={cn(!quiet && 'font-semibold')}>{name}</span>
            {link && (
                <a
                    href={site}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-2 inline-flex items-center gap-1 text-primary hover:underline"
                    {...clickHandlers(jobId, 'site', site)}
                >
                    {link.host}
                    <ExternalLink className="h-3 w-3" />
                </a>
            )}
            {!link && name && !quiet && (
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

export function AboutCompany({ job, about }: { job: Job; about: About | null | undefined }) {
    const { t } = useTranslation();
    const { data: settings } = useSettings();
    const facts = ABOUT_FACTS.filter(fact => fact !== 'watch' && about?.[fact]);
    if (!job.company || about === undefined || (!about && !settings?.can_search)) {
        return null;
    }
    return (
        <Section title={t('company.title', { company: employerOf(job).name })}>
            <Angles angles={job.angles} />
            {about?.watch && <p className="mb-4 max-w-[68ch] text-maybe">{about.watch}</p>}
            {about && facts.length > 0 && <Findings about={about} facts={facts} />}
            {about && !facts.length && !about.watch && (
                <p className="text-muted-foreground">{t('company.nothing')}</p>
            )}
            {settings?.can_search && (
                <div className={cn('flex flex-wrap items-center gap-3', about && 'pt-3')}>
                    <ResearchButton job={job} />
                    {!job.utc_researched_on && (
                        <p className="text-sm text-muted-foreground">
                            {t(isClientHidden(job) ? 'client.hint' : 'company.hint')}
                        </p>
                    )}
                </div>
            )}
        </Section>
    );
}

function Findings({ about, facts }: {
    about: About;
    facts: (typeof ABOUT_FACTS)[number][];
}) {
    const { t } = useTranslation();
    return (
        <details>
            <summary className="w-fit cursor-pointer text-sm text-primary hover:underline">
                {t('company.found')}
            </summary>
            <dl className="grid gap-x-4 gap-y-1 pt-3 sm:grid-cols-[8rem_1fr] sm:gap-y-2">
                {facts.map(fact => (
                    <div key={fact} className="contents">
                        <dt className="text-sm text-muted-foreground sm:pt-0.5">
                            {t(`company.${fact}`)}
                        </dt>
                        <dd className="max-w-[68ch]">{about[fact]}</dd>
                    </div>
                ))}
            </dl>
            {about.links.length > 0 && (
                <Links
                    links={about.links.map(url => ({
                        url, name: linkTo(url)?.host, title: url
                    }))}
                />
            )}
        </details>
    );
}

export function HowTheyInterview({ job }: { job: Job }) {
    const { t } = useTranslation();
    const { data } = useInterview(job);
    const interview = data?.interview;
    if (!interview) {
        return null;
    }
    return (
        <Section title={t('company.interview')}>
            <p className="max-w-[68ch]">{interview.steps}</p>
            <Links
                links={[
                    { url: WHITEBOARDS, name: 'Hiring Without Whiteboards' },
                    { url: interview.url, name: linkTo(interview.url)?.host }
                ]}
            />
        </Section>
    );
}

function Links({ links }: {
    links: { url: string; name: string | undefined; title?: string }[];
}) {
    const { t } = useTranslation();
    return (
        <p className="flex flex-wrap gap-x-4 gap-y-1 pt-3 text-sm">
            <span className="text-muted-foreground">{t('company.links')}</span>
            {links.map(({ url, name, title }) => (
                <a
                    key={url}
                    href={url}
                    title={title}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                >
                    {name}
                </a>
            ))}
        </p>
    );
}

function researchLabel(job: Job) {
    if (job.utc_researched_on) {
        return 'company.askAgain';
    }
    return isClientHidden(job) ? 'client.ask' : 'company.ask';
}

export function ResearchButton({ job }: { job: Job }) {
    const { t } = useTranslation();
    const ask = useAbout();
    const seconds = useSeconds(ask.isPending);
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
                : t(researchLabel(job))}
        </Button>
    );
}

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
