import { useTranslation } from 'react-i18next';
import type { Job } from '@shared/jobs';
import { cn } from '@/lib/utils';

const COLORS = {
    go: 'bg-go/10 text-go',
    maybe: 'bg-maybe/10 text-maybe',
    no: 'bg-accent text-muted-foreground',
    none: 'text-no'
};

/**
 * The AI's 0 to 100 on a tint of its verdict, always as wide, so a
 * list lines up. A dash until it is scored.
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
                    'inline-block w-9 shrink-0 py-0.5 text-center text-xs tabular-nums text-no',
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
                'inline-block w-9 shrink-0 rounded-sm py-0.5 text-center font-semibold tabular-nums',
                COLORS[job.verdict ?? 'none'],
                className
            )}
        >
            {job.score ?? '–'}
        </span>
    );
}
