import { renderPage } from './browser.js';
import { HttpError } from './errors.js';
import { postingIn } from './posting.js';
import { toText } from './sources/index.js';

const MAX_CHARS = 30_000;
const MAX_BYTES = 10_000_000;
const MAX_HOPS = 5;
// What one page of a search adds to the conversation with the AI.
const MAX_READ = 8000;
const MAX_LINKS = 80;
// Less than this is a page that fills in with JavaScript.
const MIN_TEXT = 600;
// The other pages of a personal site worth reading.
const ABOUT_THEM = new RegExp([
    'resume', 'résumé', '\\bcv\\b', 'curr[ií]culo', 'about', 'sobre',
    'project', 'projeto', 'portfolio', 'experience', 'experi[eê]ncia', 'work'
].join('|'), 'i');
const MAX_ABOUT = 5;

interface Fetched {
    /** After the redirects. */
    url: string;
    type: string;
    body: Buffer;
}

/** null when it is more than a page has any reason to be. */
async function bodyOf(response: Response): Promise<Buffer | null> {
    const parts: Uint8Array[] = [];
    let size = 0;
    // As it comes, and not all at once: a page can go on forever.
    for await (const part of response.body ?? []) {
        size += part.length;
        if (size > MAX_BYTES) {
            return null;
        }
        parts.push(part);
    }
    return Buffer.concat(parts);
}

async function get(
    url: string, signal?: AbortSignal
): Promise<Fetched | null> {
    const timeout = AbortSignal.timeout(20_000);
    let at = url;
    try {
        // Each redirect by hand, to see where it leads: an address on
        // the web can send to one on this computer or its network.
        for (let hop = 0; hop <= MAX_HOPS && isPublic(at); hop++) {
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
            const body = await bodyOf(response);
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
        console.warn(`[page] ${url} did not answer`, err);
        return null;
    }
}

/**
 * The posting in a page, or '' when it has close to none: many career
 * pages only fill in with JavaScript.
 */
export async function readPage(
    url: string, signal?: AbortSignal
): Promise<string> {
    const page = await get(url, signal);
    const text = page
        ? postingIn(page.body.toString()).slice(0, MAX_CHARS) : '';
    return text.length > MIN_TEXT ? text : '';
}

/** A page as it is, and where its address led. null without one. */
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

/** Refuses programs, so it is never fetched. */
export const isLinkedIn = (url: string): boolean =>
    /(^|\.)linkedin\.com$/i.test(new URL(url).hostname);

// Programs are not welcome there: their links are never opened.
const NO_PROGRAMS = /(^|\.)(?:linkedin\.com|freehire\.me)$/i;

const parts = (path: string): string[] => path.split('/').filter(Boolean);
const siteOf = (url: URL): string => url.hostname.replace(/^www\./, '');

/**
 * An address that sent back to the list it was on, as the applicant
 * systems do with a job that closed: "/acme/jobs/123" to "/acme".
 */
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

/**
 * A posting that is no longer where its link leads. A page that does
 * not answer, or that refuses programs, proves nothing.
 */
export async function isGone(
    url: string, signal?: AbortSignal
): Promise<boolean> {
    if (!isPublic(url) || NO_PROGRAMS.test(new URL(url).hostname)) {
        return false;
    }
    try {
        const page = await get(url, signal);
        return !!page && ledBack(url, page.url);
    } catch (err) {
        // Only a page that is gone throws this: see `get`.
        if (err instanceof HttpError) {
            return true;
        }
        throw err;
    }
}

/** On the web, and not on this computer or its network. */
export function isPublic(url: string): boolean {
    if (!URL.canParse(url)) {
        return false;
    }
    const { protocol, hostname } = new URL(url);
    // "localhost." is localhost too.
    const host = hostname.replace(/\.$/, '');
    return /^https?:$/.test(protocol)
        && host.includes('.')
        && !/^[\d.]+$|\.(local|internal|lan|home|localhost)$/i.test(host);
}

interface Link {
    text: string;
    url: string;
}

/** The links of a page, whole, each address once. */
export function linksIn(html: string, base: string): Link[] {
    const links = new Map<string, Link>();
    for (const [, href, inside] of html.matchAll(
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

/** A page for the AI to read in a search, with where it can go next. */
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

/** What a resume on the web turned out to be. */
export interface Site {
    /** Empty when the page has no text of its own. */
    text: string;
    /** The file in base64, when the address is of a PDF. */
    pdf?: string;
}

/**
 * Someone's own site: the page, and the ones it links to about them and
 * their work.
 */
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
    // Half empty without scripts: the browser shows it as it is.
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
    // A site with one page gives the same text at every address.
    const text = [...new Set([toText(html), ...others])]
        .filter(Boolean).join('\n\n').slice(0, MAX_CHARS);
    return { text: text.length > MIN_TEXT ? text : '' };
}
