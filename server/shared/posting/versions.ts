import { plainName } from '../company.js';
import type { Job } from '../jobs.js';

type Posted = Pick<Job, 'title' | 'company' | 'client'>
    & Partial<Pick<Job, 'url'>>;

const POSTING_ID =
    /.*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/;

const PLACES = new RegExp(`\\b(?:${[
    'remote', 'hybrid', 'only', 'latam', 'latin america', 'americas',
    'worldwide', 'brazil', 'brasil', 'mexico', 'colombia', 'argentina',
    'chile', 'peru', 'uruguay', 'paraguay', 'ecuador', 'costa rica',
    'dominican republic', 'panama', 'sao paulo', 'rio de janeiro',
    'belo horizonte', 'campinas', 'buenos aires', 'bogota', 'medellin',
    'mexico city', 'cdmx', 'guadalajara', 'santiago', 'lima'
].sort((a, b) => b.length - a.length).join('|')})\\b`, 'g');

export const normalizedText = (text: string): string =>
    text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function roleOf(title: string): string {
    return normalizedText(title).replace(PLACES, ' ')
        .replace(/[^a-z0-9+#.]+/g, ' ').trim();
}

const namesOf = (company: string): string[] => {
    const [, outside = '', inside = ''] =
        /^([^(]+)\(([^)]+)\)\s*$/.exec(company) ?? [];
    return [outside, inside].map(plainName);
};

function isSwapped(a: string, b: string): boolean {
    const [outside, inside] = namesOf(a);
    const [other, within] = namesOf(b);
    return (!!inside && inside === (other || plainName(b)))
        || (!!within && within === (outside || plainName(a)));
}

function sameCompany(a: string, b: string): boolean {
    if (isSwapped(a, b)) {
        return true;
    }
    const [short = '', long = ''] = [normalizedText(a).trim(), normalizedText(b).trim()]
        .sort((x, y) => x.length - y.length);
    return !!short && (long === short || long.startsWith(`${short} `));
}

function sameClient({ client: a }: Posted, { client: b }: Posted): boolean {
    return !a || !b || plainName(a.name) === plainName(b.name);
}

const FREEHIRE = /^https:\/\/freehire\.me\/(?:jobs|api\/v1\/go)\/([^/?#]+)/;

const postingId = ({ url = '' }: Posted): string =>
    url.toLowerCase().split('?')[0]?.match(POSTING_ID)?.[1]
        ?? FREEHIRE.exec(url)?.[1] ?? '';

export const linkKey = (url: string): string =>
    FREEHIRE.exec(url)?.[1] ?? url;

export function isVersion(a: Posted, b: Posted): boolean {
    if (postingId(a) && postingId(a) === postingId(b)) {
        return true;
    }
    return sameCompany(a.company, b.company) && sameClient(a, b)
        && !!roleOf(a.title) && roleOf(a.title) === roleOf(b.title);
}

const ELIGIBLE_ORDER = { yes: 0, unclear: 1, no: 3 };

function rank(job: Job): number {
    return job.eligible ? ELIGIBLE_ORDER[job.eligible] : 2;
}

export function groupVersions<T extends Job>(jobs: T[]): T[][] {
    const groups: T[][] = [];
    for (const job of jobs) {
        const group = groups.find(([head]) => head && isVersion(head, job));
        if (group) {
            group.push(job);
        } else {
            groups.push([job]);
        }
    }
    return groups.map(group =>
        [...group].sort((a, b) => rank(a) - rank(b)));
}
