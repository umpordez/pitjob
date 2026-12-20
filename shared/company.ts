/** What the AI found on the web. '' for what it did not find. */
export interface About {
    /** "https://acme.com" */
    site: string;
    what: string;
    size: string;
    founded: string;
    /** Where it is based. */
    base: string;
    /** Funding, owners, revenue. */
    money: string;
    /** Where and how it hires people who work remotely. */
    hiring: string;
    /** What people who worked there say. */
    reviews: string;
    /** Layoffs, late payments, signs of a scam. */
    watch: string;
    /** The pages this rests on. */
    links: string[];
}

/** In the order they show. Each has a text under `company` in i18n. */
export const ABOUT_FACTS = [
    'what', 'hiring', 'reviews', 'watch', 'size', 'money', 'base', 'founded'
] as const;

/** "Acme, Inc." and "acme" are one company. */
export const plainName = (company: string): string => company.toLowerCase()
    .replace(/\b(?:inc|llc|ltd|corp|technology|technologies|labs)\b/g, '')
    .replace(/[^a-z0-9]+/g, '');

/** Who the work is for, when who posts the job is an agency. */
export interface Client {
    name: string;
    /** "https://acme.com", or '' when not known. */
    site: string;
    /** Named in the posting, or found on the web by what it tells. */
    how: 'said' | 'found';
    /** What it rests on, for the person to judge. '' when said. */
    why: string;
}

interface Posted {
    company: string;
    company_site: string;
    client: Client | null;
}

/** The company someone would work for, as far as it is known. */
export function employerOf(job: Posted): { name: string; site: string } {
    return job.client
        ? { name: job.client.name, site: job.client.site }
        : { name: job.company, site: job.company_site };
}
