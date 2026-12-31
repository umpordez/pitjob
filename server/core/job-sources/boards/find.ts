import {
    BOARD_KINDS, boardOfLink, readBoard, readBoards, type Board, type BoardKind
} from '#shared/boards.js';
import type { Profile } from '#shared/profile.js';
import type { BoardFound } from '#shared/settings.js';
import { withoutLegalEnding } from '#shared/company.js';
import { lettersOnly, withoutParentheses } from '#shared/parser/clean.js';
import { errorText } from '#core/util.js';
import type { PostingDates } from '#core/web/posting.js';
import { mayFit } from '../fits.js';
import type { FoundJob, Source } from '../types.js';
import { BOARDS } from './index.js';

const MAX_BOARD_WAIT = 30_000;

async function readWhole(
    kind: BoardKind, slug: string, profile: Profile, signal: AbortSignal
): Promise<FoundJob[]> {
    const board = BOARDS[kind];
    const jobs: FoundJob[] = [];
    for (const job of await board.listJobs(slug, signal)) {
        jobs.push(mayFit(job.title, profile)
            ? await board.loadDetails(job, slug, signal)
            : job);
    }
    return jobs;
}

export function boardSources(boards: string): Source[] {
    return readBoards(boards).map(({ id, kind, slug, url }) => ({
        id,
        label: `${slug} (${kind})`,
        url,
        complete: true,
        find: (profile, signal) => readWhole(kind, slug, profile, signal)
    }));
}

export async function findBoards(
    text: string, signal: AbortSignal
): Promise<BoardFound[]> {
    const exact = readBoard(text) ?? boardOfLink(text);
    const ids = exact ? [exact.id] : namedLike(text);
    const found = await readBoardsWithJobs(ids, signal);
    return found.map(({ id, url, jobs }) => ({ id, url, jobs: jobs.length }));
}

const slugsOf = (name: string) => [
    name.replace(/[^\w.]+/g, '').replace(/_/g, ''),
    name.replace(/[^a-z0-9.]+/gi, '-').replace(/^-|-$/g, '')
].filter(Boolean);

function namedLike(company: string): string[] {
    const name = company.trim();
    const capital = name.charAt(0).toUpperCase() + name.slice(1);
    return [...new Set([
        ...slugsOf(name.toLowerCase()).flatMap(slug =>
            BOARD_KINDS.map(kind => `${kind}:${slug}`)),
        ...[...slugsOf(name), ...slugsOf(capital)]
            .map(slug => `lever:${slug}`)
    ])];
}

async function readBoardsWithJobs(
    ids: string[], signal: AbortSignal
): Promise<(Board & { jobs: FoundJob[] })[]> {
    const found = await Promise.all(readBoards(ids.join('\n')).map(
        async board => {
            try {
                return {
                    ...board,
                    jobs: await BOARDS[board.kind].listJobs(board.slug, signal)
                };
            } catch {
                return { ...board, jobs: [] };
            }
        }
    ));
    return found.filter(({ jobs }) => jobs.length > 0)
        .sort((a, b) => b.jobs.length - a.jobs.length);
}

const normalizedTitle = (title: string): string =>
    lettersOnly(withoutParentheses(title));

function guessesFor(company: string): string[] {
    const guesses = namedLike(withoutLegalEnding(company));
    const usual = guesses.filter(id =>
        id.startsWith('workable:')).at(-1);
    return guesses.filter(id =>
        !id.startsWith('workable:') || id === usual);
}

export function sameTitle(jobs: FoundJob[], title: string): FoundJob | null {
    const wanted = normalizedTitle(title);
    const alike = jobs.filter(job => normalizedTitle(job.title) === wanted);
    return alike.find(job => lettersOnly(job.title) === lettersOnly(title))
        ?? (alike.length === 1 ? alike[0] : null) ?? null;
}

export async function postingOf(
    names: string[], title: string, signal: AbortSignal
): Promise<FoundJob | null> {
    const guesses = [...new Set(names.flatMap(guessesFor))];
    const boards = await readBoardsWithJobs(guesses, signal);
    for (const { kind, slug, jobs } of boards) {
        const job = sameTitle(jobs, title);
        if (job) {
            return BOARDS[kind].loadDetails(job, slug, signal);
        }
    }
    return null;
}

async function postingAt(
    url: string, signal: AbortSignal
): Promise<FoundJob | null> {
    const board = boardOfLink(url);
    if (!board) {
        return null;
    }
    const { kind, slug } = board;
    const jobs = await BOARDS[kind].listJobs(slug, signal);
    const job = jobs.find(({ external_id }) => url.includes(external_id));
    return job ? BOARDS[kind].loadDetails(job, slug, signal) : null;
}

export async function datesOnBoard(
    url: string, signal = AbortSignal.timeout(MAX_BOARD_WAIT)
): Promise<PostingDates> {
    try {
        const job = await postingAt(url, signal);
        return {
            posted_on: job?.posted_on ?? null, apply_by: job?.apply_by ?? null
        };
    } catch (err) {
        console.warn(`[board] no dates for ${url}: ${errorText(err)}`);
        return { posted_on: null, apply_by: null };
    }
}

export async function ownBoard(
    company: string, known: string, titles: string[], signal: AbortSignal
): Promise<string | null> {
    const exact = readBoard(known) ?? boardOfLink(known);
    if (exact) {
        return (await readBoardsWithJobs([exact.id], signal))[0]?.id ?? null;
    }
    const wanted = new Set(titles.map(normalizedTitle));
    const found = await readBoardsWithJobs(guessesFor(company), signal);
    return found.find(({ jobs }) =>
        jobs.some(({ title }) => wanted.has(normalizedTitle(title)))
    )?.id ?? null;
}
