import type { Profile } from '#shared/profile.js';
import { getJson } from '#core/crawler/http.js';
import { pause, unique } from '../items.js';
import type { FoundJob, Source } from '../types.js';

export abstract class JobSite implements Source {
    abstract readonly id: string;
    abstract readonly label: string;
    abstract readonly url: string;

    protected readonly pauseBetweenPages: number = 400;
    protected readonly maxJobs: number = 300;

    protected abstract pageUrls(profile: Profile): string[];
    abstract parse(data: unknown, profile: Profile): FoundJob[];

    async find(profile: Profile, signal: AbortSignal): Promise<FoundJob[]> {
        return unique(await this.readAllPages(profile, signal), this.maxJobs);
    }

    protected async readAllPages(
        profile: Profile, signal: AbortSignal
    ): Promise<FoundJob[]> {
        const jobs: FoundJob[] = [];
        for (const url of this.pageUrls(profile)) {
            const data = await this.readPage(url, signal);
            const found = this.parse(data, profile);
            jobs.push(...found);
            if (this.isLastPage(found, data)) {
                break;
            }
            await pause(signal, this.pauseBetweenPages);
        }
        return jobs;
    }

    protected readPage(url: string, signal: AbortSignal): Promise<unknown> {
        return getJson(url, signal);
    }

    protected isLastPage(_found: FoundJob[], _data: unknown): boolean {
        return false;
    }
}
