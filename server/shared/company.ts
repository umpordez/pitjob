export interface About {
    site: string;
    what: string;
    size: string;
    founded: string;
    base: string;
    money: string;
    hiring: string;
    reviews: string;
    watch: string;
    links: string[];
}

export interface Interview {
    company: string;
    url: string;
    steps: string;
}

export const ABOUT_FACTS = [
    'what', 'hiring', 'reviews', 'watch', 'size', 'money', 'base', 'founded'
] as const;

export const plainName = (company: string): string => company.toLowerCase()
    .replace(/\b(?:inc|llc|ltd|corp|technology|technologies|labs)\b/g, '')
    .replace(/[^a-z0-9]+/g, '');

export interface Client {
    name: string;
    site: string;
    how: 'said' | 'found';
    why: string;
}

interface Posted {
    company: string;
    company_site: string;
    client: Client | null;
}

export function employerOf(job: Posted): { name: string; site: string } {
    return job.client
        ? { name: job.client.name, site: job.client.site }
        : { name: job.company, site: job.company_site };
}
