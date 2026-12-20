import { isLinkedIn, readPage } from '../../core/page.js';
import { boardSources } from '../../core/sources/index.js';
import type { FoundJob } from '../../core/sources/types.js';
import { boardOfLink, type BoardKind } from '../../../shared/boards.js';
import type { Profile } from '../../../shared/profile.js';
import { errorText, inParallel } from '../../core/util.js';

// What the web search brings is a lead: a link and a few words. Here
// each one is opened, without an AI, to drop the dead ones and to get
// the whole text for the scoring.

// The ones whose job links carry the id their API gives.
const KINDS: BoardKind[] = ['greenhouse', 'lever', 'ashby'];

/** "greenhouse:acme" for a link into a job board we can read whole. */
export function boardOf(url: string): string | null {
    const board = boardOfLink(url);
    return board && KINDS.includes(board.kind)
        ? board.id.toLowerCase()
        : null;
}

/** Without the tracking part, so the same job is the same link. */
export function cleanUrl(url: string): string {
    const clean = new URL(url);
    for (const name of [...clean.searchParams.keys()]) {
        // Greenhouse embeds keep the job in the query: "?gh_jid=123".
        if (!/^(gh_jid|id|jobid|job_id|jid)$/i.test(name)) {
            clean.searchParams.delete(name);
        }
    }
    clean.hash = '';
    return clean.toString();
}

export interface Verified {
    jobs: FoundJob[];
    /** Gone, closed, or not on the board any more. */
    dropped: number;
    /** Boards with an open job among the leads, as "kind:slug". */
    boards: string[];
}

const PAGES_AT_ONCE = 4;

export async function verify(
    leads: FoundJob[], profile: Profile, signal: AbortSignal
): Promise<Verified> {
    const jobs: FoundJob[] = [];
    const boards = new Set<string>();
    const byBoard = new Map<string, FoundJob[]>();
    for (const lead of leads) {
        const board = boardOf(lead.url) ?? '';
        byBoard.set(board, [...byBoard.get(board) ?? [], lead]);
    }
    let dropped = 0;

    await inParallel([...byBoard], PAGES_AT_ONCE, async ([board, group]) => {
        signal.throwIfAborted();
        if (!board) {
            return;
        }
        let open: FoundJob[];
        try {
            open = await boardSources(board)[0].find(profile, signal);
        } catch (err) {
            // A board that does not answer proves nothing: keep them.
            console.warn(`[verify] ${board}: ${errorText(err)}`);
            jobs.push(...group);
            return;
        }
        for (const lead of group) {
            const job = open.find(({ external_id }) =>
                lead.url.includes(external_id));
            if (job) {
                jobs.push({ ...job, external_id: job.url });
                boards.add(board);
            } else {
                dropped++;
            }
        }
    });

    await inParallel(byBoard.get('') ?? [], PAGES_AT_ONCE, async lead => {
        signal.throwIfAborted();
        // What the search showed of it is what there is.
        if (isLinkedIn(lead.url)) {
            jobs.push(lead);
            return;
        }
        try {
            const text = await readPage(lead.url, signal);
            // No text is a page that fills in with JavaScript: the
            // few words of the search are what there is.
            jobs.push(text.length > lead.description.length
                ? { ...lead, description: text.slice(0, 12_000) }
                : lead);
        } catch (err) {
            signal.throwIfAborted();
            // Only a page that is gone throws: see readPage.
            console.warn(`[verify] ${lead.url}: ${errorText(err)}`);
            dropped++;
        }
    });
    return { jobs, dropped, boards: [...boards] };
}
