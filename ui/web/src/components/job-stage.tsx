import { Fragment } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ARCHIVED, REJECTED, STEPS, type Stage } from '@/lib/stages';
import { cn } from '@/lib/utils';
import type { Job, Status } from '@shared/jobs';

const CURRENT = {
    quiet: 'border-foreground/40 bg-accent text-foreground',
    action: 'border-primary bg-primary/10 text-primary',
    maybe: 'border-maybe bg-maybe/10 text-maybe',
    go: 'border-go bg-go/10 text-go',
    blocker: 'border-blocker bg-blocker/10 text-blocker'
};

export function JobStage({ job, onMove }: {
    job: Job;
    onMove: (job: Job, status: Status) => void;
}) {
    const { t } = useTranslation();
    const at = STEPS.findIndex(({ status }) => status === job.status);
    const move = (status: Status) => onMove(job, status);
    return (
        <div
            role="group"
            aria-label={t('jobs.status')}
            className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2"
        >
            <div className="flex flex-wrap items-center gap-1">
                {STEPS.map((stage, index) => (
                    <Fragment key={stage.status}>
                        {index > 0 && (
                            <ChevronRight
                                aria-hidden
                                className="h-4 w-4 shrink-0 text-muted-foreground"
                            />
                        )}
                        <StageButton
                            stage={stage}
                            current={index === at}
                            passed={index < at}
                            onMove={move}
                        />
                    </Fragment>
                ))}
            </div>
            <div className="flex items-center gap-1">
                {[REJECTED, ARCHIVED].map(stage => (
                    <StageButton
                        key={stage.status}
                        stage={stage}
                        current={stage.status === job.status}
                        onMove={move}
                    />
                ))}
            </div>
        </div>
    );
}

function StageButton({ stage, current, passed = false, onMove }: {
    stage: Stage;
    current: boolean;
    passed?: boolean;
    onMove: (status: Status) => void;
}) {
    const { t } = useTranslation();
    const Icon = passed ? Check : stage.icon;
    return (
        <button
            type="button"
            aria-pressed={current}
            onClick={() => onMove(stage.status)}
            className={cn(
                'inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-sm',
                current
                    ? cn('font-semibold', CURRENT[stage.tone])
                    : 'border-input hover:border-primary hover:bg-accent',
                !current && !passed && 'text-muted-foreground hover:text-foreground'
            )}
        >
            <Icon className="h-4 w-4" />
            {t(`status.${stage.status}`)}
        </button>
    );
}
