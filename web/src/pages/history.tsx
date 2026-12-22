import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Entry } from '@/components/history-entry';
import { PageHeader } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useHistory } from '@/hooks/use-history';
import {
    daysUntil, formatCalendarDate, formatNumber, formatRelativeDay, formatTime
} from '@/lib/utils';
import {
    HISTORY_GROUP_NAMES, type HistoryGroup, type HistoryRow
} from '@shared/history';

const STEP = 50;
// "3 days ago" says more than a date, up to here.
const RECENT_DAYS = 6;

/** The day it happened where the person is, as "2026-12-31". */
function dayOf(utc: string): string {
    const when = new Date(utc);
    return new Date(Date.UTC(when.getFullYear(), when.getMonth(), when.getDate()))
        .toISOString().slice(0, 10);
}

/** What the person did with the jobs, day by day, the newest first. */
export default function HistoryPage() {
    const { t } = useTranslation();
    const [group, setGroup] = useState<HistoryGroup>();
    const [limit, setLimit] = useState(STEP);
    const { data } = useHistory(group, limit);
    const days = new Map<string, HistoryRow[]>();
    for (const row of data?.rows ?? []) {
        const day = dayOf(row.utc_created_on);
        days.set(day, [...days.get(day) ?? [], row]);
    }

    function pick(next?: HistoryGroup) {
        setGroup(next);
        setLimit(STEP);
    }

    return (
        <div className="max-w-4xl space-y-4">
            <PageHeader title={t('history.title')} subtitle={t('history.subtitle')} />
            <div className="flex flex-wrap gap-1">
                {[undefined, ...HISTORY_GROUP_NAMES].map(option => (
                    <Button
                        key={option ?? 'all'}
                        size="sm"
                        variant={option === group ? 'secondary' : 'ghost'}
                        aria-pressed={option === group}
                        onClick={() => pick(option)}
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
                    <ul className="divide-y rounded-lg border bg-card">
                        {rows.map(row => <Row key={row.id} row={row} />)}
                    </ul>
                </section>
            ))}
            {data && data.rows.length < data.total && (
                <div className="flex items-center gap-3">
                    <Button size="sm" variant="outline" onClick={() => setLimit(limit + STEP)}>
                        {t('history.more')}
                    </Button>
                    <span className="text-sm tabular-nums text-muted-foreground">
                        {t('history.shown', {
                            shown: formatNumber(data.rows.length),
                            total: formatNumber(data.total)
                        })}
                    </span>
                </div>
            )}
        </div>
    );
}

function Row({ row }: { row: HistoryRow }) {
    return (
        <li className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-2.5">
            <time
                dateTime={row.utc_created_on}
                className="w-20 shrink-0 text-sm tabular-nums text-muted-foreground"
            >
                {formatTime(row.utc_created_on)}
            </time>
            <span className="min-w-0 sm:w-80 sm:shrink-0">
                <Entry entry={row} />
            </span>
            <Link
                to={`/jobs?status=${row.status}&job=${row.job_id}`}
                className="min-w-0 flex-1 truncate hover:underline"
            >
                <span className="font-medium">{row.title}</span>
                {row.company && (
                    <span className="text-muted-foreground">{` · ${row.company}`}</span>
                )}
            </Link>
        </li>
    );
}
