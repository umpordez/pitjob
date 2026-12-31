import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { pathOf } from '#shared/parser/links.js';
import { withoutStart } from '#shared/parser/clean.js';
import { livesInBrazil } from '../fits.js';
import { valid, toDate, xmlItems } from '../items.js';
import { toText } from '#core/crawler/text.js';
import type { FoundJob } from '../types.js';
import { RssSite } from './base-rss-site.js';

const item = z.object({
    title: z.string().min(1),
    link: z.string().min(1),
    description: z.string().optional(),
    pubDate: z.string().optional()
});

export class ProgramaThor extends RssSite {
    readonly id = 'programathor';
    readonly label = 'ProgramaThor (Brazil)';
    readonly url = 'https://programathor.com.br/jobs';

    protected pageUrls(profile: Profile): string[] {
        return livesInBrazil(profile)
            ? ['https://programathor.com.br/jobs.rss']
            : [];
    }

    override parse(xml: string): FoundJob[] {
        return valid(item, xmlItems(xml)).map(found => {
            const [title = '', ...labels] =
                withoutStart(found.title, ['vaga:']).split(' #');
            const [address = ''] = found.link.trim().split('?');
            const url = address.replace('http:', 'https:');
            const path = pathOf(url);
            return {
                external_id: path[path.indexOf('jobs') + 1]?.split('-')[0] ?? url,
                url,
                title: title.trim(),
                company: '',
                location: 'Brazil',
                salary: '',
                description: [
                    labels.length && `Labels: ${labels.join(', ')}`,
                    toText(found.description ?? '')
                ].filter(Boolean).join('\n\n'),
                posted_on: toDate(found.pubDate)
            };
        });
    }
}
