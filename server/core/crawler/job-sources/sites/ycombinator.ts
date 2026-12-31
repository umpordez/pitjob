import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { withoutParentheses, withoutStart } from '#shared/parser/clean.js';
import { Phrases, PlainText } from '#shared/parser/phrases.js';
import { REMOTE } from '#core/parser/words/places.js';
import { getJson, getText } from '#core/crawler/http.js';
import { toText } from '#core/crawler/text.js';
import { pause, toDate, valid } from '../items.js';
import type { FoundJob, Source } from '../types.js';
import { isRole } from './hackernews.js';

const API = 'https://hacker-news.firebaseio.com/v0';
const MAX_JOBS = 40;

const job = z.object({
    id: z.number(),
    title: z.string(),
    url: z.string().nullish(),
    text: z.string().nullish(),
    time: z.number().nullish()
});

const HIRING = new Phrases(['is hiring', 'are hiring']);

function readHiring(title: string): { company: string; role: string } {
    const text = new PlainText(title);
    const [hiring] = HIRING.findIn(text);
    return hiring
        ? {
            company: text.written.slice(0, hiring.start),
            role: text.written.slice(hiring.end).trim()
        }
        : { company: '', role: '' };
}

export class YCombinator implements Source {
    readonly id = 'ycombinator';
    readonly label = 'Y Combinator startups (Hacker News jobs)';
    readonly url = 'https://news.ycombinator.com/jobs';

    async find(
        _profile: Profile, signal: AbortSignal
    ): Promise<FoundJob[]> {
        const ids = z.array(z.number())
            .parse(await getJson(`${API}/jobstories.json`, signal));
        const jobs = this.parse(await Promise.all(
            ids.slice(0, MAX_JOBS).map(id =>
                getJson(`${API}/item/${id}.json`, signal))
        )).filter(job => isRole(job.title));
        for (const job of jobs) {
            const page = await getText(job.url, signal).catch(err => {
                console.warn(`[ycombinator] ${job.url}`, err);
                return '';
            });
            const text = toText(page);
            if (text.length > job.description.length) {
                job.description = text;
            }
            await pause(signal);
        }
        return jobs;
    }

    parse(items: unknown[]): FoundJob[] {
        return valid(job, items).map(found => {
            const { company, role } = readHiring(found.title);
            const page = `https://news.ycombinator.com/item?id=${found.id}`;
            return {
                external_id: String(found.id),
                url: found.url || page,
                title: withoutStart(role || found.title, ['a ', 'an ', 'for ']),
                company: withoutParentheses(company).trim(),
                location: REMOTE.areIn(new PlainText(found.title))
                    ? 'Remote'
                    : '',
                salary: '',
                description: `${found.title}\n\n${toText(found.text ?? '')}`
                    .trim(),
                posted_on: toDate(found.time)
            };
        });
    }
}
