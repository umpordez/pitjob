import type { Profile } from '../../../shared/profile.js';

/** A job as a site gives it, before it is saved. */
export interface FoundJob {
    /** Stable on that site: its id, or the url when there is none. */
    external_id: string;
    url: string;
    title: string;
    company: string;
    location: string;
    salary: string;
    /** Plain text, no HTML. */
    description: string;
    /** "2026-12-31" */
    posted_on: string | null;
    /** The site marks it as a talent pool, not an opening. */
    pool?: boolean;
    /** "https://acme.com" */
    company_site?: string;
    /** The company's own board, "ashby:acme", when the site says it. */
    board?: string;
    /** Where the link ends up, when the site only passes it on. */
    via?: string;
}

/** A job site with a public API or feed: no login, no scraping. */
export interface Source {
    /** Saved in jobs.source. Lowercase, no spaces. */
    id: string;
    label: string;
    /** The site, for people. */
    url: string;
    /** Everything recent that could fit; the caller filters. */
    find(profile: Profile, signal: AbortSignal): Promise<FoundJob[]>;
    /**
     * The company's own board: it lists every open job, however old,
     * and what is gone from it is closed.
     */
    complete?: boolean;
}
