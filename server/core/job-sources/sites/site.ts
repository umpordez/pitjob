import type { Profile } from '#shared/profile.js';
import { getJson } from '#core/web/http.js';
import { pause, unique } from '../items.js';
import type { FoundJob, Source } from '../types.js';

export abstract class JobSite implements Source {
    abstract readonly id: string;
    abstract readonly label: string;
    abstract readonly url: string;

    protected readonly wait: number = 400;
    protected readonly most: number = 300;

    protected abstract pages(profile: Profile): string[];
    abstract parse(data: unknown, profile: Profile): FoundJob[];

    async find(profile: Profile, signal: AbortSignal): Promise<FoundJob[]> {
        return unique(await this.readPages(profile, signal), this.most);
    }

    protected async readPages(
        profile: Profile, signal: AbortSignal
    ): Promise<FoundJob[]> {
        const jobs: FoundJob[] = [];
        for (const url of this.pages(profile)) {
            const data = await this.read(url, signal);
            const found = this.parse(data, profile);
            jobs.push(...found);
            if (this.isLast(found, data)) {
                break;
            }
            await pause(signal, this.wait);
        }
        return jobs;
    }

    protected read(url: string, signal: AbortSignal): Promise<unknown> {
        return getJson(url, signal);
    }

    protected isLast(_found: FoundJob[], _data: unknown): boolean {
        return false;
    }
}
