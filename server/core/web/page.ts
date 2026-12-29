import { renderPage } from './browser.js';
import { HttpError } from '../errors.js';
import { isGoneFromInhire } from './inhire.js';
import { postedIn, postingIn, saysClosed } from './posting.js';
import { toText } from './text.js';
import { bodyOf } from './http.js';
import { hasNoAddress, isOutside } from './address.js';

const MAX_CHARS = 30_000;
const MAX_BYTES = 10_000_000;
const MAX_HOPS = 5;
const MAX_READ = 8000;
const MAX_LINKS = 80;
const MIN_TEXT = 600;
const ABOUT_THEM = new RegExp([
    'resume', 'résumé', '\\bcv\\b', 'curr[ií]culo', 'about', 'sobre',
    'project', 'projeto', 'portfolio', 'experience', 'experi[eê]ncia', 'work'
].join('|'), 'i');
const MAX_ABOUT = 5;

interface Fetched {
    url: string;
    type: string;
    body: Buffer;
}

async function get(
    url: string, signal?: AbortSignal
): Promise<Fetched | null> {
    const timeout = AbortSignal.timeout(20_000);
    let at = url;
    try {
        for (let hop = 0; hop <= MAX_HOPS && isPublic(at); hop++) {
            if (!await isOutside(new URL(at).hostname)) {
                break;
            }
            const response = await fetch(at, {
                redirect: 'manual',
                signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
                headers: { 'User-Agent': 'pitjob' }
            });
            const next = response.headers.get('location');
            if (response.status >= 300 && response.status < 400 && next) {
                await response.body?.cancel();
                at = new URL(next, at).href;
                continue;
            }
            if (!response.ok) {
                if (response.status === 404 || response.status === 410) {
                    throw new HttpError('unreachable', 422, `${url} is gone`);
                }
                return null;
            }
            const body = await bodyOf(response, MAX_BYTES);
            return body && {
                url: at,
                type: response.headers.get('content-type') ?? '',
                body
            };
        }
        console.warn(`[page] ${url} is not read: it leads to ${at}`);
        return null;
    } catch (err) {
        if (err instanceof HttpError) {
            throw err;
        }
        signal?.throwIfAborted();
        if (await hasNoAddress(new URL(at).hostname)) {
            throw new HttpError('unreachable', 422, `${at} has no address`);
        }
        console.warn(`[page] ${url} did not answer`, err);
        return null;
    }
}

export async function readPosting(
    url: string, signal?: AbortSignal
): Promise<{ text: string; posted_on: string | null }> {
    const html = (await get(url, signal))?.body.toString() ?? '';
    const text = postingIn(html).slice(0, MAX_CHARS);
    return {
        text: text.length > MIN_TEXT ? text : '',
        posted_on: postedIn(html)
    };
}

export const readPage = async (
    url: string, signal?: AbortSignal
): Promise<string> => (await readPosting(url, signal)).text;

export async function readHtml(
    url: string, signal?: AbortSignal
): Promise<{ url: string; html: string } | null> {
    try {
        const page = await get(url, signal);
        return page && { url: page.url, html: page.body.toString() };
    } catch (err) {
        signal?.throwIfAborted();
        console.warn(`[page] ${url}`, err);
        return null;
    }
}

export const isLinkedIn = (url: string): boolean =>
    /(^|\.)linkedin\.com$/i.test(new URL(url).hostname);

const NO_PROGRAMS = /(^|\.)(?:linkedin\.com|freehire\.me)$/i;

const parts = (path: string): string[] => path.split('/').filter(Boolean);
const siteOf = (url: URL): string => url.hostname.replace(/^www\./, '');

export function ledBack(from: string, to: string): boolean {
    const [asked, got] = [new URL(from), new URL(to)];
    if (/[?&](?:error|not_found|invalid)=(?:true|1)\b/.test(got.search)) {
        return true;
    }
    const isSameSite = siteOf(asked) === siteOf(got)
        || siteOf(asked).endsWith(`.${siteOf(got)}`);
    const [before, after] = [parts(asked.pathname), parts(got.pathname)];
    return isSameSite && after.length < before.length
        && after.every((part, at) => part === before[at]);
}

export interface LinkState {
    gone: boolean;
    posted_on: string | null;
}

export async function checkLink(
    url: string, signal?: AbortSignal
): Promise<LinkState> {
    const state = { gone: false, posted_on: null };
    if (!isPublic(url) || NO_PROGRAMS.test(new URL(url).hostname)) {
        return state;
    }
    if (await isGoneFromInhire(url, signal)) {
        return { ...state, gone: true };
    }
    try {
        const page = await get(url, signal);
        const html = page?.body.toString() ?? '';
        return {
            gone: !!page && (ledBack(url, page.url) || saysClosed(html)),
            posted_on: postedIn(html)
        };
    } catch (err) {
        if (err instanceof HttpError) {
            return { ...state, gone: true };
        }
        throw err;
    }
}

export const isGone = async (
    url: string, signal?: AbortSignal
): Promise<boolean> => (await checkLink(url, signal)).gone;

export function isPublic(url: string): boolean {
    if (!URL.canParse(url)) {
        return false;
    }
    const { protocol, hostname } = new URL(url);
    const host = hostname.replace(/\.$/, '');
    return /^https?:$/.test(protocol)
        && host.includes('.')
        && !/^[\d.]+$|\.(local|internal|lan|home|localhost)$/i.test(host);
}

interface Link {
    text: string;
    url: string;
}

export function linksIn(html: string, base: string): Link[] {
    const links = new Map<string, Link>();
    for (const [, href = '', inside = ''] of html.matchAll(
        /<a\b[^>]*?\bhref=["']([^"'#]+)[^>]*>([\s\S]*?)<\/a>/gi
    )) {
        const address = toText(href);
        if (URL.canParse(address, base)) {
            const url = new URL(address, base).href;
            const text = toText(inside).replace(/\s+/g, ' ').slice(0, 100);
            if (isPublic(url) && text && !links.has(url)) {
                links.set(url, { text, url });
            }
        }
    }
    return [...links.values()];
}

export async function readLinks(
    url: string, signal?: AbortSignal
): Promise<{ text: string; links: Link[] } | null> {
    if (isLinkedIn(url)) {
        return null;
    }
    try {
        const page = await get(url, signal);
        if (!page || !/html|text|^$/.test(page.type)) {
            return null;
        }
        const html = page.body.toString();
        return {
            text: toText(html).slice(0, MAX_READ),
            links: linksIn(html, page.url).slice(0, MAX_LINKS)
        };
    } catch (err) {
        signal?.throwIfAborted();
        console.warn(`[page] ${url}`, err);
        return null;
    }
}

export interface Site {
    text: string;
    pdf?: string;
}

export async function readSite(url: string): Promise<Site> {
    let home: Fetched | null = null;
    try {
        home = await get(url);
    } catch (err) {
        console.warn(`[page] ${url}`, err);
    }
    if (!home) {
        return { text: '' };
    }
    if (home.type.includes('pdf')) {
        return { text: '', pdf: home.body.toString('base64') };
    }
    const plain = home.body.toString();
    const needsBrowser = toText(plain).length < MIN_TEXT;
    const html = needsBrowser ? await renderPage(home.url) || plain : plain;
    const { origin } = new URL(home.url);
    const more = linksIn(html, home.url).filter(link =>
        new URL(link.url).origin === origin
        && link.url !== home.url
        && !/\.(pdf|docx?|zip|png|jpe?g)$/i.test(link.url)
        && ABOUT_THEM.test(`${link.text} ${new URL(link.url).pathname}`)
    ).slice(0, MAX_ABOUT);
    const others = await Promise.all(more.map(async link => {
        try {
            if (needsBrowser) {
                return toText(await renderPage(link.url));
            }
            const page = await get(link.url);
            return page ? toText(page.body.toString()) : '';
        } catch (err) {
            console.warn(`[page] ${link.url}`, err);
            return '';
        }
    }));
    const text = [...new Set([toText(html), ...others])]
        .filter(Boolean).join('\n\n').slice(0, MAX_CHARS);
    return { text: text.length > MIN_TEXT ? text : '' };
}
