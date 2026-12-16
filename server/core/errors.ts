import type { ErrorCode } from '../../shared/errors.js';

/** Throw it anywhere in a route; the web app translates the code. */
export class HttpError extends Error {
    constructor(
        readonly code: ErrorCode,
        readonly status: number,
        /** What went wrong in words, for the log and next to the code. */
        readonly detail = ''
    ) {
        super(detail || code);
    }
}
