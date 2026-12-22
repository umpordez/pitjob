import type { KitText, Status } from './jobs.js';

export const HISTORY_KINDS = [
    'opened', 'site', 'status', 'favorite', 'wrote', 'researched', 'added',
    'practice', 'practiced'
] as const;

export type HistoryKind = typeof HISTORY_KINDS[number];

export const CLICKS = ['opened', 'site'] as const;

export const HISTORY_GROUPS = {
    clicks: CLICKS,
    moves: ['status', 'favorite', 'added'],
    work: ['wrote', 'researched', 'practice', 'practiced']
} as const satisfies Record<string, readonly HistoryKind[]>;

export type HistoryGroup = keyof typeof HISTORY_GROUPS;

export const HISTORY_GROUP_NAMES = Object.keys(HISTORY_GROUPS) as
    [HistoryGroup, ...HistoryGroup[]];

export interface HistoryDetail {
    url?: string;
    from?: Status;
    to?: Status;
    on?: boolean;
    text?: KitText;
}

type What =
    | { kind: typeof CLICKS[number]; detail: { url: string } }
    | { kind: 'status'; detail: { from: Status; to: Status } }
    | { kind: 'favorite'; detail: { on: boolean } }
    | { kind: 'wrote'; detail: { text: KitText } }
    | {
        kind: 'researched' | 'added' | 'practice' | 'practiced';
        detail: Record<string, never>;
    };

export type HistoryEntry = What & {
    id: string;
    job_id: string;
    utc_created_on: string;
    utc_updated_on: string;
};

export type HistoryRow = HistoryEntry & {
    title: string;
    company: string;
    status: Status;
};

export interface HistoryPage {
    rows: HistoryRow[];
    total: number;
}
