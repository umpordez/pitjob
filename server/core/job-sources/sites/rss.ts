import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { getText } from '#core/web/http.js';
import { toText } from '#core/web/text.js';
import { toDate, valid, xmlItems } from '../items.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './site.js';

const item = z.object({
    title: z.string().min(1),
    link: z.string().min(1),
    guid: z.string().optional(),
    description: z.string().optional(),
    pubDate: z.string().optional(),
    region: z.string().optional(),
    location: z.string().optional(),
    'media:location': z.string().optional(),
    author: z.string().optional(),
    company: z.string().optional(),
    'dc:creator': z.string().optional()
});

export abstract class RssSite extends JobSite {
    protected readonly titled: RegExp = /^(?<title>.+) at (?<company>.+)$/s;

    protected override read(
        url: string, signal: AbortSignal
    ): Promise<string> {
        return getText(url, signal);
    }

    parse(xml: string): FoundJob[] {
        return valid(item, xmlItems(xml)).map(found => {
            const split = this.titled.exec(found.title.trim())?.groups;
            return {
                external_id: (found.guid || found.link).trim(),
                url: found.link.trim(),
                title: (split?.title ?? found.title).trim()
                    .replace(/^remote\s+(?=\S)/i, ''),
                company: (found.company || found.author || found['dc:creator']
                    || split?.company || '').trim(),
                location: (found.region || found.location
                    || found['media:location'] || '').trim(),
                salary: '',
                description: toText(found.description ?? ''),
                posted_on: toDate(found.pubDate)
            };
        });
    }
}

export class Feed extends RssSite {
    constructor(
        readonly id: string,
        readonly label: string,
        readonly url: string,
        private readonly feed: string
    ) {
        super();
    }

    protected pages(): string[] {
        return [this.feed];
    }
}

export class WeWorkRemotely extends RssSite {
    readonly id = 'weworkremotely';
    readonly label = 'We Work Remotely';
    readonly url = 'https://weworkremotely.com';

    protected override readonly titled = /^(?<company>[^:]+): (?<title>.+)$/s;

    protected pages(): string[] {
        return [
            'full-stack-programming', 'back-end-programming',
            'front-end-programming', 'devops-sysadmin'
        ].map(category => 'https://weworkremotely.com/categories/'
            + `remote-${category}-jobs.rss`);
    }

    protected override async readPages(
        profile: Profile, signal: AbortSignal
    ): Promise<FoundJob[]> {
        const jobs = await super.readPages(profile, signal);
        return jobs.sort((a, b) =>
            (b.posted_on ?? '').localeCompare(a.posted_on ?? ''));
    }
}

export class NorteRemoto extends RssSite {
    readonly id = 'norteremoto';
    readonly label = 'Norte Remoto (open to Latin America)';
    readonly url = 'https://norteremoto.app';

    protected pages(): string[] {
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
