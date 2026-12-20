import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChipInput } from '@/components/chips';
import { Section } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useConfirm } from '@/hooks/use-confirm';
import { useDeleteJob, useSaveJob } from '@/hooks/use-jobs';
import { cn } from '@/lib/utils';
import { STATUSES, type Job, type Status } from '@shared/jobs';

const SELECT = 'h-9 rounded-md border border-input bg-transparent px-2 text-sm';

/** What the person keeps about this job: notes, tags, dates. */
export function NotesTab({ job, tagSuggestions, onClose }: {
    job: Job;
    tagSuggestions: string[];
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const save = useSaveJob();
    const remove = useDeleteJob();
    const [notes, setNotes] = useState(job.notes);

    async function handleDelete() {
        const ok = await confirm({
            title: t('jobs.deleteTitle'),
            description: t('jobs.deleteBody', { title: job.title }),
            confirmLabel: t('common.delete'),
            variant: 'destructive'
        });
        if (ok) {
            remove.mutate(job.id, {
                onSuccess: () => {
                    toast.success(t('jobs.deleted'));
                    onClose();
                }
            });
        }
    }

    return (
        <div className="max-w-4xl space-y-4">
            <Section title={t('jobs.notes')}>
                <Textarea
                    rows={6}
                    value={notes}
                    placeholder={t('jobs.notesHint')}
                    aria-label={t('jobs.notes')}
                    className="text-base leading-relaxed"
                    onChange={e => setNotes(e.target.value)}
                    onBlur={() => {
                        if (notes !== job.notes) {
                            save.mutate({ id: job.id, notes });
                        }
                    }}
                />
            </Section>

            <Section title={t('jobs.tags')}>
                <ChipInput
                    value={job.tags}
                    onChange={tags => save.mutate({ id: job.id, tags })}
                    placeholder={t('jobs.addTag')}
                    suggestions={tagSuggestions}
                />
            </Section>

            <Section title={t('jobs.tracking')}>
                <div className="flex flex-wrap items-end gap-4">
                    <label className="space-y-1 text-sm text-muted-foreground">
                        {t('jobs.status')}
                        <select
                            value={job.status}
                            onChange={e => save.mutate({
                                id: job.id, status: e.target.value as Status
                            })}
                            className={cn(SELECT, 'block text-foreground')}
                        >
                            {STATUSES.map(status => (
                                <option key={status} value={status}>{t(`status.${status}`)}</option>
                            ))}
                        </select>
                    </label>
                    {(['applied_on', 'follow_up_on'] as const).map(field => (
                        <label key={field} className="space-y-1 text-sm text-muted-foreground">
                            {t(`jobs.${field}`)}
                            <Input
                                type="date"
                                value={job[field]?.slice(0, 10) ?? ''}
                                onChange={e => save.mutate({
                                    id: job.id, [field]: e.target.value || null
                                })}
                                className="h-9 w-40 text-foreground"
                            />
                        </label>
                    ))}
                </div>
            </Section>

            <Button variant="ghost" size="sm" className="text-destructive" onClick={handleDelete}>
                <Trash2 />
                {t('jobs.deleteTitle')}
            </Button>
        </div>
    );
}
