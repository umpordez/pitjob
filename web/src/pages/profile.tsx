import { useId, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Cases } from '@/components/cases';
import { ChipInput } from '@/components/chips';
import { Field } from '@/components/field';
import { Columns, PageHeader, Section } from '@/components/page';
import { ResumeImport } from '@/components/resume-import';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useGuessProfile, useProfile, useSaveProfile } from '@/hooks/use-profile';
import type { Profile, ProfileInput } from '@shared/profile';

export default function ProfilePage() {
    const { t } = useTranslation();
    const { data: profile } = useProfile();
    return (
        <div className="space-y-4">
            <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />
            {profile ? <ProfileForm profile={profile} /> : <Skeleton className="h-96" />}
        </div>
    );
}

// Mounts once the profile is here, so the form starts with it.
function ProfileForm({ profile }: { profile: Profile }) {
    const { t } = useTranslation();
    const save = useSaveProfile();
    const guess = useGuessProfile();
    const wantsId = useId();
    // An empty profile starts from the resume; later it is the last thing
    // to change. Read once, so saving does not move it.
    const [hadResume] = useState(() => !!profile.resume.trim());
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

    function handleGuess() {
        guess.mutate(values.resume, {
            onSuccess: ({ cases, answers: _answers, ...found }) => {
                // The ones written by hand are better than a guess.
                change({ ...found, ...!values.cases.length && { cases } });
                toast.success(t('profile.guessed'));
            }
        });
    }

    const resumeSection = (
        <Section
            title={t('profile.resume')}
            subtitle={t('profile.resumeHint')}
            action={(
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={guess.isPending || !values.resume.trim()}
                    onClick={handleGuess}
                >
                    <Sparkles />
                    {t(guess.isPending ? 'profile.guessing' : 'profile.guess')}
                </Button>
            )}
        >
            <div className="space-y-4">
                <ResumeImport onText={resume => change({ resume })} />
                <Textarea
                    rows={14}
                    aria-label={t('profile.resume')}
                    value={values.resume}
                    onChange={e => change({ resume: e.target.value })}
                />
            </div>
        </Section>
    );

    return (
        <form
            className="space-y-4"
            onSubmit={e => {
                e.preventDefault();
                // A case with no title is a row that was added and left.
                const cases = values.cases.filter(one => one.title.trim());
                change({ cases });
                save.mutate({ ...values, cases }, {
                    onSuccess: () => toast.success(t('profile.saved'))
                });
            }}
        >
            {!hadResume && resumeSection}

            <Columns
                side={(
                    <>
                        <Cases value={values.cases} onChange={cases => change({ cases })} />
                        {hadResume && resumeSection}
                    </>
                )}
            >
                <Section title={t('profile.about')}>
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
                        <Chips
                            label={t('profile.skills')}
                            hint={t('profile.skillsHint')}
                            value={values.skills}
                            onChange={skills => change({ skills })}
                        />
                    </div>
                </Section>

                <Section title={t('profile.looking')} subtitle={t('profile.lookingHint')}>
                    <div className="space-y-4">
                        <Chips
                            label={t('profile.titles')}
                            hint={t('profile.titlesHint')}
                            value={values.titles}
                            onChange={titles => change({ titles })}
                        />
                        <Chips
                            label={t('profile.terms')}
                            hint={t('profile.termsHint')}
                            value={values.terms}
                            onChange={terms => change({ terms })}
                        />
                        <div>
                            <Label htmlFor={wantsId}>{t('profile.wants')}</Label>
                            <p className="pb-1.5 text-xs text-muted-foreground">
                                {t('profile.wantsHint')}
                            </p>
                            <Textarea
                                id={wantsId}
                                rows={4}
                                value={values.wants}
                                onChange={e => change({ wants: e.target.value })}
                            />
                        </div>
                    </div>
                </Section>

                <Section title={t('profile.avoid')} subtitle={t('profile.avoidHint')}>
                    <Textarea
                        rows={4}
                        aria-label={t('profile.avoid')}
                        value={values.avoid}
                        onChange={e => change({ avoid: e.target.value })}
                    />
                </Section>

                <Section title={t('profile.voice')} subtitle={t('profile.voiceHint')}>
                    <Textarea
                        rows={4}
                        aria-label={t('profile.voice')}
                        value={values.voice}
                        onChange={e => change({ voice: e.target.value })}
                    />
                </Section>
            </Columns>

            {/* The form is long: saving stays in reach. */}
            <div className="sticky bottom-0 border-t bg-background py-3">
                <Button type="submit" disabled={save.isPending}>
                    {t(save.isPending ? 'common.saving' : 'common.save')}
                </Button>
            </div>
        </form>
    );
}

function Chips({ label, hint, value, onChange }: {
    label: string;
    hint: string;
    value: string[];
    onChange: (value: string[]) => void;
}) {
    return (
        <div className="space-y-1.5">
            <p className="text-sm font-medium">{label}</p>
            <ChipInput value={value} onChange={onChange} placeholder={hint} />
        </div>
    );
}
