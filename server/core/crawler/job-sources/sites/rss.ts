import type { Profile } from '#shared/profile.js';
import type { FoundJob } from '../types.js';
import { RssSite } from './base-rss-site.js';

export class Feed extends RssSite {
    constructor(
        readonly id: string,
        readonly label: string,
        readonly url: string,
        private readonly feedUrl: string
    ) {
        super();
    }

    protected pageUrls(): string[] {
        return [this.feedUrl];
    }
}

export class WeWorkRemotely extends RssSite {
    readonly id = 'weworkremotely';
    readonly label = 'We Work Remotely';
    readonly url = 'https://weworkremotely.com';

    protected override readonly titlePattern =
        /^(?<company>[^:]+): (?<title>.+)$/s;

    protected pageUrls(): string[] {
        return [
            'full-stack-programming', 'back-end-programming',
            'front-end-programming', 'devops-sysadmin'
        ].map(category => 'https://weworkremotely.com/categories/'
            + `remote-${category}-jobs.rss`);
    }

    protected override async readAllPages(
        profile: Profile, signal: AbortSignal
    ): Promise<FoundJob[]> {
        const jobs = await super.readAllPages(profile, signal);
        return jobs.sort((a, b) =>
            (b.posted_on ?? '').localeCompare(a.posted_on ?? ''));
    }
}

export class NorteRemoto extends RssSite {
    readonly id = 'norteremoto';
    readonly label = 'Norte Remoto (open to Latin America)';
    readonly url = 'https://norteremoto.app';

    protected pageUrls(): string[] {
        return ['https://norteremoto.app/en/jobs/rss.xml'];
    }

    override parse(xml: string): FoundJob[] {
        return super.parse(xml).map(job => {
            const at = job.title.lastIndexOf(' · ');
            const [, places = ''] = /^([^.]{2,200})\.\s/
                .exec(job.description) ?? [];
            return {
                ...job,
                title: at < 0 ? job.title : job.title.slice(0, at).trim(),
                company: at < 0 ? job.company : job.title.slice(at + 3).trim(),
                location: ['Remote', places].filter(Boolean).join(', ')
            };
        });
    }
}
