import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/page';
import { ResumeImport } from '@/components/resume-import';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const MIN_RESUME_CHARS = 50;

export const hasEnoughText = (resume: string): boolean =>
    resume.trim().length >= MIN_RESUME_CHARS;

export function ResumeStep({ resume, hasAi, onChange, onRead, onSkip }: {
    resume: string;
    hasAi: boolean;
    onChange: (resume: string) => void;
    onRead: (resume: string) => void;
    onSkip: () => void;
}) {
    const { t } = useTranslation();
    const textarea = useRef<HTMLTextAreaElement>(null);
    return (
        <Section
            title={t('welcome.resume')}
            subtitle={t(hasAi ? 'welcome.resumeHint' : 'welcome.resumeHintNoAi')}
        >
            <ResumeImport
                onText={text => {
                    onChange(text);
                    onRead(text);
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
                value={resume}
                onChange={e => onChange(e.target.value)}
                onPaste={() => setTimeout(() => {
                    const pasted = textarea.current?.value ?? '';
                    if (hasEnoughText(pasted)) {
                        onRead(pasted);
                    }
                })}
            />
            <div className="flex flex-wrap items-center gap-2 pt-4">
                <Button disabled={!hasEnoughText(resume)} onClick={() => onRead(resume)}>
                    {t('welcome.next')}
                </Button>
                <Button
                    variant="ghost"
                    className="text-muted-foreground"
                    onClick={onSkip}
                >
                    {t('welcome.noResume')}
                </Button>
            </div>
        </Section>
    );
}
