import { useTranslation } from 'react-i18next';
import type { Job } from '@shared/jobs';
import { cn } from '@/lib/utils';

const COLORS = {
    go: 'text-go',
    maybe: 'text-maybe',
    no: 'text-no',
    none: 'text-no'
};

/**
 * The AI's 0 to 100 as a plain number in a fixed column, colored by
 * its verdict. A dash until it is scored.
 */
export function ScoreBadge({ job, className }: {
    job: Pick<Job, 'score' | 'verdict'> & Partial<Pick<Job, 'match'>>;
    className?: string;
}) {
    const { t } = useTranslation();
    // Not read by the AI yet: how much it looks like the profile.
    if (job.score === null && typeof job.match === 'number') {
        return (
            <span
                title={t('jobs.matchHint')}
                className={cn(
                    'inline-block w-7 shrink-0 text-right text-xs tabular-nums text-no',
                    className
                )}
            >
                {`~${job.match}`}
            </span>
        );
    }
    return (
        <span
            className={cn(
                'inline-block w-7 shrink-0 text-right font-semibold tabular-nums',
                COLORS[job.verdict ?? 'none'],
                className
            )}
        >
            {job.score ?? '–'}
        </span>
    );
}
