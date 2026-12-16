import { useEffect, useRef, useState } from 'react';
import { Check, Radar, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Cases } from '@/components/cases';
import { ChipInput } from '@/components/chips';
import { isKeyed, KeyField, SearchKey, type Keys } from '@/components/ai-fields';
import { ModelPicker } from '@/components/model-picker';
import { Field } from '@/components/field';
import { PageHeader, Section, Stat } from '@/components/page';
import { ResumeImport } from '@/components/resume-import';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAnswers, useSaveAnswer } from '@/hooks/use-answers';
import { useHunt, useHunts, useStartHunt } from '@/hooks/use-hunts';
import { useJobs } from '@/hooks/use-jobs';
import { useGuessProfile, useProfile, useSaveProfile } from '@/hooks/use-profile';
import { useSaveSettings, useSettings } from '@/hooks/use-settings';
import { SETUP_KEY, useSetup } from '@/hooks/use-setup';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import { cn } from '@/lib/utils';
import type { JobPage } from '@shared/jobs';
import type { AnswerInput } from '@shared/answers';
import type { Profile, ProfileInput } from '@shared/profile';
import { PROVIDERS, type Provider, type Settings } from '@shared/settings';
import type { Setup } from '@shared/setup';

const SKIP_KEY = 'pitjob.welcomeDone';
// The server takes a resume from this size on.
const MIN_RESUME = 50;
const STEPS = ['ai', 'resume', 'review', 'hunt'] as const;

type Step = typeof STEPS[number];

/** Skipped or finished on this browser: the app stops sending people here. */
export function hasSkippedWelcome(): boolean {
    return localStorage.getItem(SKIP_KEY) === '1';
}

export default function WelcomePage() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { data: setup } = useSetup();
    const { data: profile } = useProfile();
    const { data: settings } = useSettings();

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader title={t('welcome.title')} subtitle={t('welcome.subtitle')}>
                <Button
                    size="sm"
                    variant="ghost"
                    className="-ml-3 text-muted-foreground"
                    onClick={() => {
                        localStorage.setItem(SKIP_KEY, '1');
                        navigate('/jobs');
                    }}
                >
                    {t('welcome.skip')}
                </Button>
            </PageHeader>
            {setup && profile && settings
                ? <Wizard setup={setup} profile={profile} settings={settings} />
                : <Skeleton className="h-96" />}
        </div>
    );
}

// Mounts once everything is here, so the form starts with what is saved.
function Wizard({ setup, profile, settings }: {
    setup: Setup;
    profile: Profile;
    settings: Settings;
}) {
    const { t } = useTranslation();
    const textarea = useRef<HTMLTextAreaElement>(null);
    const guess = useGuessProfile();
    const save = useSaveProfile();
    const saveAnswer = useSaveAnswer();
    const { data: saved } = useAnswers();
    const [answers, setAnswers] = useState<AnswerInput[]>([]);
    const [step, setStep] = useState<Step>('resume');
    // Up to an hour: the first search is better short.
    const [web, setWeb] = useState(false);
    // What the AI filled in, to tell it from what was typed.
    const guessed = useRef<Partial<ProfileInput>>({});
    const [values, setValues] = useState<ProfileInput>(() => {
        const {
            name, headline, location, resume, wants, avoid, voice, titles, skills, terms,
            cases
        } = profile;
        return {
            name, headline, location, resume, wants, avoid, voice, titles, skills, terms,
            cases
        };
    });
    const change = (changes: Partial<ProfileInput>) =>
        setValues(current => ({ ...current, ...changes }));

    const hasAi = settings.provider !== 'none';
    const searches = settings.can_search;
    const longEnough = values.resume.trim().length >= MIN_RESUME;

    /** Straight to the review: the fields fill in when the AI answers. */
    function read(resume: string) {
        setStep('review');
        if (!hasAi || resume.trim().length < MIN_RESUME) {
            return;
        }
        guess.mutate(resume, {
            // What they typed stays. What came from another resume does not.
            onSuccess: ({ answers: found, ...fields }) => {
                const before = guessed.current;
                guessed.current = fields;
                setAnswers(found);
                setValues(current => ({
                    ...current,
                    ...Object.fromEntries(Object.entries(fields).filter(([name]) => {
                        const field = name as keyof ProfileInput;
                        return !current[field].length || current[field] === before[field];
                    }))
                }));
            }
        });
    }

    function handleSave() {
        // A case with no title is a row that was added and left.
        const cases = values.cases.filter(one => one.title.trim());
        save.mutate({ ...values, cases }, {
            onSuccess: async () => {
                for (const answer of answers) {
                    // Someone who comes back here has some already.
                    const has = saved?.some(one => one.question === answer.question);
                    if (!has && answer.question.trim() && answer.answer.trim()) {
                        await saveAnswer.mutateAsync(answer);
                    }
                }
                // From here on the app is set up: no more sending back.
                localStorage.setItem(SKIP_KEY, '1');
                invalidate(SETUP_KEY);
                setStep('hunt');
            }
        });
    }

    const chips = (field: 'titles' | 'skills' | 'terms') => (
        <div className="space-y-1.5">
            <p className="text-sm font-medium">{t(`profile.${field}`)}</p>
            <ChipInput
                value={values[field]}
                onChange={found => change({ [field]: found })}
                placeholder={t(`profile.${field}Hint`)}
            />
        </div>
    );

    const at = STEPS.indexOf(step);
    return (
        <div className="space-y-4">
            <ol className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                {STEPS.map((name, index) => {
                    const done = name === 'ai' ? hasAi : index < at;
                    return (
                        <li
                            key={name}
                            aria-current={index === at ? 'step' : undefined}
                            className={cn(
                                'flex items-center gap-2',
                                index === at ? 'font-semibold' : 'text-muted-foreground'
                            )}
                        >
                            <span
                                className={cn(
                                    'flex h-6 w-6 items-center justify-center rounded-full text-xs',
                                    index === at
                                        ? 'bg-primary text-primary-foreground'
                                        : done ? 'bg-go/10 text-go' : 'bg-accent'
                                )}
                            >
                                {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
                            </span>
                            {t(`welcome.steps.${name}`)}
                        </li>
                    );
                })}
            </ol>

            <AiStep setup={setup} settings={settings} />

            {step === 'resume' && (
                <Section
                    title={t('welcome.resume')}
                    subtitle={t(hasAi ? 'welcome.resumeHint' : 'welcome.resumeHintNoAi')}
                >
                    <ResumeImport
                        onText={resume => {
                            change({ resume });
                            read(resume);
                        }}
                    />
                    <Label htmlFor="welcome-resume" className="block pb-1.5 pt-5">
                        {t('welcome.paste')}
                    </Label>
                    <Textarea
                        id="welcome-resume"
                        ref={textarea}
                        rows={10}
                        placeholder={t('welcome.resumePlaceholder')}
                        value={values.resume}
                        onChange={e => change({ resume: e.target.value })}
                        // A pasted resume is whole: no need to wait for a click.
                        onPaste={() => setTimeout(() => {
                            const pasted = textarea.current?.value ?? '';
                            if (pasted.trim().length >= MIN_RESUME) {
                                read(pasted);
                            }
                        })}
                    />
                    <div className="flex flex-wrap items-center gap-2 pt-4">
                        <Button disabled={!longEnough} onClick={() => read(values.resume)}>
                            {t('welcome.next')}
                        </Button>
                        <Button
                            variant="ghost"
                            className="text-muted-foreground"
                            onClick={() => setStep('review')}
                        >
                            {t('welcome.noResume')}
                        </Button>
                    </div>
                </Section>
            )}

            {step === 'review' && (
                <div className="space-y-4">
                    <Section
                        title={t('welcome.review')}
                        subtitle={(
                            <span
                                className={cn(guess.isPending && 'animate-pulse text-foreground')}
                            >
                                {t(guess.isPending
                                    ? 'welcome.reading'
                                    : guess.isError
                                        ? 'welcome.readFailed'
                                        : guess.isSuccess
                                            ? 'welcome.reviewHint'
                                            : 'welcome.byHand')}
                            </span>
                        )}
                    >
                        <div className="space-y-4">
                            <div className="grid gap-4 sm:grid-cols-3">
                                <Field
                                    label={t('profile.name')}
                                    value={values.name}
                                    onChange={e => change({ name: e.target.value })}
                                />
                                <Field
                                    label={t('profile.headline')}
                                    placeholder={t('profile.headlineHint')}
                                    value={values.headline}
                                    onChange={e => change({ headline: e.target.value })}
                                />
                                <Field
                                    label={t('profile.location')}
                                    placeholder={t('profile.locationHint')}
                                    value={values.location}
                                    onChange={e => change({ location: e.target.value })}
                                />
                            </div>
                            {chips('skills')}
                        </div>
                    </Section>
                    <Section title={t('profile.looking')}>
                        <div className="space-y-4">
                            {chips('titles')}
                            {chips('terms')}
                            <div>
                                <Label htmlFor="welcome-wants">{t('profile.wants')}</Label>
                                <p className="pb-1.5 text-xs text-muted-foreground">
                                    {t('welcome.wantsHint')}
                                </p>
                                <Textarea
                                    id="welcome-wants"
                                    rows={3}
                                    value={values.wants}
                                    onChange={e => change({ wants: e.target.value })}
                                />
                            </div>
                        </div>
                    </Section>
                    <Section title={t('profile.avoid')} subtitle={t('welcome.avoidHint')}>
                        <Textarea
                            rows={3}
                            aria-label={t('profile.avoid')}
                            value={values.avoid}
                            onChange={e => change({ avoid: e.target.value })}
                        />
                    </Section>
                    <Cases value={values.cases} onChange={cases => change({ cases })} />
                    {answers.length > 0 && (
                        <Section title={t('welcome.answers')} subtitle={t('welcome.answersHint')}>
                            <div className="space-y-2">
                                {answers.map((one, index) => (
                                    <div key={one.question} className="flex items-center gap-2">
                                        <label className="grid flex-1 items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-2">
                                            {one.question}
                                            <Input
                                                value={one.answer}
                                                onChange={e => setAnswers(answers.map((other, at) =>
                                                    at === index
                                                        ? { ...other, answer: e.target.value }
                                                        : other))}
                                            />
                                        </label>
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="ghost"
                                            aria-label={t('profile.caseRemove')}
                                            onClick={() => setAnswers(
                                                answers.filter((_, at) => at !== index)
                                            )}
                                        >
                                            <Trash2 />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </Section>
                    )}
                    {searches && (
                        <label className="flex items-start gap-3 text-sm">
                            <input
                                type="checkbox"
                                className="mt-1"
                                checked={web}
                                onChange={e => setWeb(e.target.checked)}
                            />
                            <span>
                                <span className="font-medium">{t('welcome.web')}</span>
                                <span className="block text-xs text-muted-foreground">
                                    {t('welcome.webHint')}
                                </span>
                            </span>
                        </label>
                    )}
                    {/* The form is long: the next step stays in reach. */}
                    <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t bg-background py-3">
                        <Button
                            disabled={
                                save.isPending || saveAnswer.isPending || guess.isPending
                                || !(longEnough || (values.titles.length && values.skills.length))
                            }
                            onClick={handleSave}
                        >
                            <Radar />
                            {t(save.isPending ? 'common.saving' : 'welcome.start')}
                        </Button>
                        <Button
                            variant="ghost"
                            className="text-muted-foreground"
                            onClick={() => setStep('resume')}
                        >
                            {t('welcome.back')}
                        </Button>
                    </div>
                </div>
            )}

            {step === 'hunt' && <FirstHunt web={web && searches} score={hasAi} />}
        </div>
    );
}

/** One line when an AI was found; the choice only when there is none. */
function AiStep({ setup, settings }: { setup: Setup; settings: Settings }) {
    const { t } = useTranslation();
    const save = useSaveSettings();
    const picked = useRef(false);
    const [changing, setChanging] = useState(false);
    const [provider, setProvider] = useState<Provider>(settings.provider);
    const [keys, setKeys] = useState<Keys>({});
    const [url, setUrl] = useState(settings.custom_url);
    const [model, setModel] = useState(settings.model);

    // Nothing picked yet and one was found: it is picked without a click.
    const auto = settings.provider === 'none' && setup.suggested !== 'none';
    useEffect(() => {
        if (auto && !picked.current) {
            picked.current = true;
            save.mutate({ provider: setup.suggested }, {
                onSuccess: () => invalidate(SETUP_KEY)
            });
        }
    });

    if (auto) {
        return <Skeleton className="h-12" />;
    }
    if (settings.provider !== 'none' && !changing) {
        return (
            <div className="space-y-2">
                <p className="flex items-start gap-2 py-1 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-go" />
                    <span className="min-w-0 flex-1">
                        {t('welcome.using', { provider: t(`providers.${settings.provider}`) })}
                        {!settings.can_search && (
                            <span className="block text-xs text-muted-foreground">
                                {t('welcome.noSearch')}
                            </span>
                        )}
                    </span>
                    <button
                        type="button"
                        className="shrink-0 text-primary hover:underline"
                        onClick={() => setChanging(true)}
                    >
                        {t('welcome.change')}
                    </button>
                </p>
                {!settings.can_search && <SearchKey settings={settings} />}
            </div>
        );
    }

    const typed = isKeyed(provider) ? keys[`${provider}_key`]?.trim() : '';
    // A server of your own may take no key, but it needs an address.
    const incomplete = provider === 'custom'
        ? !url.trim() || !model.trim()
        : isKeyed(provider) && !settings.has_key[provider] && !typed;
    return (
        <Section title={t('welcome.pickAi')} subtitle={t('welcome.pickAiHint')}>
            <div className="space-y-3">
                {PROVIDERS.filter(option => option !== 'none').map(option => {
                    const missing = option === 'claudeCode' && !setup.found.claude_code;
                    return (
                        <label key={option} className="flex items-start gap-3 text-sm">
                            <input
                                type="radio"
                                name="welcome-provider"
                                className="mt-1"
                                checked={provider === option}
                                disabled={missing}
                                onChange={() => {
                                    setProvider(option);
                                    setModel('');
                                }}
                            />
                            <span>
                                <span className="font-medium">{t(`providers.${option}`)}</span>
                                <span className="block text-xs text-muted-foreground">
                                    {t(missing
                                        ? 'providerHints.claudeCodeMissing'
                                        : `providerHints.${option}`)}
                                </span>
                            </span>
                        </label>
                    );
                })}
                {provider === 'custom' && (
                    <Field
                        label={t('settings.customUrl')}
                        type="url"
                        placeholder="http://localhost:11434/v1"
                        value={url}
                        onChange={e => setUrl(e.target.value)}
                    />
                )}
                {isKeyed(provider) && (
                    <KeyField
                        provider={provider}
                        settings={settings}
                        keys={keys}
                        onChange={setKeys}
                    />
                )}
                {provider === 'custom' && (
                    <Field
                        label={t('settings.model')}
                        placeholder={t('settings.modelCustom')}
                        value={model}
                        onChange={e => setModel(e.target.value)}
                    />
                )}
                {provider === 'claudeCode' && (
                    <ModelPicker provider={provider} value={model} onChange={setModel} />
                )}
                <div className="flex items-center gap-3">
                    <Button
                        size="sm"
                        disabled={save.isPending || provider === 'none' || incomplete}
                        onClick={() => save.mutate({
                            provider,
                            model: model.trim(),
                            ...provider === 'custom' && { custom_url: url.trim() },
                            ...typed && { [`${provider}_key`]: typed }
                        }, {
                            onSuccess: () => {
                                invalidate(SETUP_KEY);
                                setKeys({});
                                setChanging(false);
                            }
                        })}
                    >
                        {t(save.isPending ? 'common.saving' : 'welcome.useThis')}
                    </Button>
                    <p className="text-xs text-muted-foreground">{t('welcome.noAi')}</p>
                </div>
            </div>
        </Section>
    );
}

/** Starts on its own, shows what it is doing, and ends on the best job. */
function FirstHunt({ web, score }: { web: boolean; score: boolean }) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const start = useStartHunt();
    const started = useRef(false);
    const { data: hunts } = useHunts();
    const [id, setId] = useState<string>();
    // "busy": one was running already, and it is as good as ours.
    const huntId = id ?? (start.isError ? hunts?.rows[0]?.id : undefined);
    const { data: hunt } = useHunt(huntId);
    const running = !hunt || hunt.status === 'running';
    const { data: jobs } = useJobs(
        { status: 'new', sort: 'score', page: 1, limit: 1 }, running
    );

    useEffect(() => {
        if (!started.current) {
            started.current = true;
            start.mutate({ sources: true, web, score }, {
                onSuccess: found => setId(found.hunt.id),
                // Shown on the page, with what to do.
                onError: () => undefined
            });
        }
    });

    const status = hunt?.status;
    useEffect(() => {
        if (status !== 'done') {
            return;
        }
        invalidate(['jobs'], ['hunts'], SETUP_KEY);
        void fetchApi<JobPage>('jobs', {
            status: 'new', sort: 'score', page: 1, limit: 1
        }).then(
            ({ rows }) => navigate(rows[0] ? `/jobs?job=${rows[0].id}` : '/jobs'),
            () => navigate('/jobs')
        );
    }, [status, navigate]);

    const failed = (start.isError && !huntId) || status === 'failed' || status === 'stopped';
    return (
        <Section
            title={(
                <span className={cn(running && !failed && 'animate-pulse')}>
                    {t(failed ? 'welcome.huntFailed' : 'welcome.hunting')}
                </span>
            )}
            subtitle={failed
                ? hunt?.error || start.error?.message || t('welcome.huntFailedBody')
                : t(web ? 'welcome.huntingWeb' : 'welcome.huntingBody')}
            action={(
                <Button asChild size="sm" variant={failed ? 'default' : 'outline'}>
                    <Link to={failed ? '/hunt' : '/jobs'}>
                        {t(failed ? 'welcome.toHunt' : 'welcome.toJobs')}
                    </Link>
                </Button>
            )}
        >
            <div className="flex gap-8 pb-4">
                <Stat label={t('welcome.newJobs')} value={jobs?.counts.new ?? 0} />
                <Stat label={t('hunt.scored')} value={hunt?.scored ?? 0} />
            </div>
            <ol className="max-h-64 space-y-1 overflow-y-auto text-sm">
                {[...hunt?.log ?? []].reverse().map((line, index) => (
                    <li
                        key={(hunt?.log.length ?? 0) - index}
                        className={cn(
                            'whitespace-pre-wrap break-words',
                            line.level === 'error' ? 'text-destructive' : 'text-muted-foreground'
                        )}
                    >
                        {line.text}
                    </li>
                ))}
            </ol>
        </Section>
    );
}
