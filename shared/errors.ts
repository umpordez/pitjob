/** Every code has a text in web/src/i18n/locales, under `errors`. */
export type ErrorCode =
    | 'invalid'
    | 'notFound'
    | 'forbidden'
    | 'internal'
    // The profile is empty: there is nothing to search for.
    | 'noProfile'
    // No AI was picked in Settings.
    | 'noAi'
    // The AI answered with an error, or with something unusable.
    | 'aiFailed'
    // A search is already running.
    | 'busy'
    // The page of a job could not be read.
    | 'unreachable'
    // A site with a resume could not be read.
    | 'noText'
    // LinkedIn refuses programs.
    | 'linkedIn';
