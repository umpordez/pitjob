import { useEffect, useState } from 'react';

const PAGE_SIZE = 20;

/**
 * Search box + pagination state of a list. `filters` goes straight
 * into the query hook; the whole object goes into <DataTable>.
 */
export function usePagedSearch() {
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState<{
        page: number;
        limit: number;
        search?: string;
    }>({ page: 1, limit: PAGE_SIZE });

    // Wait for a pause in the typing, then go back to the first page.
    useEffect(() => {
        const timer = setTimeout(() => setFilters(current => {
            const next = search || undefined;
            return current.search === next
                ? current
                : { page: 1, limit: PAGE_SIZE, search: next };
        }), 300);
        return () => clearTimeout(timer);
    }, [search]);

    return {
        search,
        setSearch,
        filters,
        setPage: (page: number) => setFilters(f => ({ ...f, page }))
    };
}

export type PagedSearch = ReturnType<typeof usePagedSearch>;
