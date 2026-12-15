import { useId, useRef, useState, type ReactNode } from 'react';
import { FileUp, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChipInput } from '@/components/chips';
import { Field } from '@/components/field';
import { PageHeader } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useGuessProfile, useProfile, useSaveProfile } from '@/hooks/use-profile';
import { readResume } from '@/lib/read-file';
import type { Profile, ProfileInput } from '@shared/profile';

export default function ProfilePage() {
    const { t } = useTranslation();
    const { data: profile } = useProfile();
    return (
        <div className="mx-auto max-w-4xl space-y-6">
            <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />
            {profile ? <ProfileForm profile={profile} /> : <Skeleton className="h-96" />}
        </div>
    );
}

// Mounts once the profile is here, so the form starts with it.
function ProfileForm({ profile }: { profile: Profile }) {
    const { t } = useTranslation();
    const fileInput = useRef<HTMLInputElement>(null);
    const save = useSaveProfile();
    const guess = useGuessProfile();
    const [values, setValues] = useState<ProfileInput>(() => {
        const {
            name, headline, location, resume, wants, avoid, voice, titles, skills, terms
        } = profile;
        return {
            name, headline, location, resume, wants, avoid, voice, titles, skills, terms
        };
    });
    const change = (changes: Partial<ProfileInput>) =>
        setValues(current => ({ ...current, ...changes }));

    async function handleFile(file: File | undefined) {
        if (!file) {
            return;
        }
        try {
            change({ resume: await readResume(file) });
        } catch (err) {
            console.error('[profile] import failed', err);
            toast.error(t('profile.importFailed'));
        }
    }

    function handleGuess() {
        guess.mutate(values.resume, {
            onSuccess: found => {
                change(found);
                toast.success(t('profile.guessed'));
            }
        });
    }

    return (
        <form
            className="space-y-6"
            onSubmit={e => {
                e.preventDefault();
                save.mutate(values, {
                    onSuccess: () => toast.success(t('profile.saved'))
                });
            }}
        >
            <Area
                label={t('profile.resume')}
                hint={t('profile.resumeHint')}
                rows={14}
                value={values.resume}
                onChange={resume => change({ resume })}
            >
                <input
                    ref={fileInput}
                    type="file"
                    accept=".txt,.md,.pdf"
                    className="hidden"
                    onChange={e => {
                        void handleFile(e.target.files?.[0]);
                        // The same file can be picked again.
                        e.target.value = '';
                    }}
                />
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => fileInput.current?.click()}
                >
                    <FileUp />
                    {t('profile.import')}
                </Button>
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
            </Area>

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

            <div className="grid gap-4 sm:grid-cols-3">
                <Chips
                    label={t('profile.titles')}
                    hint={t('profile.titlesHint')}
                    value={values.titles}
                    onChange={titles => change({ titles })}
                />
                <Chips
                    label={t('profile.skills')}
                    hint={t('profile.skillsHint')}
                    value={values.skills}
                    onChange={skills => change({ skills })}
                />
                <Chips
                    label={t('profile.terms')}
                    hint={t('profile.termsHint')}
                    value={values.terms}
                    onChange={terms => change({ terms })}
                />
            </div>

            <Area
                label={t('profile.wants')}
                hint={t('profile.wantsHint')}
                value={values.wants}
                onChange={wants => change({ wants })}
            />
            <Area
                label={t('profile.avoid')}
                hint={t('profile.avoidHint')}
                value={values.avoid}
                onChange={avoid => change({ avoid })}
            />
            <Area
                label={t('profile.voice')}
                hint={t('profile.voiceHint')}
                value={values.voice}
                onChange={voice => change({ voice })}
            />

            <Button type="submit" disabled={save.isPending}>
                {t(save.isPending ? 'common.saving' : 'common.save')}
            </Button>
        </form>
    );
}

/** Label, one line saying what to write, a textarea, and its buttons. */
function Area({ label, hint, value, onChange, rows = 4, children }: {
    label: string;
    hint: string;
    value: string;
    onChange: (value: string) => void;
    rows?: number;
    children?: ReactNode;
}) {
    const id = useId();
    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1">
                    <Label htmlFor={id}>{label}</Label>
                    <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
                </div>
                {children}
            </div>
            <Textarea
                id={id}
                rows={rows}
                value={value}
                onChange={e => onChange(e.target.value)}
            />
        </div>
    );
}

function Chips({ label, hint, value, onChange }: {
    label: string;
    hint: string;
    value: string[];
    onChange: (value: string[]) => void;
}) {
    return (
        <div className="space-y-2">
            <p className="text-sm font-medium leading-none">{label}</p>
            <ChipInput value={value} onChange={onChange} placeholder={hint} />
        </div>
    );
}
