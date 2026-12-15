import type { ErrorCode } from '../shared/errors.js';

/** Throw it anywhere in a route; the web app translates the code. */
export class HttpError extends Error {
    constructor(readonly code: ErrorCode, readonly status: number) {
        super(code);
    }
}
