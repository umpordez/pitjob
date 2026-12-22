import type { ErrorCode } from '../../shared/errors.js';

export class HttpError extends Error {
    constructor(
        readonly code: ErrorCode,
        readonly status: number,
        readonly detail = ''
    ) {
        super(detail || code);
    }
}
