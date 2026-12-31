export interface Paging {
    page: number;
    limit: number;
}

export interface Page<T> extends Paging {
    rows: T[];
    total: number;
    totalPages: number;
}

export const pageOf = <T>(
    rows: T[], total: number, { page, limit }: Paging
): Page<T> => ({
    rows, total, page, limit, totalPages: Math.ceil(total / limit)
});
