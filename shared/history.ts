import type { KitText, Status } from './jobs.js';

/** What is kept of what the person does with a job. */
export const HISTORY_KINDS = [
    'opened', 'site', 'status', 'favorite', 'wrote', 'researched', 'added',
    // The interview to practice in SayK was made; what was practiced
    // there was loaded.
    'practice', 'practiced'
] as const;

export type HistoryKind = typeof HISTORY_KINDS[number];

/** A link that led out of the app: the posting, or who posted it. */
export const CLICKS = ['opened', 'site'] as const;

/** How the History page narrows what it shows. */
export const HISTORY_GROUPS = {
    clicks: CLICKS,
    moves: ['status', 'favorite', 'added'],
    work: ['wrote', 'researched', 'practice', 'practiced']
} as const satisfies Record<string, readonly HistoryKind[]>;

export type HistoryGroup = keyof typeof HISTORY_GROUPS;

export const HISTORY_GROUP_NAMES = Object.keys(HISTORY_GROUPS) as
    [HistoryGroup, ...HistoryGroup[]];

/** What is kept with an entry: each kind fills only its own. */
export interface HistoryDetail {
    /** Where a click led. */
    url?: string;
    from?: Status;
    to?: Status;
    /** Made a favorite, or no longer one. */
    on?: boolean;
    /** Which text the AI wrote. */
    text?: KitText;
}

/** What happened, as it comes back: each kind with what it kept. */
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

/** An entry with enough of its job to name it and to get to it. */
export type HistoryRow = HistoryEntry & {
    title: string;
    company: string;
    status: Status;
};

export interface HistoryPage {
    rows: HistoryRow[];
    total: number;
}
