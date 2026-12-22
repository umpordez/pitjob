import type { Client } from './company.js';
import type {
    Contract, Hirer, Region, Seniority
} from './facts.js';
import type { HeatReason } from './heat.js';
import type { Practice } from './practice.js';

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

/** What is still going on: a reminder set on one of these is kept. */
export const WAITING = ['saved', ...APPLIED] as const;

/** Another job of the same company, already applied to. */
export type Applied = Pick<Job, 'id' | 'title' | 'status' | 'applied_on'>;

/** Whether they can be hired from where they live. */
export const ELIGIBLE = ['yes', 'unclear', 'no'] as const;

export type Eligible = typeof ELIGIBLE[number];

export const REMOTE = ['remote', 'hybrid', 'onsite', 'unclear'] as const;

export type Remote = typeof REMOTE[number];

/**
 * hot: in its first week.
 * warm: up to a month.
 * undated: nobody tells when it was posted.
 * cold: over a month, likely far along or filled.
 * ghost: signs that nobody is being hired for it, or that it is a scam.
 *
 * In the order to read them.
 */
export const HEATS = ['hot', 'warm', 'undated', 'cold', 'ghost'] as const;

export type Heat = typeof HEATS[number];

export const SORTS = ['score', 'newest'] as const;

export type Sort = typeof SORTS[number];

/**
 * What the form or the recruiter may ask, the most asked first. `prep`
 * is sent to nobody: their own notes for the interview.
 */
export const DRAFTS = [
    'cover', 'why', 'about', 'experience', 'pitch', 'message', 'resume',
    'prep', 'answer'
] as const;

export type DraftKind = typeof DRAFTS[number];

/** One of each per job, kept with it. An answer is to its question. */
export type KitText = Exclude<DraftKind, 'answer'>;

export const KIT_TEXTS = DRAFTS.filter(kind => kind !== 'answer');

/** The texts of the application, only the ones that were written. */
export type Kit = Partial<Record<KitText, string>>;

export const HAS = ['yes', 'partly', 'no'] as const;

export interface Requirement {
    /** In the posting's words. */
    text: string;
    has: typeof HAS[number];
}

/** A posting in two sentences, or '' for what it does not say. */
export interface Tldr {
    /** What the company does. */
    company: string;
    /** What the person would work on. */
    work: string;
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
    /** A day the person asked to be reminded of it. */
    follow_up_on: string | null;
    /** null until one is written. A change names only its own texts. */
    kit: Kit | null;
}

export interface Job extends JobInput {
    id: string;
    /** "remotive", "greenhouse:acme", "web" (found by the AI), "manual" */
    source: string;
    external_id: string;
    posted_on: string | null;
    /** "https://acme.com", or '' when not known. */
    company_site: string;
    /** null when the company posts for itself, or does not tell. */
    client: Client | null;
    /** What to write about: the company meets what they have done. */
    angles: string[];
    /** When the company behind it was looked up on the web. */
    utc_researched_on: string | null;
    /** 0 to 100, null until the AI reads it. */
    score: number | null;
    verdict: Verdict | null;
    /** null until the AI reads it. */
    tldr: Tldr | null;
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
    /** Why, the strongest reason first. */
    heat_why: HeatReason[];
    /** The earliest date a site gave; posted_on moves when renewed. */
    first_posted_on: string | null;
    /** The site the link leads to, when the job site only passes it on. */
    via: string;
    pool: boolean;
    utc_missing_on: string | null;
    utc_last_seen_on: string | null;
    reposts: number;
    /** No longer on the company's own board. */
    utc_closed_on: string | null;
    /**
     * The interview to practice in SayK, and how it went. null until
     * one is made, and not in the rows of a list.
     */
    practice: Practice | null;
    /** When it got to the status it is in. */
    utc_status_on: string;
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
    /** Came in from this moment on, as ISO time. */
    since?: string;
    /** false leaves the facets empty, for a page with no filters. */
    facets?: boolean;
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

export interface DraftInput {
    kind: DraftKind;
    /** The form question, or what the message is about. */
    question: string;
}

/** A text the AI wrote for one job. */
export interface Draft {
    text: string;
    /** What the posting needs and the case that answers it. */
    points: string[];
    /** Facts the profile does not have and the text would use. */
    missing: string[];
}

/** Archives in one go what is new and scored below `maxScore`. */
export interface SweepInput {
    maxScore: number;
}
