import type { Job } from './jobs.js';

// Companies post one opening once per country: "Senior Engineer
// (Brazil)", "Senior Engineer (Colombia)". To read, that is one job.

const PLACES = new RegExp(`\\b(?:${[
    'remote', 'hybrid', 'only', 'latam', 'latin america', 'americas',
    'worldwide', 'brazil', 'brasil', 'mexico', 'colombia', 'argentina',
    'chile', 'peru', 'uruguay', 'paraguay', 'ecuador', 'costa rica',
    'dominican republic', 'panama', 'sao paulo', 'rio de janeiro',
    'belo horizonte', 'campinas', 'buenos aires', 'bogota', 'medellin',
    'mexico city', 'cdmx', 'guadalajara', 'santiago', 'lima'
].sort((a, b) => b.length - a.length).join('|')})\\b`, 'g');

const plain = (text: string) =>
    text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The title without the places in it. */
function roleOf(title: string): string {
    return plain(title).replace(PLACES, ' ')
        .replace(/[^a-z0-9+#.]+/g, ' ').trim();
}

/** "Acme" and "Acme Technology" are the same company. */
function sameCompany(a: string, b: string): boolean {
    const [short, long] = [plain(a).trim(), plain(b).trim()]
        .sort((x, y) => x.length - y.length);
    return !!short && (long === short || long.startsWith(`${short} `));
}

// Among the versions, the one they can be hired for goes first.
const ELIGIBLE_ORDER = { yes: 0, unclear: 1, no: 3 };

function rank(job: Job): number {
    return job.eligible ? ELIGIBLE_ORDER[job.eligible] : 2;
}

/**
 * Puts the versions of a job together, each group where its first one
 * was, the best version to open at the front.
 */
export function groupVersions<T extends Job>(jobs: T[]): T[][] {
    const groups: { role: string; jobs: T[] }[] = [];
    for (const job of jobs) {
        const role = roleOf(job.title);
        const group = role && groups.find(other => other.role === role
            && sameCompany(other.jobs[0].company, job.company));
        if (group) {
            group.jobs.push(job);
        } else {
            groups.push({ role, jobs: [job] });
        }
    }
    return groups.map(group =>
        [...group.jobs].sort((a, b) => rank(a) - rank(b)));
}
