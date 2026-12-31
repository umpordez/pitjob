import { useRef, useState } from 'react';
import { Check, Radar } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { PageHeader, Section } from '@/components/page';
import { PersonalFields } from '@/components/profile-voice';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAnswers, useSaveAnswer } from '@/hooks/use-answers';
import {
    useGuessProfile, useProfile, useProfileValues, useSaveProfile
} from '@/hooks/use-profile';
import { useSettings } from '@/hooks/use-settings';
import { SETUP_KEY, useSetup } from '@/hooks/use-setup';
import { invalidate } from '@/lib/query-client';
import { cn } from '@/lib/utils';
import { AiStep } from '@/welcome/ai-step';
import { FirstHunt } from '@/welcome/first-hunt';
import { hasEnoughText, ResumeStep } from '@/welcome/resume-step';
import { ReviewStep } from '@/welcome/review-step';
import type { AnswerInput } from '@shared/answers';
import type { Profile, ProfileInput } from '@shared/profile';
import type { Settings } from '@shared/settings';
import type { Setup } from '@shared/setup';

const SKIP_KEY = 'pitjob.welcomeDone';
const STEPS = ['ai', 'resume', 'review', 'personal', 'hunt'] as const;

type Step = typeof STEPS[number];

function markWelcomeDone(): void {
    localStorage.setItem(SKIP_KEY, '1');
}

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
        <div className="space-y-4">
            <PageHeader title={t('welcome.title')} subtitle={t('welcome.subtitle')}>
                <Button
                    size="sm"
                    variant="ghost"
                    className="-ml-3 text-muted-foreground"
                    onClick={() => {
                        markWelcomeDone();
                        void navigate('/jobs');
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

function Wizard({ setup, profile, settings }: {
    setup: Setup;
    profile: Profile;
    settings: Settings;
}) {
    const { t } = useTranslation();
    const guess = useGuessProfile();
    const save = useSaveProfile();
    const saveAnswer = useSaveAnswer();
    const { data: saved } = useAnswers();
    const [answers, setAnswers] = useState<AnswerInput[]>([]);
    const [step, setStep] = useState<Step>('resume');
    const [web, setWeb] = useState(false);
    const guessed = useRef<Partial<ProfileInput>>({});
    const { values, setValues, change } = useProfileValues(profile);

    const hasAi = settings.provider !== 'none';
    const canSearch = settings.can_search;

    function fillFromResume(resume: string) {
        setStep('review');
        if (!hasAi || !hasEnoughText(resume)) {
            return;
        }
        guess.mutate(resume, {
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

    async function saveAnswers() {
        const isNew = ({ question, answer }: AnswerInput) => question.trim() && answer.trim()
            && !saved?.some(one => one.question === question);
        try {
            for (const answer of answers.filter(isNew)) {
                await saveAnswer.mutateAsync(answer);
            }
        } catch (err) {
            console.error('[welcome] answers not saved', err);
            return;
        }
        markWelcomeDone();
        invalidate(SETUP_KEY);
        setStep('hunt');
    }

    function saveProfile() {
        const cases = values.cases.filter(one => one.title.trim());
        save.mutate({ ...values, cases }, { onSuccess: () => void saveAnswers() });
    }

    return (
        <div className="space-y-4">
            <Steps current={step} hasAi={hasAi} />
            <AiStep setup={setup} settings={settings} />

            {step === 'resume' && (
                <ResumeStep
                    resume={values.resume}
                    hasAi={hasAi}
                    onChange={resume => change({ resume })}
                    onRead={fillFromResume}
                    onSkip={() => setStep('review')}
                />
            )}

            {step === 'review' && (
                <ReviewStep
                    values={values}
                    answers={answers}
                    reading={guess.status}
                    onChange={change}
                    onAnswersChange={setAnswers}
                    onNext={() => setStep('personal')}
                    onBack={() => setStep('resume')}
                />
            )}

            {step === 'personal' && (
                <div className="space-y-4">
                    <Section title={t('welcome.personal')} subtitle={t('welcome.personalHint')}>
                        <PersonalFields value={values} onChange={change} />
                    </Section>
                    {canSearch && (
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
                    <div className="flex flex-wrap items-center gap-2 border-t py-3">
                        <Button
                            disabled={save.isPending || saveAnswer.isPending}
                            onClick={saveProfile}
                        >
                            <Radar />
                            {t(save.isPending ? 'common.saving' : 'welcome.start')}
                        </Button>
                        <Button
                            variant="ghost"
                            className="text-muted-foreground"
                            onClick={() => setStep('review')}
                        >
                            {t('welcome.backToReview')}
                        </Button>
                    </div>
                </div>
            )}

            {step === 'hunt' && <FirstHunt web={web && canSearch} score={hasAi} />}
        </div>
    );
}

function stepColors(isCurrent: boolean, isDone: boolean): string {
    if (isCurrent) {
        return 'bg-primary text-primary-foreground';
    }
    return isDone ? 'bg-go/10 text-go' : 'bg-accent';
}

function Steps({ current, hasAi }: { current: Step; hasAi: boolean }) {
    const { t } = useTranslation();
    const at = STEPS.indexOf(current);
    return (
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
                                stepColors(index === at, done)
                            )}
                        >
                            {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
                        </span>
                        {t(`welcome.steps.${name}`)}
                    </li>
                );
            })}
        </ol>
    );
}
