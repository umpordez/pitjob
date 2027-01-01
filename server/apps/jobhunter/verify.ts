import { isGoneFromInhire } from '#core/crawler/inhire.js';
import { isLinkedIn, readPosting } from '#core/crawler/page.js';
import {
    boardOfLink, isRecent, LinkedPostings, postingOf, type FoundJob
} from '#core/crawler/job-sources/index.js';
import type { BoardKind } from '#shared/boards.js';
import { errorText, inParallel } from '#core/util.js';

const ANY_CASE: BoardKind[] = ['greenhouse', 'lever', 'ashby'];

export function boardOf(url: string): string | null {
    const board = boardOfLink(url);
    return board && ANY_CASE.includes(board.kind)
        ? board.id.toLowerCase()
        : board?.id ?? null;
}

export function cleanUrl(url: string): string {
    const clean = new URL(url);
    for (const name of [...clean.searchParams.keys()]) {
        if (!/^(gh_jid|id|jobid|job_id|jid)$/i.test(name)) {
            clean.searchParams.delete(name);
        }
    }
    clean.hash = '';
    return clean.toString();
}

interface Verified {
    jobs: FoundJob[];
    dropped: number;
    boards: string[];
}

const LINKS_AT_ONCE = 6;
const MAX_DESCRIPTION_CHARS = 12_000;

export async function verify(
    leads: FoundJob[], signal: AbortSignal
): Promise<Verified> {
    const postings = new LinkedPostings(signal);
    const jobs: FoundJob[] = [];
    await inParallel(leads, LINKS_AT_ONCE, async lead => {
        signal.throwIfAborted();
        const job = await openPosting(lead, postings, signal);
        if (job) {
            jobs.push(job);
        }
    });
    return {
        jobs,
        dropped: leads.length - jobs.length,
        boards: [...new Set(jobs.flatMap(({ url }) => boardOf(url) ?? []))]
    };
}

async function openPosting(
    lead: FoundJob, postings: LinkedPostings, signal: AbortSignal
): Promise<FoundJob | null> {
    if (isLinkedIn(lead.url)) {
        return lead;
    }
    try {
        const { job, isSure } = await postings.find(lead.url);
        if (job || isSure) {
            return job && {
                ...job, external_id: job.url,
                company: lead.company || job.company
            };
        }
    } catch (err) {
        signal.throwIfAborted();
        console.warn(`[verify] ${lead.url}: ${errorText(err)}`);
    }
    return readPage(lead, signal);
}

async function readPage(
    lead: FoundJob, signal: AbortSignal
): Promise<FoundJob | null> {
    try {
        if (await isGoneFromInhire(lead.url, signal)) {
            return null;
        }
        const { text, isRead, isGone, ...read } =
            await readPosting(lead.url, signal);
        if (!isRead) {
            return findOriginal(lead, signal);
        }
        const posted_on = read.posted_on ?? lead.posted_on;
        if (isGone || !isRecent(posted_on)) {
            return null;
        }
        return {
            ...lead, posted_on, apply_by: read.apply_by,
            description: text.length > lead.description.length
                ? text.slice(0, MAX_DESCRIPTION_CHARS)
                : lead.description
        };
    } catch (err) {
        signal.throwIfAborted();
        console.warn(`[verify] ${lead.url}: ${errorText(err)}`);
        return null;
    }
}

async function findOriginal(
    lead: FoundJob, signal: AbortSignal
): Promise<FoundJob | null> {
    const original = lead.company
        ? await postingOf([lead.company], lead.title, signal)
        : null;
    if (original) {
        return {
            ...original, external_id: original.url, company: lead.company
        };
    }
    return lead.posted_on && isRecent(lead.posted_on) ? lead : null;
}
