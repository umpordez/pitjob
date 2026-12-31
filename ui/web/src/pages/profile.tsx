import { useId, useState, type FormEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Cases } from '@/components/cases';
import { ProfileChips } from '@/components/chips';
import { Field } from '@/components/field';
import { Columns, PageHeader, Section } from '@/components/page';
import { VideoField, VoiceField } from '@/components/profile-voice';
import { ResumeImport } from '@/components/resume-import';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
    useGuessProfile, useProfile, useProfileValues, useSaveProfile
} from '@/hooks/use-profile';
import type { Profile } from '@shared/profile';

export default function ProfilePage() {
    const { t } = useTranslation();
    const { data: profile } = useProfile();
    return (
        <div className="space-y-4">
            <PageHeader title={t('profile.title')} />
            {profile ? <ProfileForm profile={profile} /> : <Skeleton className="h-96" />}
        </div>
    );
}

function ProfileForm({ profile }: { profile: Profile }) {
    const { t } = useTranslation();
    const save = useSaveProfile();
    const guess = useGuessProfile();
    const wantsId = useId();
    const [hadResume] = useState(() => !!profile.resume.trim());
    const { values, change } = useProfileValues(profile);

    function fillFromResume() {
        guess.mutate(values.resume, {
            onSuccess: ({ cases, answers: _answers, ...found }) => {
                change({ ...found, ...!values.cases.length && { cases } });
                toast.success(t('profile.guessed'));
            }
        });
    }

    function saveProfile(e: FormEvent) {
        e.preventDefault();
        const cases = values.cases.filter(one => one.title.trim());
        change({ cases });
        save.mutate({ ...values, cases }, {
            onSuccess: () => toast.success(t('profile.saved'))
        });
    }

    const resumeSection = (
        <Section
            title={t('profile.resume')}
            action={(
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={guess.isPending || !values.resume.trim()}
                    onClick={fillFromResume}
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
            onSubmit={saveProfile}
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
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                                label={t('profile.name')}
                                value={values.name}
                                onChange={e => change({ name: e.target.value })}
                            />
                            <Field
                                label={t('profile.location')}
                                placeholder={t('profile.locationHint')}
                                value={values.location}
                                onChange={e => change({ location: e.target.value })}
                            />
                        </div>
                        <Field
                            label={t('profile.headline')}
                            placeholder={t('profile.headlineHint')}
                            value={values.headline}
                            onChange={e => change({ headline: e.target.value })}
                        />
                        <VideoField
                            value={values.video}
                            onChange={video => change({ video })}
                        />
                        <ProfileChips
                            field="skills"
                            value={values.skills}
                            onChange={skills => change({ skills })}
                        />
                    </div>
                </Section>

                <Section title={t('profile.looking')}>
                    <div className="space-y-4">
                        <ProfileChips
                            field="titles"
                            value={values.titles}
                            onChange={titles => change({ titles })}
                        />
                        <ProfileChips
                            field="terms"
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
                    <VoiceField
                        value={values.voice}
                        onChange={voice => change({ voice })}
                    />
                </Section>
            </Columns>

            <div className="sticky bottom-0 border-t bg-background py-3">
                <Button type="submit" disabled={save.isPending}>
                    {t(save.isPending ? 'common.saving' : 'common.save')}
                </Button>
            </div>
        </form>
    );
}
