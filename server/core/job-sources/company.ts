import { z } from 'zod';
import { plainName } from '../../shared/company.js';
import { linkTo } from '../../shared/facts.js';
import { readBoard, type BoardKind } from '../../shared/boards.js';
import { markedPosting } from '../web/posting.js';
import { getText } from '../web/http.js';
import { askingAs } from '../web/request.js';
import { decodeEntities } from '../web/text.js';

export interface Company {
    name: string;
    site: string;
}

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

function found(pattern: RegExp | undefined, text: string): string {
    const value = pattern?.exec(text)?.[1] ?? '';
    return (value.startsWith('"')
        ? JSON.parse(value) as string
        : decodeEntities(value)).trim();
}

const NOT_THEIRS = new RegExp('(^|\\.)(?:facebook|twitter|x|instagram|youtube'
    + '|medium|notion|google|crunchbase|t|bit|linktr)'
    + '\\.(?:com|site|so|me|ly|ee)$', 'i');

export function siteOf(url: string): string {
    const link = /^https?:\/\//i.test(url) ? linkTo(url) : null;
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

export async function readCompany(
    board: string, signal: AbortSignal
): Promise<Company | null> {
    const found = readBoard(board);
    const page = found && PAGES[found.kind];
    return page
        ? parseCompany(found.kind, await askingAs(
            { source: found.id, event: 'CompanyBoardRequest' },
            () => getText(page.url(encodeURIComponent(found.slug)), signal)
        ))
        : null;
}

const ENDINGS = 'com|io|ai|co|dev|net|org|app|tech|me|so|xyz|us|uk|eu|br'
    + '|com\\.br|co\\.uk|health|finance|software';
const DOMAIN = new RegExp(
    `\\b([a-z0-9][a-z0-9-]*)\\.(${ENDINGS})(?![a-z0-9-]|\\.[a-z0-9])`, 'gi'
);

export function siteIn(text: string, company: string): string {
    const names = [
        plainName(company), company.toLowerCase().replace(/[^a-z0-9]+/g, '')
    ].filter(name => name.length > 2);
    for (const [, name = '', ending = ''] of text.matchAll(DOMAIN)) {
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
