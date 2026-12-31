import { useTranslation } from 'react-i18next';
import { Tag } from '@/components/page';
import { deadlineOf, whereOf } from '@/lib/facts';
import { formatDay } from '@/lib/utils';
import type { Job } from '@shared/jobs';

export function useFactsLine() {
    const { t } = useTranslation();
    return (job: Job): string => [
        whereOf(t, job),
        job.contract && t(`contracts.${job.contract}`)
    ].filter(Boolean).join(', ');
}

export function DeadlineTag({ job }: { job: Job }) {
    const { t } = useTranslation();
    const deadline = deadlineOf(job);
    return deadline && (
        <Tag tone={deadline.tone}>
            <span title={deadline.when}>
                {t(deadline.over ? 'deadline.over' : 'deadline.until', {
                    date: formatDay(deadline.day)
                })}
            </span>
        </Tag>
    );
}
