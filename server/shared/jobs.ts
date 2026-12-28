import type { Client } from './company.js';
import type {
    Contract, Hirer, Region, Seniority
} from './facts.js';
import type { HeatReason } from './heat.js';
import type { Practice } from './practice.js';

export const STATUSES = [
    'new', 'saved', 'applied', 'interview', 'offer', 'rejected', 'archived'
] as const;

export type Status = typeof STATUSES[number];

export const VERDICTS = ['go', 'maybe', 'no'] as const;

export type Verdict = typeof VERDICTS[number];

export const PILES = ['go', 'maybe', 'unread', 'no'] as const;

export type Pile = typeof PILES[number];

export const APPLIED = ['applied', 'interview', 'offer'] as const;

export const WAITING = ['saved', ...APPLIED] as const;

export type Applied = Pick<Job, 'id' | 'title' | 'status' | 'applied_on'>;

export const ELIGIBLE = ['yes', 'unclear', 'no'] as const;

export type Eligible = typeof ELIGIBLE[number];

export const REMOTE = ['remote', 'hybrid', 'onsite', 'unclear'] as const;

export type Remote = typeof REMOTE[number];

export const HEATS = ['hot', 'warm', 'undated', 'cold', 'ghost'] as const;

export type Heat = typeof HEATS[number];

export const POSTINGS = ['open', 'closed'] as const;

export type Posting = typeof POSTINGS[number];

export const SORTS = ['score', 'newest'] as const;

export type Sort = typeof SORTS[number];

export const DRAFTS = [
    'cover', 'why', 'about', 'experience', 'pitch', 'message', 'resume',
    'prep', 'answer'
] as const;

export type DraftKind = typeof DRAFTS[number];

export type KitText = Exclude<DraftKind, 'answer'>;

export const KIT_TEXTS = DRAFTS.filter(kind => kind !== 'answer');

export type Kit = Partial<Record<KitText, string>>;

export const HAS = ['yes', 'partly', 'no'] as const;

export interface Requirement {
    text: string;
    has: typeof HAS[number];
}

export interface Tldr {
    company: string;
    work: string;
}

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
    applied_on: string | null;
    follow_up_on: string | null;
    kit: Kit | null;
}

export interface Job extends JobInput {
    id: string;
    source: string;
    external_id: string;
    posted_on: string | null;
    apply_by: string | null;
    company_site: string;
    client: Client | null;
    angles: string[];
    utc_researched_on: string | null;
    score: number | null;
    verdict: Verdict | null;
    tldr: Tldr | null;
    summary: string;
    pros: string[];
    cons: string[];
    blockers: string[];
    eligible: Eligible | null;
    remote: Remote | null;
    skills: string[];
    areas: string[];
    regions: Region[];
    seniority: Seniority | '';
    contract: Contract | '';
    hirer: Hirer | '';
    match: number | null;
    requirements: Requirement[];
    how_to_apply: string;
    heat: Heat | null;
    heat_why: HeatReason[];
    first_posted_on: string | null;
    via: string;
    pool: boolean;
    utc_missing_on: string | null;
    utc_last_seen_on: string | null;
    reposts: number;
    utc_closed_on: string | null;
    duplicate_of: string | null;
    practice: Practice | null;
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
    posting?: Posting;
    region?: Region;
    seniority?: Seniority;
    contract?: Contract;
    hirer?: Hirer;
    remote?: Remote;
    eligible?: Eligible;
    hideNo?: boolean;
    pile?: Pile;
    since?: string;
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
    rows: Job[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    counts: Record<Status, number>;
    piles: Record<Pile, number>;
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
    question: string;
}

export interface Draft {
    text: string;
    points: string[];
    missing: string[];
}

export interface SweepInput {
    maxScore: number;
}
