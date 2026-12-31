import { useTranslation } from 'react-i18next';
import { HistoryLine } from '@/components/history-entry';
import { JobLink } from '@/components/job-link';
import { PageHeader } from '@/components/page';
import { Pager } from '@/components/pager';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useHistory } from '@/hooks/use-history';
import { useListUrl } from '@/hooks/use-list-url';
import {
    cn, daysUntil, formatCalendarDate, formatRelativeDay, formatTime
} from '@/lib/utils';
import {
    HISTORY_GROUP_NAMES, type HistoryRow
} from '@shared/history';

const RECENT_DAYS = 6;

function dayOf(utc: string): string {
    const when = new Date(utc);
    return new Date(Date.UTC(when.getFullYear(), when.getMonth(), when.getDate()))
        .toISOString().slice(0, 10);
}

export default function HistoryPage() {
    const { t } = useTranslation();
    const { params, page, narrow } = useListUrl();
    const group = HISTORY_GROUP_NAMES.find(name => name === params.get('group'));
    const { data } = useHistory(group, page);
    const days = new Map<string, HistoryRow[]>();
    for (const row of data?.rows ?? []) {
        const day = dayOf(row.utc_created_on);
        days.set(day, [...days.get(day) ?? [], row]);
    }

    return (
        <div className="space-y-4">
            <PageHeader title={t('history.title')} />
            <div className="flex flex-wrap gap-1">
                {[undefined, ...HISTORY_GROUP_NAMES].map(option => (
                    <Button
                        key={option ?? 'all'}
                        size="sm"
                        variant={option === group ? 'secondary' : 'ghost'}
                        aria-pressed={option === group}
                        onClick={() => narrow({ group: option })}
                    >
                        {t(`history.groups.${option ?? 'all'}`)}
                    </Button>
                ))}
            </div>

            {!data && <Skeleton className="h-40" />}
            {data && !data.rows.length && (
                <div className="space-y-2 py-8 text-center">
                    <p className="font-medium">{t('history.empty')}</p>
                    <p className="text-muted-foreground">{t('history.emptyBody')}</p>
                </div>
            )}
            {[...days].map(([day, rows]) => (
                <section key={day} className="space-y-2">
                    <h2 className="text-sm font-semibold text-muted-foreground first-letter:uppercase">
                        {-daysUntil(day) <= RECENT_DAYS
                            ? formatRelativeDay(day)
                            : formatCalendarDate(day)}
                    </h2>
                    <ul className="@container divide-y rounded-lg border bg-card">
                        {rows.map(row => <Row key={row.id} row={row} />)}
                    </ul>
                </section>
            ))}
            {data && <Pager data={data} />}
        </div>
    );
}

function Row({ row }: { row: HistoryRow }) {
    return (
        <li
            className={cn(
                'flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-2.5',
                'has-[[aria-current]]:bg-primary/10'
            )}
        >
            <time
                dateTime={row.utc_created_on}
                className="w-20 shrink-0 text-sm tabular-nums text-muted-foreground"
            >
                {formatTime(row.utc_created_on)}
            </time>
            <span className="min-w-0 @2xl:w-80 @2xl:shrink-0">
                <HistoryLine entry={row} />
            </span>
            <JobLink
                id={row.job_id}
                className="min-w-0 basis-full truncate hover:underline @2xl:flex-1"
            >
                <span className="font-medium">{row.title}</span>
                {row.company && (
                    <span className="text-muted-foreground">{` · ${row.company}`}</span>
                )}
            </JobLink>
        </li>
    );
}
