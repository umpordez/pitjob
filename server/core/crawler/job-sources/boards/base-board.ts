import type { BoardKind } from '#shared/boards.js';
import { getJson } from '#core/crawler/http.js';
import { askingAs } from '#core/crawler/request.js';
import { pause } from '../items.js';
import type { FoundJob } from '../types.js';

export abstract class CompanyBoard {
    abstract readonly kind: BoardKind;

    protected abstract listUrl(slug: string): string;
    abstract parse(data: unknown, slug: string): FoundJob[];

    async listJobs(slug: string, signal: AbortSignal): Promise<FoundJob[]> {
        return this.parse(await this.readList(slug, signal), slug);
    }

    async loadDetails(
        job: FoundJob, _slug: string, _signal: AbortSignal
    ): Promise<FoundJob> {
        return job;
    }

    protected readList(slug: string, signal: AbortSignal): Promise<unknown> {
        const url = this.listUrl(encodeURIComponent(slug));
        return this.readJson(url, slug, signal);
    }

    protected readJson(
        url: string, slug: string, signal: AbortSignal
    ): Promise<unknown> {
        return askingAs({
            source: `${this.kind}:${slug}`, event: 'CompanyBoardRequest'
        }, () => getJson(url, signal));
    }
}

export abstract class BoardWithPages extends CompanyBoard {
    protected abstract jobUrl(slug: string, id: string): string;
    abstract addDetails(data: unknown, job: FoundJob): FoundJob;

    override async loadDetails(
        job: FoundJob, slug: string, signal: AbortSignal
    ): Promise<FoundJob> {
        await pause(signal);
        const url = this.jobUrl(
            encodeURIComponent(slug), encodeURIComponent(job.external_id)
        );
        return this.addDetails(await this.readJson(url, slug, signal), job);
    }
}
