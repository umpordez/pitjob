import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useSaveJob } from '@/hooks/use-jobs';
import type { Job, Status } from '@shared/jobs';

type Move = (job: Job, to: Status, onMoved?: () => void) => void;

export function useMoveJob(): Move {
    const { t } = useTranslation();
    const save = useSaveJob();

    return (job, to, onMoved) => {
        const { id, status: from, applied_on, follow_up_on } = job;
        if (from === to) {
            return;
        }
        save.mutate({ id, status: to }, {
            onSuccess: ({ versions = [] }) => {
                onMoved?.();
                toast(t('jobs.moved', { title: job.title, status: t(`status.${to}`) }), {
                    description: versions.length > 0
                        && t('jobs.versionsDropped', { count: versions.length }),
                    action: {
                        label: t('common.undo'),
                        onClick: () => {
                            save.mutate({ id, status: from, applied_on, follow_up_on });
                            versions.forEach(version =>
                                save.mutate({ id: version, status: 'new' }));
                        }
                    }
                });
            }
        });
    };
}
