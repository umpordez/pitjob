import { useEffect, useState, type FormEvent } from 'react';
import { BookmarkPlus, Check, Copy, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Field } from '@/components/field';
import { PracticeBlock } from '@/components/job-practice';
import { Angles, HowToApply, ResearchButton } from '@/components/job-read';
import { Section } from '@/components/page';
import { TellSummary } from '@/components/tells';
import { TrainButton } from '@/components/train-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAnswers, useSaveAnswer } from '@/hooks/use-answers';
import { useCopy } from '@/hooks/use-copy';
import { useDraft, useSaveJob } from '@/hooks/use-jobs';
import { useProfile } from '@/hooks/use-profile';
import { useSeconds } from '@/hooks/use-seconds';
import { useSettings } from '@/hooks/use-settings';
import { formatNumber } from '@/lib/utils';
import type { Answer } from '@shared/answers';
import { KIT_TEXTS, type Job, type KitText } from '@shared/jobs';

export const MESSAGE_ID = 'kit-message';

const FILTER_FROM = 7;

const FORM_TEXTS = KIT_TEXTS.filter(kind => kind !== 'prep');

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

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
        <div className="max-w-4xl space-y-4">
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

            {['new', 'saved', 'archived'].includes(job.status) && (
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

const followUpOf = (sent: string | null) =>
    `a follow-up on their application, sent on ${sent} with no reply yet. `
    + 'Short: asks if there is any news and says they are still interested.';

const ROWS: Partial<Record<KitText, number>> = {
    cover: 12, pitch: 2, resume: 18, prep: 24
};

function TextBlock({ job, kind, hasAi, main = kind === 'cover' }: {
    job: Job;
    kind: KitText;
    hasAi: boolean;
    main?: boolean;
}) {
    const { t } = useTranslation();
    const draft = useDraft();
    const save = useSaveJob();
    const saved = job.kit?.[kind] ?? '';
    const [text, setText] = useState(saved);
    const title = t(`kit.texts.${kind}`);

    useEffect(() => {
        setText(saved);
    }, [saved]);

    return (
        <section
            id={kind === 'message' ? MESSAGE_ID : undefined}
            className="scroll-mt-4 space-y-2 py-3"
        >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-48 flex-1">
                    <h3 className="font-semibold">{title}</h3>
                    <p className="text-sm text-muted-foreground">{t(`kit.hints.${kind}`)}</p>
                </div>
                {text && <CopyButton text={text} about={title} />}
                {text && kind !== 'resume' && (
                    <TrainButton about={title} text={text} jobId={job.id} />
                )}
                {kind === 'message' && job.status === 'applied' && job.applied_on && (
                    <WriteButton
                        label={t('follow.write')}
                        about={title}
                        writing={draft.isPending && !!draft.variables.question}
                        disabled={!hasAi || draft.isPending}
                        onClick={() => draft.mutate({
                            id: job.id, kind, question: followUpOf(job.applied_on)
                        })}
                    />
                )}
                <WriteButton
                    label={t(text ? 'kit.again' : 'kit.write')}
                    about={title}
                    main={main && !text}
                    writing={draft.isPending && !draft.variables.question}
                    disabled={!hasAi || draft.isPending}
                    onClick={() => draft.mutate({ id: job.id, kind, question: '' })}
                />
            </div>
            {(text || saved) && (
                <>
                    <Textarea
                        rows={ROWS[kind] ?? 6}
                        value={text}
                        aria-label={title}
                        className="text-base leading-relaxed"
                        onChange={e => setText(e.target.value)}
                        onBlur={() => {
                            if (text !== saved) {
                                save.mutate({ id: job.id, kit: { [kind]: text } });
                            }
                        }}
                    />
                    <Size text={text} />
                    {kind !== 'prep' && <TellSummary text={text} />}
                </>
            )}
            <Points points={draft.data?.points} />
            <MissingFacts facts={draft.data?.missing} />
        </section>
    );
}

function QuestionBlock({ jobId, hasAi }: { jobId: string; hasAi: boolean }) {
    const { t } = useTranslation();
    const draft = useDraft();
    const keep = useSaveAnswer();
    const [question, setQuestion] = useState('');
    const [text, setText] = useState('');
    const [kept, setKept] = useState('');
    const isKept = kept === `${question}\n${text}`;

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        draft.mutate({ id: jobId, kind: 'answer', question }, {
            onSuccess: data => setText(data.text)
        });
    }

    function handleKeep() {
        keep.mutate({ question: question.trim(), answer: text.trim() }, {
            onSuccess: () => {
                setKept(`${question}\n${text}`);
                toast.success(t('kit.kept'));
            }
        });
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-3">
            <Field
                label={t('jobs.question')}
                value={question}
                maxLength={1000}
                onChange={e => setQuestion(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
                <WriteButton
                    submit
                    label={t(text ? 'kit.again' : 'kit.write')}
                    about={t('kit.question')}
                    writing={draft.isPending}
                    disabled={!hasAi || !question.trim()}
                />
                {text && <CopyButton text={text} about={t('jobs.draft')} />}
                {text && <TrainButton about={question} text={text} jobId={jobId} />}
                {text && (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title={t('kit.keepHint')}
                        disabled={keep.isPending || isKept || !question.trim()}
                        onClick={handleKeep}
                    >
                        {isKept ? <Check /> : <BookmarkPlus />}
                        {t(isKept ? 'kit.kept' : 'kit.keep')}
                    </Button>
                )}
            </div>
            {draft.data && (
                <>
                    <Textarea
                        rows={8}
                        value={text}
                        aria-label={t('jobs.draft')}
                        className="text-base leading-relaxed"
                        onChange={e => setText(e.target.value)}
                    />
                    <Size text={text} />
                    <TellSummary text={text} />
                </>
            )}
            <Points points={draft.data?.points} />
            <MissingFacts facts={draft.data?.missing} />
        </form>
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
            action={answers.length >= FILTER_FROM && (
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

function Size({ text }: { text: string }) {
    const { t } = useTranslation();
    return (
        <p className="text-xs tabular-nums text-muted-foreground">
            {t('kit.words', { count: words(text) })}
            {' · '}
            {t('kit.chars', { chars: formatNumber(text.length) })}
        </p>
    );
}

function CopyButton({ text, about, quiet = false }: {
    text: string;
    about: string;
    quiet?: boolean;
}) {
    const { t } = useTranslation();
    const copy = useCopy();
    return (
        <Button
            type="button"
            size="sm"
            variant={quiet ? 'ghost' : 'outline'}
            title={quiet ? t('jobs.copy') : undefined}
            aria-label={`${t('jobs.copy')}: ${about}`}
            onClick={() => void copy(text)}
        >
            <Copy />
            {!quiet && t('jobs.copy')}
        </Button>
    );
}

function WriteButton({
    label, about, main = false, submit = false, writing, disabled = false, onClick
}: {
    label: string;
    about: string;
    main?: boolean;
    submit?: boolean;
    writing: boolean;
    disabled?: boolean;
    onClick?: () => void;
}) {
    const { t } = useTranslation();
    const seconds = useSeconds(writing);

    return (
        <Button
            type={submit ? 'submit' : 'button'}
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

function Points({ points = [] }: { points?: string[] }) {
    const { t } = useTranslation();
    return points.length > 0 && (
        <div className="border-l-2 border-primary pl-3 text-sm">
            <p className="font-semibold">{t('kit.points')}</p>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">
                {points.map(point => <li key={point}>{point}</li>)}
            </ul>
        </div>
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
            <Link to="/profile" className="mt-1 inline-block text-primary hover:underline">
                {t('kit.missingFix')}
            </Link>
        </div>
    );
}
