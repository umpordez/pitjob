import type { Job } from '@shared/jobs';
import { cn } from '@/lib/utils';

const COLORS = {
    go: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
    maybe: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
    no: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
    none: 'bg-muted text-muted-foreground'
};

/** The AI's 0 to 100, colored by its verdict. A dash until it is scored. */
export function ScoreBadge({ job, className }: {
    job: Pick<Job, 'score' | 'verdict'>;
    className?: string;
}) {
    return (
        <span
            className={cn(
                'inline-flex h-7 w-9 shrink-0 items-center justify-center rounded-md text-xs font-semibold tabular-nums',
                COLORS[job.verdict ?? 'none'],
                className
            )}
        >
            {job.score ?? '–'}
        </span>
    );
}
