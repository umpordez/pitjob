import { z } from 'zod';
import { plainName } from '#shared/company.js';
import { isHostOf, linkTo } from '#shared/parser/links.js';
import { lettersOnly } from '#shared/parser/clean.js';
import { readBoard, type BoardKind } from '#shared/boards.js';
import { markedPosting } from '../web/posting.js';
import { getText } from '../web/http.js';
import { askingAs } from '../web/request.js';
import { decodeEntities } from '../web/text.js';

export interface Company {
    name: string;
    site: string;
}

type Reader = (page: string) => string;

interface Page {
    url: (slug: string) => string;
    name: Reader;
    site?: Reader;
}

function textAfter(page: string, marks: string[]): string {
    let at = 0;
    for (const mark of marks) {
        const start = page.indexOf(mark, at);
        if (start < 0) {
            return '';
        }
        at = start + mark.length;
    }
    return page.slice(at);
}

function closingQuote(text: string): number {
    let at = 1;
    while (at < text.length && text[at] !== '"') {
        at += text[at] === '\\' ? 2 : 1;
    }
    return at;
}

const jsonText = (...marks: string[]): Reader => page => {
    const text = textAfter(page, marks);
    return text.startsWith('"')
        ? JSON.parse(text.slice(0, closingQuote(text) + 1)) as string
        : '';
};

const pageTitle: Reader = page =>
    decodeEntities(textAfter(page, ['<title>']).split('<')[0] ?? '');

const homeLink: Reader = page => {
    const [before = ''] = page.split(' Home Page');
    const [link = ''] = before.split('<a href="').slice(-1);
    return decodeEntities(link.split('"')[0] ?? '');
};

const withoutCareers: Reader = title =>
    title.endsWith(' Careers') ? title.slice(0, -' Careers'.length) : title;

const PAGES: Partial<Record<BoardKind, Page>> = {
    ashby: {
        url: slug => `https://jobs.ashbyhq.com/${slug}`,
        name: jsonText('"organization":{', '"name":'),
        site: jsonText('"organization":{', '"publicWebsite":')
    },
    lever: {
        url: slug => `https://jobs.lever.co/${slug}`,
        name: pageTitle,
        site: homeLink
    },
    gem: {
        url: slug => `https://jobs.gem.com/${slug}`,
        name: page => withoutCareers(pageTitle(page))
    },
    greenhouse: {
        url: slug => `https://job-boards.greenhouse.io/${slug}`,
        name: jsonText('"board":{"name":'),
        site: jsonText('"logo":{"href":')
    },
    workable: {
        url: slug => `https://apply.workable.com/api/v1/accounts/${slug}`,
        name: jsonText('"name":'),
        site: jsonText('"url":')
    }
};

const NOT_COMPANY_SITES = [
    'facebook.com', 'twitter.com', 'x.com', 'instagram.com', 'youtube.com',
    'medium.com', 'notion.com', 'notion.site', 'notion.so', 'google.com',
    'crunchbase.com', 't.me', 'bit.ly', 'linktr.ee'
];

export function siteOf(url: string): string {
    const link = linkTo(url);
    return link?.kind === 'site' && link.host.includes('.')
        && !isHostOf(link.host, NOT_COMPANY_SITES)
        ? new URL(url).origin
        : '';
}

export function parseCompany(kind: BoardKind, page: string): Company {
    return {
        name: PAGES[kind]?.name(page).trim() ?? '',
        site: siteOf(PAGES[kind]?.site?.(page) ?? '')
    };
}

export async function readCompany(
    board: string, signal: AbortSignal
): Promise<Company | null> {
    const found = readBoard(board);
    const page = found && PAGES[found.kind];
    if (!page) {
        return null;
    }
    return parseCompany(found.kind, await askingAs(
        { source: found.id, event: 'CompanyBoardRequest' },
        () => getText(page.url(encodeURIComponent(found.slug)), signal)
    ));
}

const ENDINGS = [
    'com.br', 'co.uk', 'com', 'io', 'ai', 'co', 'dev', 'net', 'org', 'app',
    'tech', 'me', 'so', 'xyz', 'us', 'uk', 'eu', 'br', 'health', 'finance',
    'software'
];

const addressesIn = (text: string): string[] =>
    text.toLowerCase().split(/[^a-z0-9.-]+/).filter(word =>
        word.includes('.'));

function domainOf(address: string): { name: string; ending: string } | null {
    const host = address.endsWith('.') ? address.slice(0, -1) : address;
    const ending = ENDINGS.find(one => host.endsWith(`.${one}`));
    if (!ending) {
        return null;
    }
    const name = host.slice(0, -ending.length - 1).split('.').at(-1) ?? '';
    return { name, ending };
}

export function siteIn(text: string, company: string): string {
    const names = [plainName(company), lettersOnly(company)]
        .filter(name => name.length > 2);
    const domain = addressesIn(text).map(domainOf)
        .find(found => found && names.includes(lettersOnly(found.name)));
    return domain ? siteOf(`https://${domain.name}.${domain.ending}`) : '';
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
    const pageHost = linkTo(page)?.host;
    return {
        name: decodeEntities(name ?? '').trim(),
        site: [sameAs, url].flat().map(link => siteOf(link ?? ''))
            .find(site => site && linkTo(site)?.host !== pageHost) ?? ''
    };
}
