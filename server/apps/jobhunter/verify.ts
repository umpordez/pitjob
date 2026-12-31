import { isGone, isLinkedIn, readPosting } from '#core/crawler/page.js';
import {
    boardSources, datesOnBoard, isRecent, type FoundJob, boardOfLink
} from '#core/crawler/job-sources/index.js';
import type { BoardKind } from '#shared/boards.js';
import type { Profile } from '#shared/profile.js';
import { errorText, inParallel } from '#core/util.js';

const KINDS: BoardKind[] = ['greenhouse', 'lever', 'ashby'];

export function boardOf(url: string): string | null {
    const board = boardOfLink(url);
    return board && KINDS.includes(board.kind)
        ? board.id.toLowerCase()
        : null;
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
        const [source] = board ? boardSources(board) : [];
        if (!source) {
            return;
        }
        let open: FoundJob[];
        try {
            open = await source.find(profile, signal);
        } catch (err) {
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
        if (isLinkedIn(lead.url)) {
            jobs.push(lead);
            return;
        }
        try {
            if (await isGone(lead.url, signal)) {
                dropped++;
                return;
            }
            const { text, ...marked } = await readPosting(lead.url, signal);
            const read = marked.posted_on
                ? marked
                : await datesOnBoard(lead.url, signal);
            const posted_on = read.posted_on ?? lead.posted_on;
            const apply_by = marked.apply_by ?? read.apply_by;
            if (!isRecent(posted_on)) {
                dropped++;
                return;
            }
            jobs.push(text.length > lead.description.length
                ? {
                    ...lead, posted_on, apply_by,
                    description: text.slice(0, 12_000)
                }
                : { ...lead, posted_on, apply_by });
        } catch (err) {
            signal.throwIfAborted();
            console.warn(`[verify] ${lead.url}: ${errorText(err)}`);
            dropped++;
        }
    });
    return { jobs, dropped, boards: [...boards] };
}
