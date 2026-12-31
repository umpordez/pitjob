export const HUNT_STATUSES = ['running', 'done', 'failed', 'stopped'] as const;

export type HuntStatus = typeof HUNT_STATUSES[number];

export interface HuntInput {
    sources: boolean;
    web: boolean;
    score: boolean;
}

export interface HuntLine {
    at: string;
    level: 'info' | 'error';
    text: string;
}

export interface HuntSource {
    id: string;
    read: number;
    kept: number;
    error: string;
}

export function isDeep(hunt: Pick<Hunt, 'sources'>): boolean {
    return hunt.sources.some(({ id }) => id === 'web');
}

export function lastUpdate(hunts: Hunt[], deep = false): Hunt | undefined {
    return hunts.find(hunt => hunt.status === 'done' && hunt.sources.length > 0
        && (!deep || isDeep(hunt)));
}

export interface Hunt {
    id: string;
    web: boolean;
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

export const periodOf = (
    { utc_created_on, utc_finished_on }: Hunt
): { since: string; until?: string } => ({
    since: utc_created_on, ...utc_finished_on && { until: utc_finished_on }
});
