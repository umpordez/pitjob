import { useEffect, useRef, useState } from 'react';
import { Check, Radar, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Cases } from '@/components/cases';
import { ChipInput } from '@/components/chips';
import { isKeyed, KeyField, SearchKey, type Keys } from '@/components/ai-fields';
import { ModelPicker } from '@/components/model-picker';
import { Field } from '@/components/field';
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
        <div className="mx-auto max-w-3xl space-y-6">
            <div className="flex items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold">{t('welcome.title')}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{t('welcome.subtitle')}</p>
                </div>
                <button
                    type="button"
                    className="shrink-0 text-sm text-muted-foreground hover:underline"
                    onClick={() => {
                        localStorage.setItem(SKIP_KEY, '1');
                        navigate('/jobs');
                    }}
                >
                    {t('welcome.skip')}
                </button>
            </div>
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
    const [web, setWeb] = useState(true);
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
            // Only what is still empty: they may have typed meanwhile.
            onSuccess: ({ answers: found, ...fields }) => {
                setAnswers(found);
                setValues(current => ({
                    ...current,
                    ...Object.fromEntries(Object.entries(fields).filter(([field]) =>
                        !current[field as keyof ProfileInput].length))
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

    const at = STEPS.indexOf(step);
    return (
        <div className="space-y-6">
            <ol className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                {STEPS.map((name, index) => (
                    <li
                        key={name}
                        className={cn(
                            'flex items-center gap-2',
                            index === at ? 'font-semibold' : 'text-muted-foreground'
                        )}
                    >
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted text-xs">
                            {index < at ? <Check className="h-3 w-3" /> : index + 1}
                        </span>
                        {t(`welcome.steps.${name}`)}
                    </li>
                ))}
            </ol>

            <AiStep setup={setup} settings={settings} />

            {step === 'resume' && (
                <section className="space-y-3 rounded-md bg-card p-5">
                    <div>
                        <h2 className="font-semibold">{t('welcome.resume')}</h2>
                        <p className="text-sm text-muted-foreground">
                            {t(hasAi ? 'welcome.resumeHint' : 'welcome.resumeHintNoAi')}
                        </p>
                    </div>
                    <ResumeImport
                        onText={resume => {
                            change({ resume });
                            read(resume);
                        }}
                    />
                    <Label htmlFor="welcome-resume">{t('welcome.paste')}</Label>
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
                    <div className="flex items-center gap-3">
                        <Button disabled={!longEnough} onClick={() => read(values.resume)}>
                            {t('welcome.next')}
                        </Button>
                        <button
                            type="button"
                            className="text-sm text-muted-foreground hover:underline"
                            onClick={() => setStep('review')}
                        >
                            {t('welcome.noResume')}
                        </button>
                    </div>
                </section>
            )}

            {step === 'review' && (
                <section className="space-y-4 rounded-md bg-card p-5">
                    <div>
                        <h2 className="font-semibold">{t('welcome.review')}</h2>
                        <p
                            className={cn(
                                'text-xs text-muted-foreground',
                                guess.isPending && 'animate-pulse text-foreground'
                            )}
                        >
                            {t(guess.isPending
                                ? 'welcome.reading'
                                : guess.isError
                                    ? 'welcome.readFailed'
                                    : guess.isSuccess ? 'welcome.reviewHint' : 'welcome.byHand')}
                        </p>
                    </div>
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
                    {(['titles', 'skills', 'terms'] as const).map(field => (
                        <div key={field} className="space-y-2">
                            <p className="text-sm font-medium leading-none">
                                {t(`profile.${field}`)}
                            </p>
                            <ChipInput
                                value={values[field]}
                                onChange={chips => change({ [field]: chips })}
                                placeholder={t(`profile.${field}Hint`)}
                            />
                        </div>
                    ))}
                    {(['wants', 'avoid'] as const).map(field => (
                        <div key={field} className="space-y-2">
                            <Label htmlFor={`welcome-${field}`}>{t(`profile.${field}`)}</Label>
                            <p className="text-xs text-muted-foreground">
                                {t(`welcome.${field}Hint`)}
                            </p>
                            <Textarea
                                id={`welcome-${field}`}
                                rows={3}
                                value={values[field]}
                                onChange={e => change({ [field]: e.target.value })}
                            />
                        </div>
                    ))}
                    <Cases value={values.cases} onChange={cases => change({ cases })} />
                    {answers.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-sm font-medium leading-none">
                                {t('welcome.answers')}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                {t('welcome.answersHint')}
                            </p>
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
                    <div className="flex items-center gap-3">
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
                        <button
                            type="button"
                            className="text-sm text-muted-foreground hover:underline"
                            onClick={() => setStep('resume')}
                        >
                            {t('welcome.back')}
                        </button>
                    </div>
                </section>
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
                <p className="flex flex-wrap items-center gap-2 py-1 text-sm">
                    <Check className="h-4 w-4 text-go" />
                    <span>
                        {t('welcome.using', { provider: t(`providers.${settings.provider}`) })}
                        {settings.provider === setup.suggested && ` ${t('welcome.found')}`}
                    </span>
                    {!settings.can_search && (
                        <span className="text-xs text-muted-foreground">{t('welcome.noSearch')}</span>
                    )}
                    <button
                        type="button"
                        className="ml-auto text-primary hover:underline"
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
        <section className="space-y-3 rounded-md bg-card p-5">
            <div>
                <h2 className="font-semibold">{t('welcome.pickAi')}</h2>
                <p className="text-xs text-muted-foreground">{t('welcome.pickAiHint')}</p>
            </div>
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
        </section>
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
        <section className="space-y-4 rounded-md bg-card p-5">
            <div className="flex flex-wrap items-center gap-4">
                <div className="flex-1">
                    <h2 className={cn('font-semibold', running && !failed && 'animate-pulse')}>
                        {t(failed ? 'welcome.huntFailed' : 'welcome.hunting')}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        {failed
                            ? hunt?.error || start.error?.message || t('welcome.huntFailedBody')
                            : t(web ? 'welcome.huntingWeb' : 'welcome.huntingBody')}
                    </p>
                </div>
                <Button asChild size="sm" variant={failed ? 'default' : 'outline'}>
                    <Link to={failed ? '/hunt' : '/jobs'}>
                        {t(failed ? 'welcome.toHunt' : 'welcome.toJobs')}
                    </Link>
                </Button>
            </div>
            <div className="flex gap-8">
                {([
                    ['welcome.newJobs', jobs?.counts.new],
                    ['hunt.scored', hunt?.scored]
                ] as const).map(([label, count]) => (
                    <div key={label}>
                        <p className="text-xs text-muted-foreground">{t(label)}</p>
                        <p className="text-3xl font-semibold tabular-nums">{count ?? 0}</p>
                    </div>
                ))}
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
        </section>
    );
}
