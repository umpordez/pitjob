// What the server sends and the web app gets.

/** In the order they show. Each has a text under `status` in i18n. */
export const STATUSES = [
    'new', 'saved', 'applied', 'interview', 'offer', 'rejected', 'archived'
] as const;

export type Status = typeof STATUSES[number];

/** What the AI thinks: apply, look closer, skip. */
export const VERDICTS = ['go', 'maybe', 'no'] as const;

export type Verdict = typeof VERDICTS[number];

export const SORTS = ['score', 'newest'] as const;

export type Sort = typeof SORTS[number];

/** What a person can change. */
export interface JobInput {
    title: string;
    company: string;
    url: string;
    location: string;
    salary: string;
    description: string;
    status: Status;
    favorite: boolean;
    tags: string[];
    notes: string;
    /** "2026-12-31" */
    applied_on: string | null;
}

export interface Job extends JobInput {
    id: string;
    /** "remotive", "greenhouse:acme", "web" (found by the AI), "manual" */
    source: string;
    external_id: string;
    posted_on: string | null;
    /** 0 to 100, null until the AI reads it. */
    score: number | null;
    verdict: Verdict | null;
    summary: string;
    pros: string[];
    cons: string[];
    utc_scored_on: string | null;
    utc_created_on: string;
    utc_updated_on: string;
}

export interface JobFilters {
    search?: string;
    status?: Status;
    tag?: string;
    source?: string;
    minScore?: number;
    favorite?: boolean;
    sort: Sort;
    page: number;
    limit: number;
}

export interface Facet {
    value: string;
    count: number;
}

export interface JobPage {
    /** Without `description`: GET /api/jobs/:id has it. */
    rows: Job[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    /** How many match the other filters in each status. */
    counts: Record<Status, number>;
    /** Every tag and source in use, most used first. */
    tags: Facet[];
    sources: Facet[];
}

export const DRAFTS = ['cover', 'answer', 'message'] as const;

/** A cover letter, the answer to a form question, a note to a recruiter. */
export type DraftKind = typeof DRAFTS[number];

export interface DraftInput {
    kind: DraftKind;
    /** The form question, or what the message is about. */
    question: string;
}
