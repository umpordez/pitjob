import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Field } from '@/components/field';
import { Button } from '@/components/ui/button';
import {
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAddJobFromUrl, useSaveJob } from '@/hooks/use-jobs';
import type { Job } from '@shared/jobs';

// Mounts with its dialog, so it always starts clean.
export function AddJob({ onClose, onAdded }: {
    onClose: () => void;
    onAdded: (job: Job) => void;
}) {
    const { t } = useTranslation();
    const fromUrl = useAddJobFromUrl();
    const save = useSaveJob();
    const [byHand, setByHand] = useState(false);
    const [values, setValues] = useState({
        url: '', title: '', company: '', description: ''
    });
    const change = (changes: Partial<typeof values>) =>
        setValues(current => ({ ...current, ...changes }));
    const pending = fromUrl.isPending || save.isPending;

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const onSuccess = ({ job }: { job: Job }) => {
            toast.success(t('jobs.added'));
            onAdded(job);
        };
        if (byHand) {
            save.mutate(values, { onSuccess });
        } else {
            fromUrl.mutate(values.url, { onSuccess });
        }
    }

    return (
        <DialogContent className="max-w-md" aria-describedby={undefined}>
            <DialogHeader>
                <DialogTitle>{t('jobs.add')}</DialogTitle>
            </DialogHeader>
            <div className="flex gap-2">
                {[false, true].map(option => (
                    <Button
                        key={String(option)}
                        size="sm"
                        variant={option === byHand ? 'default' : 'outline'}
                        aria-pressed={option === byHand}
                        onClick={() => setByHand(option)}
                    >
                        {t(option ? 'jobs.byHand' : 'jobs.fromUrl')}
                    </Button>
                ))}
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
                {byHand && (
                    <>
                        <Field
                            label={t('jobs.jobTitle')}
                            value={values.title}
                            onChange={e => change({ title: e.target.value })}
                            maxLength={300}
                            required
                            autoFocus
                        />
                        <Field
                            label={t('jobs.company')}
                            value={values.company}
                            onChange={e => change({ company: e.target.value })}
                            maxLength={200}
                        />
                    </>
                )}
                <Field
                    label={t('jobs.url')}
                    type="url"
                    placeholder="https://"
                    value={values.url}
                    onChange={e => change({ url: e.target.value })}
                    required={!byHand}
                    autoFocus={!byHand}
                />
                {byHand ? (
                    <div className="space-y-2">
                        <Label htmlFor="add-description">{t('jobs.description')}</Label>
                        <Textarea
                            id="add-description"
                            rows={6}
                            value={values.description}
                            onChange={e => change({ description: e.target.value })}
                        />
                    </div>
                ) : (
                    <p className="text-xs text-muted-foreground">{t('jobs.fromUrlHint')}</p>
                )}
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose}>
                        {t('common.cancel')}
                    </Button>
                    <Button type="submit" disabled={pending}>
                        {t(pending
                            ? (byHand ? 'common.saving' : 'jobs.reading')
                            : 'jobs.add')}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
    );
}
