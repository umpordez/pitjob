import { hostOf, isWebUrl, pathOf } from './parser/links.js';

export const STARTER_BOARDS = `# Remote for Latin America
greenhouse:sezzle
ashby:truelogic
ashby:kraken.com
lever:tryjeeves
lever:airtm
greenhouse:housecall
greenhouse:gympass
lever:oowlish
lever:ciandt
ashby:addi
ashby:mural
ashby:webflow
ashby:infisical
lever:metabase
greenhouse:cookunity
greenhouse:circleci
greenhouse:gitlab
greenhouse:turing
greenhouse:wizeline
ashby:clickhouse
greenhouse:elastic
# Remote, Americas or worldwide
greenhouse:canonical
ashby:supabase
ashby:railway
greenhouse:customerio
ashby:resend
ashby:river
ashby:zapier
ashby:phantom
ashby:g2i
ashby:turnkey
greenhouse:sourcegraph91
greenhouse:storyblok
ashby:posthog
ashby:socket
ashby:buffer
ashby:kit
ashby:lightdash
greenhouse:stackblitz
greenhouse:strike
greenhouse:postscript
recruitee:tether
# More in Latin America
ashby:silver
ashby:solvd
ashby:latamcent
ashby:sierra-studio
ashby:double
ashby:devsavant
ashby:3y-health
ashby:reap
ashby:hauler-hero
ashby:moxie
ashby:optery
ashby:honeydew
greenhouse:alpaca
greenhouse:charterup
greenhouse:openmined
greenhouse:inflect
greenhouse:lumimeds
greenhouse:moduscreate
greenhouse:nortal
greenhouse:aspenviewtech
greenhouse:arionkoder
greenhouse:coderoad
greenhouse:podium81
greenhouse:fingerprint
lever:coderio
lever:RyzLabs
lever:luxurypresence
gem:felix
ashby:rehire
ashby:breakmark
ashby:trm-labs
ashby:Payward
ashby:darkroom
ashby:mimica
greenhouse:telnyx54
greenhouse:nimblegravity
greenhouse:securityscorecard
greenhouse:greenhouse
workable:lawnstarter
workable:stackbuilders
workable:workana-premium
workable:bolderapps
workable:devpro
workable:surglobal
greenhouse:launch2
greenhouse:clara
ashby:canals
ashby:savvy
ashby:tilthq
gem:trashlab
gem:vantora
lever:raya
lever:zippi
recruitee:wizdaa
recruitee:somniosoftware
workable:covergo
workable:zipdev
# Checked one by one, Latin America or worldwide
ashby:wagmo
ashby:passionfroot
ashby:Archy
ashby:atomic-invest
ashby:conetic-group
ashby:Outsmart
ashby:singular
ashby:qdrant.tech
ashby:rwazi
ashby:careers.mural
ashby:revenuecat
ashby:trust-wallet
breezy:converge-cybersecurity-insurance
breezy:hatch-innovations-canada
breezy:cardahealth
breezy:inallmedia-llc
breezy:gamebreaking-studios-inc
breezy:jibble-group
teamtailor:cc-jobs-jobsity.na
teamtailor:ioet.na
manatal:zarego
manatal:idelsoft
manatal:darwoft
manatal:loveyourdevteam
rippling:onfleet-careers
rippling:utility
smartrecruiters:ApplaudoStudios
smartrecruiters:EVB
greenhouse:monks
ashby:partsbase
ashby:xbowcareers`;

export const BOARD_PAGES = {
    greenhouse: (slug: string) => `https://job-boards.greenhouse.io/${slug}`,
    lever: (slug: string) => `https://jobs.lever.co/${slug}`,
    ashby: (slug: string) => `https://jobs.ashbyhq.com/${slug}`,
    workable: (slug: string) => `https://apply.workable.com/${slug}`,
    recruitee: (slug: string) => `https://${slug}.recruitee.com`,
    rippling: (slug: string) => `https://ats.rippling.com/${slug}/jobs`,
    smartrecruiters: (slug: string) =>
        `https://careers.smartrecruiters.com/${slug}`,
    gem: (slug: string) => `https://jobs.gem.com/${slug}`,
    breezy: (slug: string) => `https://${slug}.breezy.hr`,
    teamtailor: (slug: string) => `https://${slug}.teamtailor.com/jobs`,
    manatal: (slug: string) => `https://${slug}.careers-page.com`
};

export type BoardKind = keyof typeof BOARD_PAGES;

export const BOARD_KINDS = Object.keys(BOARD_PAGES) as BoardKind[];

export interface Board {
    id: string;
    kind: BoardKind;
    slug: string;
    url: string;
}

export function readBoard(line: string): Board | null {
    const [, name = '', slug = ''] =
        /^\s*(\w+)\s*:\s*([\w.-]+)\s*$/.exec(line) ?? [];
    const kind = name.toLowerCase() as BoardKind;
    return BOARD_KINDS.includes(kind)
        ? { id: `${kind}:${slug}`, kind, slug, url: BOARD_PAGES[kind](slug) }
        : null;
}

export function readBoards(text: string): Board[] {
    const boards = new Map<string, Board>();
    for (const line of text.split('\n')) {
        const board = readBoard(line);
        if (board) {
            boards.set(board.id, board);
        }
    }
    return [...boards.values()];
}

export function withoutBoard(text: string, id: string): string {
    return text.split('\n')
        .filter(line => readBoard(line)?.id !== id).join('\n');
}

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
