import { Ban, LoaderCircle, RotateCcw, Sparkles, ThumbsUp, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Panel, Points } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useIsScoring, useScoreJob } from '@/hooks/use-jobs';
import { useNow } from '@/hooks/use-now';
import { cn, formatAgo } from '@/lib/utils';
import type { Job } from '@shared/jobs';

const VERDICT_COLORS = {
    go: 'bg-go/10 text-go',
    maybe: 'bg-maybe/10 text-maybe',
    no: 'bg-accent text-muted-foreground'
};

export function ScoreTile({ job }: { job: Job }) {
    const { t } = useTranslation();
    return (
        <p
            className={cn(
                'shrink-0 rounded-lg px-3 py-2 text-center leading-tight',
                VERDICT_COLORS[job.verdict ?? 'no']
            )}
        >
            <span className="block text-2xl font-semibold tabular-nums">
                {job.score ?? '-'}
            </span>
            <span className="text-sm font-medium">
                {job.verdict ? t(`verdict.${job.verdict}`) : t('jobs.notScored')}
            </span>
        </p>
    );
}

export function JobScore({ job }: { job: Job }) {
    return job.score === null ? <NotScored job={job} /> : <Scored job={job} />;
}

function NotScored({ job }: { job: Job }) {
    const { t } = useTranslation();
    return (
        <section className="flex flex-wrap items-center gap-4 rounded-lg border border-primary/40 bg-card p-5">
            <div className="min-w-52 flex-1">
                <h3 className="text-lg font-semibold leading-tight">{t('jobs.notScored')}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{t('jobs.notScoredHint')}</p>
                {job.match !== null && (
                    <p className="mt-1 text-sm text-muted-foreground">
                        {t('jobs.estimate', { match: job.match })}
                    </p>
                )}
            </div>
            <ScoreButton job={job} />
        </section>
    );
}

function Scored({ job }: { job: Job }) {
    const { t } = useTranslation();
    const now = useNow();
    return (
        <section className="space-y-4 rounded-lg border bg-card p-5">
            <div className="flex flex-wrap items-start gap-4">
                <p className="min-w-52 max-w-[68ch] flex-1 text-lg leading-relaxed">{job.summary}</p>
                <div className="ml-auto space-y-1 text-right">
                    <ScoreButton job={job} />
                    {job.utc_scored_on && (
                        <p className="text-xs text-muted-foreground">
                            {t('jobs.scoredAgo', { when: formatAgo(job.utc_scored_on, now) })}
                        </p>
                    )}
                </div>
            </div>
            {job.blockers.length > 0 && (
                <Panel tone="blocker" icon={Ban} title={t('blockers')}>
                    {job.blockers.map(blocker => <p key={blocker}>{`"${blocker}"`}</p>)}
                </Panel>
            )}
            {(job.pros.length > 0 || job.cons.length > 0) && (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(16rem,1fr))] gap-4">
                    <Points tone="go" icon={ThumbsUp} title={t('jobs.pros')} points={job.pros} />
                    <Points
                        tone="maybe"
                        icon={TriangleAlert}
                        title={t('jobs.cons')}
                        points={job.cons}
                    />
                </div>
            )}
        </section>
    );
}

function ScoreButton({ job }: { job: Job }) {
    const { t } = useTranslation();
    const score = useScoreJob(job.id);
    const scoring = useIsScoring(job.id);
    const scored = job.score !== null;
    const label = scored ? 'jobs.scoreAgain' : 'jobs.score';
    const Icon = scored ? RotateCcw : Sparkles;
    return (
        <Button
            size="sm"
            variant={scored ? 'outline' : 'default'}
            disabled={scoring}
            onClick={() => score.mutate()}
        >
            {scoring ? <LoaderCircle className="animate-spin" /> : <Icon />}
            {t(scoring ? 'jobs.scoring' : label)}
        </Button>
    );
}
