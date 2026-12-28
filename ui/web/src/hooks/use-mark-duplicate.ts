import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useDuplicateJob, useSaveJob } from '@/hooks/use-jobs';
import type { Job } from '@shared/jobs';

type Mark = (job: Job, of: string, onMarked?: () => void) => void;

export function useMarkDuplicate(): Mark {
    const { t } = useTranslation();
    const mark = useDuplicateJob();
    const save = useSaveJob();

    return (job, of, onMarked) => {
        const { id, status, applied_on, follow_up_on } = job;
        mark.mutate({ id, of }, {
            onSuccess: () => {
                onMarked?.();
                toast(t('duplicate.marked', { title: job.title }), {
                    action: {
                        label: t('common.undo'),
                        onClick: () => save.mutate({ id, status, applied_on, follow_up_on })
                    }
                });
            }
        });
    };
}
