import { plainName, employerOf } from '#shared/company.js';
import { wordsOf } from '#shared/parser/clean.js';
import { APPLIED, type Job, type Status } from '#shared/jobs.js';
import type { ReplyMatch } from '#shared/replies.js';

export type Matchable = ReplyMatch & Pick<Job, 'company_site' | 'client'>;

const SENT_POINTS = 0.3;
const OWN_POSTING_POINTS = 0.2;
const MIN_SURE_MATCH = 0.6;
const MAX_MATCHES = 8;

function sameTitle(asked: string, title: string): number {
    const wanted = new Set(wordsOf(asked));
    const had = new Set(wordsOf(title));
    const both = [...wanted].filter(word => had.has(word)).length;
    return both ? both * 2 / (wanted.size + had.size) : 0;
}

export const isSent = (status: Status): boolean =>
    APPLIED.some(one => one === status);

interface Ranked {
    job: Matchable;
    alike: number;
    extra: number;
}

function surestOf(ranked: Ranked[], title: string): Matchable | undefined {
    const [top] = ranked;
    if (top && top.alike >= MIN_SURE_MATCH) {
        return top.job;
    }
    const sent = ranked.filter(({ job }) => isSent(job.status));
    return !title && sent.length === 1 ? sent[0]?.job : undefined;
}

export function matchReply(
    { company, title }: { company: string; title: string }, jobs: Matchable[]
): { matches: ReplyMatch[]; best: string | null } {
    const name = plainName(company);
    if (!name) {
        return { matches: [], best: null };
    }
    const ranked = jobs
        .filter(job => [job.company, employerOf(job).name]
            .some(one => plainName(one) === name))
        .map(job => ({
            job,
            alike: sameTitle(title, job.title),
            extra: (isSent(job.status) ? SENT_POINTS : 0)
                + (plainName(job.company) === name ? OWN_POSTING_POINTS : 0)
        }))
        .sort((a, b) => b.alike + b.extra - a.alike - a.extra);
    return {
        matches: ranked.slice(0, MAX_MATCHES).map(({ job }) => ({
            id: job.id,
            title: job.title,
            company: job.company,
            status: job.status,
            applied_on: job.applied_on
        })),
        best: surestOf(ranked, title)?.id ?? null
    };
}
