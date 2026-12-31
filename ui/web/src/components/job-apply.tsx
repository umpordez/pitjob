import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CopyButton } from '@/components/copy-button';
import { Angles, ResearchButton } from '@/components/job-company';
import { PracticeBlock } from '@/components/job-practice';
import { HowToApply } from '@/components/job-read';
import { QuestionBlock, TextBlock } from '@/components/job-texts';
import { Section } from '@/components/page';
import { TrainButton } from '@/components/train-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAnswers } from '@/hooks/use-answers';
import { useCopy } from '@/hooks/use-copy';
import { useProfile } from '@/hooks/use-profile';
import { useSettings } from '@/hooks/use-settings';
import type { Answer } from '@shared/answers';
import { KIT_TEXTS, type Job } from '@shared/jobs';

const MIN_TO_FILTER = 7;

const FORM_TEXTS = KIT_TEXTS.filter(kind => kind !== 'prep');

export function ApplyTab({ job, onApplied }: {
    job: Job;
    onApplied: () => void;
}) {
    const { t } = useTranslation();
    const { data: settings } = useSettings();
    const { data: answers } = useAnswers();
    const { data: profile } = useProfile();
    const copy = useCopy();
    const video = profile?.video;
    const hasAi = settings?.provider !== 'none';
    const talking = job.status === 'interview' || job.status === 'offer';
    const prep = (
        <>
            <div className="rounded-lg border bg-card px-5 py-2">
                <TextBlock job={job} kind="prep" hasAi={hasAi} main={talking} />
            </div>
            <PracticeBlock job={job} hasAi={hasAi} />
        </>
    );

    return (
        <div className="space-y-4">
            {talking && prep}
            <HowToApply job={job} />
            {settings && !hasAi && (
                <p className="rounded-lg border bg-card p-4 text-sm">
                    {`${t('errors.noAi')} `}
                    <Link to="/settings" className="text-primary hover:underline">
                        {t('chat.toSettings')}
                    </Link>
                </p>
            )}
            {hasAi && <Basis job={job} canSearch={!!settings?.can_search} />}

            <Section
                title={t('kit.title')}
                action={video && (
                    <Button size="sm" variant="outline" onClick={() => void copy(video)}>
                        <Copy />
                        {t('kit.copyVideo')}
                    </Button>
                )}
            >
                <div className="-mb-3 divide-y">
                    {FORM_TEXTS.map(kind => (
                        <TextBlock key={kind} job={job} kind={kind} hasAi={hasAi} />
                    ))}
                </div>
            </Section>

            <Section title={t('kit.question')} subtitle={t('kit.questionHint')}>
                <QuestionBlock jobId={job.id} hasAi={hasAi} />
            </Section>

            {!!answers?.length && <SavedAnswers answers={answers} />}
            {!talking && prep}

            {['new', 'archived'].includes(job.status) && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg bg-primary/10 p-4">
                    <p className="min-w-48 flex-1">
                        <span className="font-semibold">{t('kit.sent')}</span>
                    </p>
                    <Button size="sm" onClick={onApplied}>
                        <Check />
                        {t('jobs.markApplied')}
                    </Button>
                </div>
            )}
        </div>
    );
}

function Basis({ job, canSearch }: { job: Job; canSearch: boolean }) {
    const { t } = useTranslation();
    if (job.utc_researched_on === undefined) {
        return null;
    }
    const { angles } = job;
    if (angles.length) {
        return (
            <details className="rounded-lg border bg-card px-5 py-3">
                <summary className="cursor-pointer text-sm marker:text-primary">
                    {t('kit.fromAngles', { count: angles.length })}
                </summary>
                <div className="-mb-4 pt-3">
                    <Angles angles={angles} />
                </div>
            </details>
        );
    }
    if (!job.company || !canSearch || job.utc_researched_on) {
        return null;
    }
    return (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4">
            <p className="min-w-48 flex-1 text-sm">
                <span className="font-semibold">{t('kit.researchFirst')}</span>
            </p>
            <ResearchButton job={job} />
        </div>
    );
}

function SavedAnswers({ answers }: { answers: Answer[] }) {
    const { t } = useTranslation();
    const [search, setSearch] = useState('');
    const wanted = search.trim().toLowerCase();
    const shown = answers.filter(({ question, answer }) =>
        `${question}\n${answer}`.toLowerCase().includes(wanted));

    return (
        <Section
            title={t('kit.answers')}
            action={answers.length >= MIN_TO_FILTER && (
                <Input
                    type="search"
                    value={search}
                    placeholder={t('kit.answersFilter')}
                    aria-label={t('kit.answersFilter')}
                    className="h-8 w-44"
                    onChange={e => setSearch(e.target.value)}
                />
            )}
        >
            {!shown.length && (
                <p className="text-sm text-muted-foreground">{t('kit.answersNone')}</p>
            )}
            <ul className="-my-2.5 divide-y">
                {shown.map(answer => (
                    <li key={answer.id} className="flex items-start gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                            <p className="text-sm text-muted-foreground">{answer.question}</p>
                            <p className="whitespace-pre-wrap break-words">{answer.answer}</p>
                        </div>
                        <CopyButton text={answer.answer} about={answer.question} quiet />
                        <TrainButton about={answer.question} text={answer.answer} quiet />
                    </li>
                ))}
            </ul>
        </Section>
    );
}
