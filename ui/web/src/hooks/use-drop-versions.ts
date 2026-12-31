import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useSaveJob } from '@/hooks/use-jobs';
import type { Job } from '@shared/jobs';

export function useDropVersions() {
    const { t } = useTranslation();
    const save = useSaveJob();

    return async (versions: Job[]): Promise<void> => {
        for (const { id } of versions) {
            await save.mutateAsync({ id, status: 'archived' });
        }
        toast(t('jobs.versionsDropped', { count: versions.length }), {
            action: {
                label: t('common.undo'),
                onClick: () => versions.forEach(({ id, status }) =>
                    save.mutate({ id, status }))
            }
        });
    };
}
