import { Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
    ago, DeadlineTag, isDue, payOf, postedOn, useFactsLine
} from '@/components/job-facts';
import { Tag } from '@/components/page';
import { ScoreBadge } from '@/components/score-badge';
import { StarButton } from '@/components/star-button';
import { heatText } from '@/lib/facts';
import { cn, formatCalendarDate } from '@/lib/utils';
import { employerOf } from '@shared/company';
import { APPLIED, type Job } from '@shared/jobs';

const ELIGIBLE_TONES = { yes: 'go', unclear: 'maybe', no: 'blocker' } as const;

export function JobRow({ job, others, selected, onSelect }: {
    job: Job;
    others: number;
    selected: boolean;
    onSelect: () => void;
}) {
    const { t } = useTranslation();
    const facts = useFactsLine()(job);
    const pay = payOf(job);
    const closed = !!job.utc_closed_on;
    const sent = APPLIED.some(status => status === job.status) && job.applied_on;
    return (
        <div className="relative">
            <button
                type="button"
                aria-current={selected}
                onClick={onSelect}
                ref={element => {
                    if (selected) {
                        element?.scrollIntoView({ block: 'nearest' });
                    }
                }}
                className={cn(
                    'flex w-full items-start gap-3 rounded-lg border border-transparent px-2 py-2.5',
                    'text-left hover:bg-card focus-visible:-outline-offset-2',
                    selected && 'border-primary bg-card'
                )}
            >
                <ScoreBadge job={job} />
                <span className="min-w-0 flex-1 space-y-1">
                    <span className="line-clamp-2 pr-7 font-semibold leading-snug">{job.title}</span>
                    <span className="flex items-baseline gap-2 text-sm">
                        <span className="min-w-0 flex-1 truncate" title={facts}>
                            {employerOf(job).name}
                            {job.client && (
                                <span className="text-muted-foreground">
                                    {` ${t('client.via', { agency: job.company })}`}
                                </span>
                            )}
                            {facts && (
                                <span className="text-muted-foreground">{` · ${facts}`}</span>
                            )}
                        </span>
                        <span
                            title={sent
                                ? t('pipeline.applied', { date: formatCalendarDate(sent) })
                                : heatText(t, job.heat_why)}
                            className="shrink-0 text-xs tabular-nums text-muted-foreground"
                        >
                            {sent
                                ? t('jobs.sentAgo', { when: ago(t, sent) })
                                : job.heat === 'undated'
                                    ? t('heats.undated')
                                    : ago(t, postedOn(job))}
                        </span>
                    </span>
                    <span className="flex flex-wrap gap-1.5 pt-0.5 empty:hidden">
                        {isDue(job) && <Tag tone="maybe">{t('pipeline.due')}</Tag>}
                        <DeadlineTag job={job} />
                        {job.duplicate_of && <Tag>{t('duplicate.tag')}</Tag>}
                        {closed && <Tag>{t('heats.closed')}</Tag>}
                        {!closed && !sent && job.heat === 'hot' && (
                            <Tag tone="action">
                                <Clock className="h-3 w-3" />
                                {t('heats.hot')}
                            </Tag>
                        )}
                        {!closed && job.heat === 'ghost' && (
                            <Tag tone="blocker">{t('heats.ghost')}</Tag>
                        )}
                        {job.blockers.length > 0 && (
                            <Tag tone="blocker">
                                <span title={job.blockers.join('\n')}>
                                    {t('jobs.blocked')}
                                </span>
                            </Tag>
                        )}
                        {job.eligible && (
                            <Tag tone={ELIGIBLE_TONES[job.eligible]}>
                                {t(`eligible.${job.eligible}`)}
                            </Tag>
                        )}
                        {pay && (
                            <Tag tone="go">
                                <span title={pay} className="max-w-56 truncate">{pay}</span>
                            </Tag>
                        )}
                        {others > 0 && <Tag>{t('jobs.versions', { count: others })}</Tag>}
                    </span>
                    {job.notes && (
                        <span className="block truncate text-sm text-muted-foreground">
                            {job.notes}
                        </span>
                    )}
                </span>
            </button>
            <StarButton job={job} className="absolute right-1.5 top-2" />
        </div>
    );
}
