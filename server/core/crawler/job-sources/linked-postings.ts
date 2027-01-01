import type { BoardKind } from '#shared/boards.js';
import { hostOf, pathOf } from '#shared/parser/links.js';
import { boardOfLink } from './boards/board-of-link.js';
import { BOARDS } from './boards/index.js';
import { Himalayas } from './sites/himalayas.js';
import type { FoundJob } from './types.js';

const ID_IN_LINK: BoardKind[] = [
    'greenhouse', 'lever', 'ashby', 'workable', 'rippling',
    'smartrecruiters', 'gem', 'breezy'
];

interface LinkedPosting {
    job: FoundJob | null;
    isSure: boolean;
}

const samePath = (a: string, b: string): boolean =>
    pathOf(a).join('/') === pathOf(b).join('/');

export class LinkedPostings {
    private readonly himalayas = new Himalayas();
    private readonly lists = new Map<string, Promise<FoundJob[]>>();

    constructor(private readonly signal: AbortSignal) {}

    async find(url: string): Promise<LinkedPosting> {
        if (hostOf(url) === hostOf(this.himalayas.url)) {
            const job = await this.himalayas.findPosting(url, this.signal);
            return { job, isSure: true };
        }
        const board = boardOfLink(url);
        if (!board) {
            return { job: null, isSure: false };
        }
        const { id, kind, slug } = board;
        const listed = this.lists.get(id)
            ?? BOARDS[kind].listJobs(slug, this.signal);
        this.lists.set(id, listed);
        const job = (await listed).find(one =>
            url.includes(one.external_id) || samePath(url, one.url));
        return {
            job: job
                ? await BOARDS[kind].loadDetails(job, slug, this.signal)
                : null,
            isSure: ID_IN_LINK.includes(kind)
        };
    }
}
