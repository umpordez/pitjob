import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Cases } from '@/components/cases';
import { ProfileChips } from '@/components/chips';
import { Field } from '@/components/field';
import { Section } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { hasEnoughText } from '@/welcome/resume-step';
import type { AnswerInput } from '@shared/answers';
import type { ProfileInput } from '@shared/profile';

const READING_TEXTS = {
    idle: 'welcome.byHand',
    pending: 'welcome.reading',
    error: 'welcome.readFailed',
    success: 'welcome.reviewHint'
} as const;

export function ReviewStep({
    values, answers, reading, onChange, onAnswersChange, onNext, onBack
}: {
    values: ProfileInput;
    answers: AnswerInput[];
    reading: keyof typeof READING_TEXTS;
    onChange: (changes: Partial<ProfileInput>) => void;
    onAnswersChange: (answers: AnswerInput[]) => void;
    onNext: () => void;
    onBack: () => void;
}) {
    const { t } = useTranslation();
    const isReading = reading === 'pending';
    const hasEnough = hasEnoughText(values.resume)
        || (values.titles.length > 0 && values.skills.length > 0);
    return (
        <div className="space-y-4">
            <Section
                title={t('welcome.review')}
                subtitle={(
                    <span className={cn(isReading && 'animate-pulse text-foreground')}>
                        {t(READING_TEXTS[reading])}
                    </span>
                )}
            >
                <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-3">
                        <Field
                            label={t('profile.name')}
                            value={values.name}
                            onChange={e => onChange({ name: e.target.value })}
                        />
                        <Field
                            label={t('profile.headline')}
                            placeholder={t('profile.headlineHint')}
                            value={values.headline}
                            onChange={e => onChange({ headline: e.target.value })}
                        />
                        <Field
                            label={t('profile.location')}
                            placeholder={t('profile.locationHint')}
                            value={values.location}
                            onChange={e => onChange({ location: e.target.value })}
                        />
                    </div>
                    <ProfileChips
                        field="skills"
                        value={values.skills}
                        onChange={skills => onChange({ skills })}
                    />
                </div>
            </Section>
            <Section title={t('profile.looking')}>
                <div className="space-y-4">
                    <ProfileChips
                        field="titles"
                        value={values.titles}
                        onChange={titles => onChange({ titles })}
                    />
                    <ProfileChips
                        field="terms"
                        value={values.terms}
                        onChange={terms => onChange({ terms })}
                    />
                    <div>
                        <Label htmlFor="welcome-wants">{t('profile.wants')}</Label>
                        <p className="pb-1.5 text-xs text-muted-foreground">
                            {t('welcome.wantsHint')}
                        </p>
                        <Textarea
                            id="welcome-wants"
                            rows={3}
                            value={values.wants}
                            onChange={e => onChange({ wants: e.target.value })}
                        />
                    </div>
                </div>
            </Section>
            <Section title={t('profile.avoid')}>
                <Textarea
                    rows={3}
                    aria-label={t('profile.avoid')}
                    value={values.avoid}
                    onChange={e => onChange({ avoid: e.target.value })}
                />
            </Section>
            <Cases value={values.cases} onChange={cases => onChange({ cases })} />
            {answers.length > 0 && <AnswersFound answers={answers} onChange={onAnswersChange} />}
            <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t bg-background py-3">
                <Button disabled={isReading || !hasEnough} onClick={onNext}>
                    {t('welcome.next')}
                </Button>
                <Button variant="ghost" className="text-muted-foreground" onClick={onBack}>
                    {t('welcome.back')}
                </Button>
            </div>
        </div>
    );
}

function AnswersFound({ answers, onChange }: {
    answers: AnswerInput[];
    onChange: (answers: AnswerInput[]) => void;
}) {
    const { t } = useTranslation();
    return (
        <Section title={t('welcome.answers')}>
            <div className="space-y-2">
                {answers.map((one, index) => (
                    <div key={one.question} className="flex items-center gap-2">
                        <label className="grid flex-1 items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-2">
                            {one.question}
                            <Input
                                value={one.answer}
                                onChange={e => onChange(answers.map((other, at) =>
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
                            onClick={() => onChange(
                                answers.filter((_, at) => at !== index)
                            )}
                        >
                            <Trash2 />
                        </Button>
                    </div>
                ))}
            </div>
        </Section>
    );
}
