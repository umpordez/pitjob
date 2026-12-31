import { readBoard, type Board, type BoardKind } from '#shared/boards.js';
import { hostOf, isWebUrl, pathOf } from '#shared/parser/links.js';

interface SlugInPath {
    kind: BoardKind;
    hosts: string[];
    notSlugs?: string[];
}

const SLUG_IN_PATH: SlugInPath[] = [
    {
        kind: 'greenhouse',
        hosts: [
            'boards.greenhouse.io', 'boards.eu.greenhouse.io',
            'job-boards.greenhouse.io', 'job-boards.eu.greenhouse.io'
        ],
        notSlugs: ['embed']
    },
    { kind: 'lever', hosts: ['jobs.lever.co', 'jobs.eu.lever.co'] },
    { kind: 'ashby', hosts: ['jobs.ashbyhq.com'] },
    {
        kind: 'workable', hosts: ['apply.workable.com'],
        notSlugs: ['j', 'api']
    },
    { kind: 'rippling', hosts: ['ats.rippling.com'] },
    {
        kind: 'smartrecruiters',
        hosts: ['jobs.smartrecruiters.com', 'careers.smartrecruiters.com'],
        notSlugs: ['ni']
    },
    { kind: 'gem', hosts: ['jobs.gem.com'] },
    { kind: 'manatal', hosts: ['careers-page.com'] }
];

const SLUG_IN_HOST: [BoardKind, string][] = [
    ['recruitee', '.recruitee.com'], ['breezy', '.breezy.hr'],
    ['teamtailor', '.teamtailor.com'], ['manatal', '.careers-page.com']
];
const NOT_COMPANIES = ['app', 'support'];

const isLocale = (part: string): boolean =>
    part.length === 5 && part[2] === '-';

function slugInPath(url: string): Board | null {
    const host = hostOf(url);
    const board = SLUG_IN_PATH.find(({ hosts }) => hosts.includes(host));
    const [slug = ''] = pathOf(url).filter(part =>
        board?.kind !== 'rippling' || !isLocale(part));
    return board && !board.notSlugs?.includes(slug)
        ? readBoard(`${board.kind}:${slug}`)
        : null;
}

function slugInHost(url: string): Board | null {
    const host = hostOf(url);
    const [kind, ending = ''] =
        SLUG_IN_HOST.find(([, end]) => host.endsWith(end)) ?? [];
    const slug = host.slice(0, -ending.length);
    return kind && !NOT_COMPANIES.includes(slug)
        ? readBoard(`${kind}:${slug}`)
        : null;
}

export function boardOfLink(link: string): Board | null {
    const address = link.trim();
    const url = isWebUrl(address) ? address : `https://${address}`;
    return URL.canParse(url) ? slugInPath(url) ?? slugInHost(url) : null;
}
