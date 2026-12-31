import { lettersOnly, splitOn } from './parser/clean.js';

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

const LEGAL_ENDINGS = ['inc', 'llc', 'ltd', 'corp'];
const NAME_ENDINGS = [
    ...LEGAL_ENDINGS, 'technology', 'technologies', 'labs'
];

export const plainName = (company: string): string => lettersOnly(
    splitOn(company.toLowerCase(), [' ', '.', ',', '-', '(', ')', '/', '&'])
        .filter(word => !NAME_ENDINGS.includes(word)).join('')
);

export function withoutLegalEnding(company: string): string {
    const words = company.trim().split(' ');
    const ending = lettersOnly(words.at(-1) ?? '');
    if (words.length < 2 || !LEGAL_ENDINGS.includes(ending)) {
        return company;
    }
    const name = words.slice(0, -1).join(' ').trim();
    return name.endsWith(',') ? name.slice(0, -1) : name;
}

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
