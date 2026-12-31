import { plainName } from '../company.js';
import { LATIN_COUNTRIES } from '../facts.js';
import { hostOf, isWebUrl, pathOf, uuidIn } from './links.js';
import { splitParentheses, withoutAccents, wordsOf } from './clean.js';
import type { Job } from '../jobs.js';

const PLACES_IN_TITLES = [
    'remote', 'hybrid', 'only', 'latam', 'latin america', 'americas',
    'worldwide', 'brazil', 'brasil', ...LATIN_COUNTRIES,
    'dominican republic', 'sao paulo', 'rio de janeiro', 'belo horizonte',
    'campinas', 'buenos aires', 'bogota', 'medellin', 'mexico city', 'cdmx',
    'guadalajara', 'santiago', 'lima'
];

type Posted = Pick<Job, 'title' | 'company' | 'client'>
    & Partial<Pick<Job, 'url'>>;

const LONGEST_PLACES_FIRST = [...PLACES_IN_TITLES]
    .sort((a, b) => b.length - a.length);

export const normalizedText = (text: string): string =>
    withoutAccents(text).toLowerCase();

const roleOf = (title: string): string => LONGEST_PLACES_FIRST.reduce(
    (role, place) => role.replaceAll(` ${place} `, ' '),
    ` ${wordsOf(title).join(' ')} `
).trim();

function freehireSlug(url: string): string {
    if (!isWebUrl(url) || hostOf(url) !== 'freehire.me') {
        return '';
    }
    const path = pathOf(url);
    return path[0] === 'jobs' || path.slice(0, 3).join('/') === 'api/v1/go'
        ? path.at(-1) ?? ''
        : '';
}

export const linkKey = (url: string): string => freehireSlug(url) || url;

interface Identity {
    posting: string;
    role: string;
    company: string;
    name: string;
    outside: string;
    inside: string;
    client: string;
}

function identityOf({ title, company, client, url = '' }: Posted): Identity {
    const [outside, inside] = splitParentheses(company);
    const [address = ''] = url.split('?');
    return {
        posting: uuidIn(address) || freehireSlug(url),
        role: roleOf(title),
        company: normalizedText(company).trim(),
        name: plainName(company),
        outside: plainName(outside),
        inside: plainName(inside),
        client: client ? plainName(client.name) : ''
    };
}

const isInsideOf = (a: Identity, b: Identity): boolean =>
    !!a.inside && a.inside === (b.outside || b.name);

const startsWithName = (a: Identity, b: Identity): boolean =>
    a.company === b.company || a.company.startsWith(`${b.company} `);

function isSameCompany(a: Identity, b: Identity): boolean {
    return isInsideOf(a, b) || isInsideOf(b, a)
        || (!!a.company && !!b.company
            && (startsWithName(a, b) || startsWithName(b, a)));
}

function isSameJob(a: Identity, b: Identity): boolean {
    if (a.posting && a.posting === b.posting) {
        return true;
    }
    return !!a.role && a.role === b.role
        && (!a.client || !b.client || a.client === b.client)
        && isSameCompany(a, b);
}

export const isVersion = (a: Posted, b: Posted): boolean =>
    isSameJob(identityOf(a), identityOf(b));

const ELIGIBLE_ORDER = { yes: 0, unclear: 1, no: 3 };

function rank(job: Job): number {
    return job.eligible ? ELIGIBLE_ORDER[job.eligible] : 2;
}

export function groupVersions<T extends Job>(jobs: T[]): T[][] {
    const groups: { head: Identity; jobs: T[] }[] = [];
    for (const job of jobs) {
        const identity = identityOf(job);
        const group = groups.find(({ head }) => isSameJob(head, identity));
        if (group) {
            group.jobs.push(job);
        } else {
            groups.push({ head: identity, jobs: [job] });
        }
    }
    return groups.map(group =>
        [...group.jobs].sort((a, b) => rank(a) - rank(b)));
}
