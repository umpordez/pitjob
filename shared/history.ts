import type { KitText, Status } from './jobs.js';
import type { ReplyKind } from './replies.js';

export const HISTORY_KINDS = [
    'opened', 'site', 'status', 'favorite', 'wrote', 'researched', 'added',
    'practice', 'practiced', 'replied', 'closed',
    'duplicate'
] as const;

export type HistoryKind = typeof HISTORY_KINDS[number];

export const CLICKS = ['opened', 'site'] as const;

export const HISTORY_GROUPS = {
    clicks: CLICKS,
    moves: ['status', 'favorite', 'added', 'replied', 'duplicate'],
    closed: ['closed'],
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
    reply?: ReplyKind;
    said?: string;
    message?: string;
    received_on?: string | null;
}

export interface ReplyDetail {
    reply: ReplyKind;
    said: string;
    message: string;
    received_on: string | null;
}

type What =
    | { kind: typeof CLICKS[number]; detail: { url: string } }
    | { kind: 'status'; detail: { from: Status; to: Status } }
    | { kind: 'favorite' | 'closed'; detail: { on: boolean } }
    | { kind: 'wrote'; detail: { text: KitText } }
    | { kind: 'replied'; detail: ReplyDetail }
    | {
        kind: 'researched' | 'added' | 'practice' | 'practiced'
            | 'duplicate';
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
