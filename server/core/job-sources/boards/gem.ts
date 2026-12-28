import { z } from 'zod';
import { toText } from '../../web/text.js';
import { toDate, valid } from '../items.js';
import type { Board, FoundJob } from '../types.js';

const gemJob = z.object({
    id: z.string(),
    absolute_url: z.string(),
    title: z.string(),
    location: z.object({ name: z.string().nullish() }).nullish(),
    location_type: z.string().nullish(),
    employment_type: z.string().nullish(),
    content_plain: z.string().nullish(),
    first_published_at: z.string().nullish()
});

export function parseGem(data: unknown, slug: string): FoundJob[] {
    return valid(gemJob, data).map(found => ({
        external_id: found.id,
        url: found.absolute_url,
        title: found.title.trim(),
        company: slug,
        location: [
            found.location?.name, found.location_type, found.employment_type
        ].filter(Boolean).join(', '),
        salary: '',
        description: toText(found.content_plain ?? '').slice(0, 12_000),
        posted_on: toDate(found.first_published_at)
    }));
}

export const gem: Board = {
    api: slug =>
        `https://api.gem.com/job_board/v0/${slug}/job_posts/`,
    parse: parseGem
};
