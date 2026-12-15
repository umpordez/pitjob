// What the server sends and the web app gets.

/** In the order they show. Each has a text under `status` in i18n. */
export const STATUSES = [
    'new', 'saved', 'applied', 'interview', 'offer', 'rejected', 'archived'
] as const;

export type Status = typeof STATUSES[number];

/** What the AI thinks: apply, look closer, skip. */
export const VERDICTS = ['go', 'maybe', 'no'] as const;

export type Verdict = typeof VERDICTS[number];

/** Whether they can be hired from where they live. */
export const ELIGIBLE = ['yes', 'unclear', 'no'] as const;

export type Eligible = typeof ELIGIBLE[number];

export const REMOTE = ['remote', 'hybrid', 'onsite', 'unclear'] as const;

export type Remote = typeof REMOTE[number];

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
    /** When to write to the company again. */
    follow_up_on: string | null;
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
    /** What stops them from being hired here, whatever the score. */
    blockers: string[];
    /** null until the AI reads it. */
    eligible: Eligible | null;
    remote: Remote | null;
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
    /** Leave out what the AI said "no" to. */
    hideNo?: boolean;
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
    /** How many `hideNo` leaves out, in the status being shown. */
    hidden: number;
    /** Every tag and source in use, most used first. */
    tags: Facet[];
    sources: Facet[];
}

export const DRAFTS = ['cover', 'answer', 'message', 'resume'] as const;

/**
 * A cover letter, the answer to a form question, a note to a recruiter,
 * the resume reworked for this job.
 */
export type DraftKind = typeof DRAFTS[number];

export interface DraftInput {
    kind: DraftKind;
    /** The form question, or what the message is about. */
    question: string;
}

/** Days until the follow-up, counted from the day of applying. */
export const FOLLOW_UP_DAYS = 7;

/** Archives in one go what is new and scored below `maxScore`. */
export interface SweepInput {
    maxScore: number;
}
