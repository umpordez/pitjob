import type {
    Contract, Hirer, Region, Seniority
} from './facts.js';

// What the server sends and the web app gets.

/** In the order they show. Each has a text under `status` in i18n. */
export const STATUSES = [
    'new', 'saved', 'applied', 'interview', 'offer', 'rejected', 'archived'
] as const;

export type Status = typeof STATUSES[number];

/** What the AI thinks: apply, look closer, skip. */
export const VERDICTS = ['go', 'maybe', 'no'] as const;

export type Verdict = typeof VERDICTS[number];

/**
 * The inbox in four piles: what the AI said to apply to, what to look
 * at closer, what it has not read, and what it skipped.
 */
export const PILES = ['go', 'maybe', 'unread', 'no'] as const;

export type Pile = typeof PILES[number];

/** The statuses of a job that was applied to and is not over. */
export const APPLIED = ['applied', 'interview', 'offer'] as const;

/** Another job of the same company, already applied to. */
export type Applied = Pick<Job, 'id' | 'title' | 'status' | 'applied_on'>;

/** Whether they can be hired from where they live. */
export const ELIGIBLE = ['yes', 'unclear', 'no'] as const;

export type Eligible = typeof ELIGIBLE[number];

export const REMOTE = ['remote', 'hybrid', 'onsite', 'unclear'] as const;

export type Remote = typeof REMOTE[number];

/**
 * hot: new, or wanted soon: apply today.
 * warm: still fine.
 * cold: old, likely far along or filled.
 * ghost: signs that nobody is being hired for it, or that it is a scam.
 */
export const HEATS = ['hot', 'warm', 'cold', 'ghost'] as const;

export type Heat = typeof HEATS[number];

export const SORTS = ['score', 'newest', 'heat'] as const;

export type Sort = typeof SORTS[number];

/**
 * What application forms ask, written for one job, each ready to
 * paste into its field.
 */
export interface Kit {
    /** One line on who they are for this role. */
    pitch: string;
    /** The note to the company: the cover letter field. */
    note: string;
    /** "Tell us about yourself." */
    about: string;
    /** "Why this company, why this role?" */
    why: string;
    /** "Describe your relevant experience." */
    experience: string;
    /** Facts the texts would be stronger with, for them to add. */
    missing: string[];
}

export const KIT_FIELDS = [
    'pitch', 'note', 'about', 'why', 'experience'
] as const;

export const HAS = ['yes', 'partly', 'no'] as const;

export interface Requirement {
    /** In the posting's words. */
    text: string;
    has: typeof HAS[number];
}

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
    /** null until it is written. */
    kit: Kit | null;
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
    /** Read from the posting when it came in; see facts.ts. */
    skills: string[];
    areas: string[];
    regions: Region[];
    seniority: Seniority | '';
    contract: Contract | '';
    hirer: Hirer | '';
    /** 0 to 100 by the facts alone; null until read. */
    match: number | null;
    /** What the posting requires, and whether they have it. */
    requirements: Requirement[];
    /** What the posting asks of whoever applies, or ''. */
    how_to_apply: string;
    /** Worked out from dates and wording, without an AI. */
    heat: Heat | null;
    /** Why, the strongest reason first, in plain English. */
    heat_why: string[];
    /** The earliest date a site gave; posted_on moves when renewed. */
    first_posted_on: string | null;
    pool: boolean;
    utc_missing_on: string | null;
    utc_last_seen_on: string | null;
    reposts: number;
    /** No longer on the company's own board. */
    utc_closed_on: string | null;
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
    skill?: string;
    area?: string;
    heat?: Heat;
    region?: Region;
    seniority?: Seniority;
    contract?: Contract;
    hirer?: Hirer;
    remote?: Remote;
    eligible?: Eligible;
    /** Leave out what the AI said "no" to. */
    hideNo?: boolean;
    pile?: Pile;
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
    /** How many in each pile, in the status being shown. */
    piles: Record<Pile, number>;
    /**
     * What there is to filter by in the status being shown, most
     * common first.
     */
    tags: Facet[];
    sources: Facet[];
    skills: Facet[];
    areas: Facet[];
    heats: Facet[];
    regions: Facet[];
    seniorities: Facet[];
    contracts: Facet[];
    hirers: Facet[];
    remotes: Facet[];
    eligibles: Facet[];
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
