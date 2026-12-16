import { z } from 'zod';
import { plainName } from '../../../shared/company.js';
import { linkTo } from '../../../shared/facts.js';
import { readBoard, type BoardKind } from '../../../shared/boards.js';
import { markedPosting } from '../posting.js';
import { getText } from './http.js';
import { decodeEntities } from './text.js';

export interface Company {
    /** '' when the page does not say it. */
    name: string;
    /** "https://acme.com", or ''. */
    site: string;
}

/** Where a board says who the company is, and how to read it there. */
interface Page {
    url: (slug: string) => string;
    name: RegExp;
    site?: RegExp;
}

const PAGES: Partial<Record<BoardKind, Page>> = {
    ashby: {
        url: slug => `https://jobs.ashbyhq.com/${slug}`,
        name: /"organization":\{[^{}]*?"name":("(?:[^"\\]|\\.)*")/,
        site: /"organization":\{[^{}]*?"publicWebsite":("(?:[^"\\]|\\.)*")/
    },
    lever: {
        url: slug => `https://jobs.lever.co/${slug}`,
        name: /<title>([^<]+)<\/title>/,
        site: /<a href="([^"]+)">[^<]* Home Page/
    },
    gem: {
        url: slug => `https://jobs.gem.com/${slug}`,
        name: /<title>([^<]+?)(?: Careers)?<\/title>/
    },
    greenhouse: {
        url: slug => `https://job-boards.greenhouse.io/${slug}`,
        name: /"board":\{"name":("(?:[^"\\]|\\.)*")/,
        site: /"logo":\{"href":("(?:[^"\\]|\\.)*")/
    },
    workable: {
        url: slug => `https://apply.workable.com/api/v1/accounts/${slug}`,
        name: /"name":("(?:[^"\\]|\\.)*")/,
        site: /"url":("(?:[^"\\]|\\.)*")/
    }
};

/** A JSON string, or the text of an HTML page. */
function found(pattern: RegExp | undefined, text: string): string {
    const value = pattern?.exec(text)?.[1] ?? '';
    return (value.startsWith('"')
        ? JSON.parse(value) as string
        : decodeEntities(value)).trim();
}

// Where a company has a page that is not its site.
const NOT_THEIRS = new RegExp('(^|\\.)(?:facebook|twitter|x|instagram|youtube'
    + '|medium|notion|google|crunchbase|t|bit|linktr)'
    + '\\.(?:com|site|so|me|ly|ee)$', 'i');

/** Only the address of a site of their own, without the page. */
export function siteOf(url: string): string {
    const link = /^https?:\/\//i.test(url) ? linkTo(url) : null;
    // Some job sites cut the address short: "https://acme.".
    const isWhole = /\.[a-z0-9-]{2,}$/.test(link?.host ?? '');
    if (link?.kind !== 'site' || !isWhole || NOT_THEIRS.test(link.host)) {
        return '';
    }
    return new URL(url).origin;
}

export function parseCompany(kind: BoardKind, page: string): Company {
    return {
        name: found(PAGES[kind]?.name, page),
        site: siteOf(found(PAGES[kind]?.site, page))
    };
}

/** null for the boards that say nothing more than their jobs do. */
export async function readCompany(
    board: string, signal: AbortSignal
): Promise<Company | null> {
    const { kind, slug } = readBoard(board) ?? {};
    const page = kind && PAGES[kind];
    return page
        ? parseCompany(kind, await getText(
            page.url(encodeURIComponent(slug!)), signal
        ))
        : null;
}

const ENDINGS = 'com|io|ai|co|dev|net|org|app|tech|me|so|xyz|us|uk|eu|br'
    + '|com\\.br|co\\.uk|health|finance|software';
const DOMAIN = new RegExp(
    `\\b([a-z0-9][a-z0-9-]*)\\.(${ENDINGS})(?![a-z0-9-]|\\.[a-z0-9])`, 'gi'
);

/**
 * The site of the company, when the posting has a link or an email with
 * its name: "jobs@acme.io" is enough for Acme. Any other address in
 * there can be a tool, a client or an investor.
 */
export function siteIn(text: string, company: string): string {
    const names = [
        plainName(company), company.toLowerCase().replace(/[^a-z0-9]+/g, '')
    ].filter(name => name.length > 2);
    for (const [, name, ending] of text.matchAll(DOMAIN)) {
        if (names.includes(name.toLowerCase().replace(/-/g, ''))) {
            return siteOf(`https://${name}.${ending}`.toLowerCase());
        }
    }
    return '';
}

const employer = z.object({
    hiringOrganization: z.object({
        name: z.string().nullish(),
        sameAs: z.union([z.string(), z.array(z.string())]).nullish(),
        url: z.string().nullish()
    })
});

/**
 * Who hires, in the data that the page of a posting carries for Google.
 * Some job sites put their own address where the company's should be.
 */
export function employerIn(html: string, page: string): Company {
    const { data } = employer.safeParse(markedPosting(html));
    const { name, sameAs, url } = data?.hiringOrganization ?? {};
    const here = linkTo(page)?.host;
    return {
        name: decodeEntities(name ?? '').trim(),
        site: [sameAs, url].flat().map(link => siteOf(link ?? ''))
            .find(site => site && linkTo(site)?.host !== here) ?? ''
    };
}
