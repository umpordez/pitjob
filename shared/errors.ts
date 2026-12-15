/** Every code has a text in web/src/i18n/locales, under `errors`. */
export type ErrorCode =
    | 'invalid'
    | 'notFound'
    | 'forbidden'
    | 'internal'
    // No AI was picked in Settings.
    | 'noAi'
    // The AI answered with an error, or with something unusable.
    | 'aiFailed'
    // A search is already running.
    | 'busy'
    // The page of a job could not be read.
    | 'unreachable';
