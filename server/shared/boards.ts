const BOARD_PAGES = {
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
