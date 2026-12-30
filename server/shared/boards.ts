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

const LINKS: [BoardKind, RegExp][] = [
    ['greenhouse', /^(?:job-)?boards(?:\.eu)?\.greenhouse\.io\/([\w.-]+)/i],
    ['lever', /^jobs(?:\.eu)?\.lever\.co\/([\w.-]+)/i],
    ['ashby', /^jobs\.ashbyhq\.com\/([\w.-]+)/i],
    ['workable', /^apply\.workable\.com\/(?!j\/|api\/)([\w.-]+)/i],
    ['recruitee', /^(?!www\.)([\w-]+)\.recruitee\.com/i],
    ['rippling',
        /^ats\.rippling\.com\/(?:[a-z]{2}-[a-z]{2}\/)?([\w.-]+)/i],
    ['smartrecruiters',
        /^(?:jobs|careers)\.smartrecruiters\.com\/(?!ni\/)([\w.-]+)/i],
    ['gem', /^jobs\.gem\.com\/([\w.-]+)/i],
    ['breezy', /^(?!(?:www|app)\.)([\w-]+)\.breezy\.hr/i],
    ['teamtailor',
        /^(?!(?:www|app|support)\.)([\w-]+(?:\.\w\w)?)\.teamtailor\.com/i],
    ['manatal', /^(?!www\.)([\w-]+)\.careers-page\.com/i],
    ['manatal', /^careers-page\.com\/([\w-]+)/i]
];

export function boardOfLink(url: string): Board | null {
    const address = url.trim().replace(/^https?:\/\/(www\.)?/i, '');
    for (const [kind, pattern] of LINKS) {
        const slug = pattern.exec(address)?.[1];
        if (slug && slug !== 'embed') {
            return readBoard(`${kind}:${slug}`);
        }
    }
    return null;
}
