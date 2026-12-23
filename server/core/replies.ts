import { plainName, employerOf } from '../../shared/company.js';
import type { Job } from '../../shared/jobs.js';
import { APPLIED } from '../../shared/jobs.js';
import type { ReplyMatch } from '../../shared/replies.js';

export type Matchable = ReplyMatch & Pick<Job, 'company_site' | 'client'>;

const SENT_POINTS = 0.3;
const OWN_POSTING_POINTS = 0.2;
const SURE = 0.6;
const SHOWN = 8;

const wordsOf = (title: string) => new Set(
    title.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).filter(Boolean)
);

function sameTitle(asked: string, title: string): number {
    const wanted = wordsOf(asked);
    const had = wordsOf(title);
    const both = [...wanted].filter(word => had.has(word)).length;
    return both ? both * 2 / (wanted.size + had.size) : 0;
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
        .map(job => {
            const isSent = APPLIED.some(status => status === job.status);
            return {
                job, isSent,
                alike: sameTitle(title, job.title),
                extra: (isSent ? SENT_POINTS : 0)
                    + (plainName(job.company) === name
                        ? OWN_POSTING_POINTS
                        : 0)
            };
        })
        .sort((a, b) => b.alike + b.extra - a.alike - a.extra);
    const sent = ranked.filter(({ isSent }) => isSent);
    const [top] = ranked;
    const [only] = sent;
    const best = top && top.alike >= SURE
        ? top
        : !title && sent.length === 1 ? only : undefined;
    return {
        matches: ranked.slice(0, SHOWN).map(({ job }) => ({
            id: job.id,
            title: job.title,
            company: job.company,
            status: job.status,
            applied_on: job.applied_on,
            follow_up_on: job.follow_up_on
        })),
        best: best?.job.id ?? null
    };
}
