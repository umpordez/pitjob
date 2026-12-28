import { z } from 'zod';
import { livesInBrazil } from '../fits.js';
import { getText } from '../../web/http.js';
import { unique, valid, toDate, xmlItems } from '../items.js';
import { toText } from '../../web/text.js';
import type { FoundJob, Source } from '../types.js';

const item = z.object({
    title: z.string().min(1),
    link: z.string().min(1),
    description: z.string().optional(),
    pubDate: z.string().optional()
});

export function parse(xml: string): FoundJob[] {
    return valid(item, xmlItems(xml)).map(found => {
        const [title = '', ...labels] = found.title
            .replace(/^Vaga:\s*/, '').split(/\s+#(?=\p{L})/u);
        const url = found.link.trim()
            .replace(/\?.*$/, '').replace(/^http:/, 'https:');
        return {
            external_id: /\/jobs\/(\d+)/.exec(url)?.[1] ?? url,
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

export const programathor: Source = {
    id: 'programathor',
    label: 'ProgramaThor (Brazil)',
    url: 'https://programathor.com.br/jobs',
    find: async (profile, signal) => livesInBrazil(profile)
        ? unique(parse(
            await getText('https://programathor.com.br/jobs.rss', signal)
        ))
        : []
};
