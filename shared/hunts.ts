export const HUNT_STATUSES = ['running', 'done', 'failed', 'stopped'] as const;

export type HuntStatus = typeof HUNT_STATUSES[number];

export interface HuntInput {
    /** Read the job sites and career pages. */
    sources: boolean;
    /** Let the AI search the web. Needs Claude. */
    web: boolean;
    /** Score what is new with the AI. */
    score: boolean;
}

/** One line of what the search is doing. */
export interface HuntLine {
    /** ISO time */
    at: string;
    level: 'info' | 'error';
    text: string;
}

/** A broken source shows as "read 40, kept 0" or with an error. */
export interface HuntSource {
    id: string;
    read: number;
    /** Looked like this profile and was not here yet. */
    kept: number;
    error: string;
}

/** The AI searched the web too, not only the job sites. */
export function isDeep(hunt: Pick<Hunt, 'sources'>): boolean {
    return hunt.sources.some(({ id }) => id === 'web');
}

/**
 * The last one that read the job sites to the end. The ones that only
 * scored, failed or were stopped leave the jobs as old as they were.
 */
export function lastUpdate(hunts: Hunt[], deep = false): Hunt | undefined {
    return hunts.find(hunt => hunt.status === 'done' && hunt.sources.length > 0
        && (!deep || isDeep(hunt)));
}

export interface Hunt {
    id: string;
    status: HuntStatus;
    found: number;
    created: number;
    scored: number;
    sources: HuntSource[];
    log: HuntLine[];
    error: string;
    utc_finished_on: string | null;
    utc_created_on: string;
}
