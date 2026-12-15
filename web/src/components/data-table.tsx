import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import type { PagedSearch } from '@/hooks/use-paged-search';
import type { Page } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface Column<T> {
    header: string;
    cell: (row: T) => ReactNode;
    className?: string;
}

/**
 * Searchable, paginated table:
 *
 *   const paging = usePagedSearch();
 *   const { data } = useThings(paging.filters);
 *   <DataTable paging={paging} data={data} columns={[...]} ... />
 */
export function DataTable<T extends { id: string }>({
    paging, data, columns, count, searchPlaceholder, empty
}: {
    paging: PagedSearch;
    /** undefined while the first page loads. */
    data: Page<T> | undefined;
    columns: Column<T>[];
    /** "12 users", next to the page buttons. */
    count: string;
    searchPlaceholder: string;
    empty: ReactNode;
}) {
    const { t } = useTranslation();
    const { search, setSearch, filters, setPage } = paging;

    return (
        <div className="space-y-6">
            <SearchInput
                value={search}
                onChange={setSearch}
                placeholder={searchPlaceholder}
                className="max-w-sm"
            />

            <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b bg-muted/50">
                            {columns.map(({ header, className }) => (
                                <th
                                    key={header}
                                    className={cn('text-left p-3 font-medium', className)}
                                >
                                    {header}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {data?.rows.map(row => (
                            <tr
                                key={row.id}
                                className="border-b last:border-0 hover:bg-muted/30 transition-colors"
                            >
                                {columns.map(({ header, className, cell }) => (
                                    <td key={header} className={cn('p-3', className)}>
                                        {cell(row)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                        {!data?.rows.length && (
                            <tr>
                                <td
                                    colSpan={columns.length}
                                    className="p-8 text-center text-muted-foreground"
                                >
                                    {!data
                                        ? <Skeleton className="h-24" />
                                        : filters.search ? t('common.noResults') : empty}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {data && data.totalPages > 1 && (
                <div className="flex items-center justify-between text-sm">
                    <p className="text-muted-foreground">{count}</p>
                    <div className="flex items-center gap-2">
                        <Button
                            variant="outline"
                            size="icon"
                            aria-label={t('common.previousPage')}
                            disabled={filters.page <= 1}
                            onClick={() => setPage(filters.page - 1)}
                        >
                            <ChevronLeft />
                        </Button>
                        <span className="tabular-nums">
                            {filters.page} / {data.totalPages}
                        </span>
                        <Button
                            variant="outline"
                            size="icon"
                            aria-label={t('common.nextPage')}
                            disabled={filters.page >= data.totalPages}
                            onClick={() => setPage(filters.page + 1)}
                        >
                            <ChevronRight />
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}

export function SearchInput({ value, onChange, placeholder, className }: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    className?: string;
}) {
    return (
        <div className={cn('relative', className)}>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
                value={value}
                onChange={e => onChange(e.target.value)}
                placeholder={placeholder}
                aria-label={placeholder}
                className="pl-9"
            />
        </div>
    );
}
