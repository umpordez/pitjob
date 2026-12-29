import { Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSaveJob } from '@/hooks/use-jobs';
import { cn } from '@/lib/utils';
import type { Job } from '@shared/jobs';

export function StarButton({ job, className }: { job: Job; className?: string }) {
    const { t } = useTranslation();
    const save = useSaveJob();
    return (
        <button
            type="button"
            title={t('jobs.favorite')}
            aria-label={t('jobs.favorite')}
            aria-pressed={job.favorite}
            onClick={() => save.mutate({ id: job.id, favorite: !job.favorite })}
            className={cn(
                'rounded-md p-1 hover:bg-accent',
                !job.favorite && 'text-muted-foreground',
                className
            )}
        >
            <Star className={cn('h-4 w-4', job.favorite && 'fill-maybe text-maybe')} />
        </button>
    );
}
