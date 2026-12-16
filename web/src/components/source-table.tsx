import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { SourceStats } from '@shared/settings';

export interface SourceRow {
    id: string;
    name: string;
    url: string;
    /** Next to the name: the host, or the service of the board. */
    note: string;
    off?: boolean;
}

/** Sites or companies, with what each one has brought so far. */
export function SourceTable({ title, rows, stats, before, after }: {
    title: string;
    rows: SourceRow[];
    stats?: Map<string, SourceStats>;
    /** A control before the name, like a checkbox. */
    before?: (row: SourceRow) => ReactNode;
    /** A control at the end, like a button to remove. */
    after?: (row: SourceRow) => ReactNode;
}) {
    const { t } = useTranslation();
    return (
        <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                    {before && <td className="w-8" />}
                    <th scope="col" className="py-2">{title}</th>
                    <th scope="col" className="w-16 py-2 text-right">{t('settings.found')}</th>
                    <th
                        scope="col"
                        className="w-16 py-2 text-right"
                        title={t('settings.goodHint')}
                    >
                        {t('settings.good')}
                    </th>
                    {after && <td className="w-10" />}
                </tr>
            </thead>
            <tbody>
                {rows.map(row => {
                    const { id, name, url, note, off } = row;
                    const found = stats?.get(id);
                    return (
                        <tr key={id} className="border-b last:border-0 hover:bg-background">
                            {before && <td className="py-2 align-top">{before(row)}</td>}
                            <td className="py-2 pr-2">
                                <span className={off ? 'text-muted-foreground' : 'font-medium'}>
                                    {name}
                                </span>
                                {' '}
                                <a
                                    href={url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="whitespace-nowrap text-xs text-muted-foreground hover:underline"
                                >
                                    {note}
                                </a>
                                {found?.error && !off && (
                                    <span
                                        className="block text-xs text-destructive"
                                        title={found.error}
                                    >
                                        {t('settings.failedLast')}
                                    </span>
                                )}
                            </td>
                            <td className="py-2 text-right align-top tabular-nums">
                                {found?.jobs ? (
                                    <Link
                                        to={`/jobs?source=${encodeURIComponent(id)}`}
                                        aria-label={t('settings.showJobs', { name })}
                                        className="hover:underline"
                                    >
                                        {found.jobs}
                                    </Link>
                                ) : <span className="text-muted-foreground">{stats && 0}</span>}
                            </td>
                            <td className="py-2 text-right align-top tabular-nums">
                                <span
                                    title={t('settings.scoredOf', {
                                        scored: found?.scored ?? 0, jobs: found?.jobs ?? 0
                                    })}
                                    className={found?.good
                                        ? 'font-medium text-go'
                                        : 'text-muted-foreground'}
                                >
                                    {/* Zero only when some were read: the rest is unknown. */}
                                    {stats && (found?.scored ? found.good : '–')}
                                </span>
                            </td>
                            {after && (
                                <td className="py-1 text-right align-top">{after(row)}</td>
                            )}
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

/** What brought the most good jobs first, then the most jobs. */
export function byResults<T extends { id: string }>(
    rows: T[], stats?: Map<string, SourceStats>
): T[] {
    const good = (id: string) => stats?.get(id)?.good ?? 0;
    const jobs = (id: string) => stats?.get(id)?.jobs ?? 0;
    return [...rows].sort((a, b) =>
        good(b.id) - good(a.id) || jobs(b.id) - jobs(a.id));
}
