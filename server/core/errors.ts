import type { ErrorCode } from '#shared/errors.js';

export class HttpError extends Error {
    constructor(
        readonly code: ErrorCode,
        readonly status: number,
        readonly detail = ''
    ) {
        super(detail || code);
    }
}

export function orNotFound<T>(row: T | undefined): T {
    if (row === undefined) {
        throw new HttpError('notFound', 404);
    }
    return row;
}
