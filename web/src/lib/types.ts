/** A paginated list, for <DataTable>. */
export interface Page<T> {
    rows: T[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}
