import { z } from 'zod';
import { withoutStart } from '#shared/parser/clean.js';
import { getText } from '#core/crawler/http.js';
import { toText } from '#core/crawler/text.js';
import { toDate, valid, xmlItems } from '../items.js';
import type { FoundJob } from '../types.js';
import { JobSite } from './base-site.js';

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
    protected readonly titlePattern: RegExp =
        /^(?<title>.+) at (?<company>.+)$/s;

    protected override readPage(
        url: string, signal: AbortSignal
    ): Promise<string> {
        return getText(url, signal);
    }

    parse(xml: string): FoundJob[] {
        return valid(item, xmlItems(xml)).map(found => {
            const split = this.titlePattern.exec(found.title.trim())?.groups;
            return {
                external_id: (found.guid || found.link).trim(),
                url: found.link.trim(),
                title: withoutStart(
                    (split?.title ?? found.title).trim(), ['remote ']
                ),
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
