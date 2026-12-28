import {
    BOARD_KINDS, boardOfLink, readBoard, readBoards, type BoardKind
} from '../../../../shared/boards.js';
import type { Profile } from '../../../../shared/profile.js';
import type { BoardFound } from '../../../../shared/settings.js';
import { getJson } from '../../web/http.js';
import type { FoundJob, Source } from '../types.js';
import { BOARDS } from './index.js';

async function readKind(
    kind: BoardKind, slug: string, signal: AbortSignal
): Promise<FoundJob[]> {
    const { api, spare, parse } = BOARDS[kind];
    const name = encodeURIComponent(slug);
    let data: unknown;
    try {
        data = await getJson(api(name), signal);
    } catch (err) {
        if (!spare || signal.aborted) {
            throw err;
        }
        data = await getJson(spare(name), signal);
    }
    return parse(data, slug);
}

export function boardSources(boards: string): Source[] {
    return readBoards(boards).map(({ id, kind, slug, url }) => ({
        id,
        label: `${slug} (${kind})`,
        url,
        complete: true,
        find: (_profile, signal) => readKind(kind, slug, signal)
    }));
}

export async function findBoards(
    text: string, signal: AbortSignal
): Promise<BoardFound[]> {
    const exact = readBoard(text) ?? boardOfLink(text);
    const found = await read(exact ? [exact.id] : namedLike(text), signal);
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

async function read(
    ids: string[], signal: AbortSignal
): Promise<{ id: string; url: string; jobs: FoundJob[] }[]> {
    const found = await Promise.all(boardSources(ids.join('\n')).map(
        async ({ id, url, find }) => {
            try {
                return { id, url, jobs: await find({} as Profile, signal) };
            } catch {
                return { id, url, jobs: [] };
            }
        }
    ));
    return found.filter(({ jobs }) => jobs.length > 0)
        .sort((a, b) => b.jobs.length - a.jobs.length);
}

const plain = (title: string) => title.toLowerCase()
    .replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '');

function guessesFor(company: string): string[] {
    const guesses = namedLike(
        company.replace(/[,.]?\s+(?:inc|llc|ltd|corp)\.?$/i, '')
    );
    const usual = guesses.filter(id =>
        id.startsWith('workable:')).at(-1);
    return guesses.filter(id =>
        !id.startsWith('workable:') || id === usual);
}

export function sameTitle(jobs: FoundJob[], title: string): FoundJob | null {
    const whole = (text: string) =>
        text.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const alike = jobs.filter(job => plain(job.title) === plain(title));
    return alike.find(job => whole(job.title) === whole(title))
        ?? (alike.length === 1 ? alike[0] : null) ?? null;
}

export async function postingOf(
    names: string[], title: string, signal: AbortSignal
): Promise<FoundJob | null> {
    const guesses = [...new Set(names.flatMap(guessesFor))];
    for (const { jobs } of await read(guesses, signal)) {
        const job = sameTitle(jobs, title);
        if (job) {
            return job;
        }
    }
    return null;
}

export async function ownBoard(
    company: string, known: string, titles: string[], signal: AbortSignal
): Promise<string | null> {
    const exact = readBoard(known) ?? boardOfLink(known);
    if (exact) {
        return (await read([exact.id], signal))[0]?.id ?? null;
    }
    const wanted = new Set(titles.map(plain));
    const found = await read(guessesFor(company), signal);
    return found.find(({ jobs }) =>
        jobs.some(({ title }) => wanted.has(plain(title))))?.id ?? null;
}
