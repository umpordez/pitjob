import type { Knex } from 'knex';
import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import type { JobhunterClient } from '#core/jobhunter-client.js';
import { HttpError } from '#core/errors.js';
import { Work } from '#core/jobs/work.js';
import { HuntModel } from '#core/models/hunts.js';
import { ProfileModel } from '#core/models/profile.js';
import { SettingsModel } from '#core/models/settings.js';
import { fill, today } from '#core/prompts/index.js';
import { aiFor } from '../index.js';
import { command, type Command } from './command.js';
import { toShortJob } from './jobs.js';

const RESEARCH_TIMEOUT = 90_000;

export function namesThem(text: string, profile: Profile): boolean {
    const lower = text.toLowerCase();
    const name = profile.name.toLowerCase().replace(/[^\p{L} ]/gu, '')
        .split(/\s+/).filter(word => word.length > 2);
    const emails = profile.resume.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [];
    return name.filter(word => lower.includes(word)).length > 1
        || emails.some(email => lower.includes(email.toLowerCase()));
}

export function isPrivate(text: string, profile: Profile): boolean {
    return namesThem(text, profile)
        || /[\w.+-]+@[\w-]+\.\w+|\+?\d[\d ()-]{8,}\d/.test(text);
}

export function searchCommands(
    db: Knex, hunter: Pick<JobhunterClient, 'start'>
): Command[] {
    const profiles = new ProfileModel(db);
    const settings = new SettingsModel(db);
    const hunts = new HuntModel(db);
    const work = new Work(db);

    return [
        command({
            name: 'add_job',
            about: 'Saves a job from the link of its posting: the AI of '
                + 'pitjob opens the page and reads it. Gives the job in '
                + 'short, with its id: in the inbox, as a favorite.',
            changes: true,
            adds: true,
            goesOut: true,
            input: z.object({ url: z.url({ protocol: /^https?$/ }) }),
            async run({ url }, signal) {
                const { searchParams, href } = new URL(url);
                const said = [href, ...searchParams.values()].join(' ');
                if (namesThem(said, await profiles.get())) {
                    throw new HttpError('invalid', 400,
                        'The link carries personal data: ask for a clean one');
                }
                return toShortJob(await work.addFromUrl(url, signal));
            }
        }),
        command({
            name: 'research',
            about: 'The research agent of pitjob: looks something up on '
                + 'the web, like what a company does, its size, funding, '
                + 'layoffs, what people say of its hiring. Gives an '
                + '`answer` and its `sources`. It is slow, up to a '
                + 'minute and a half: one call per message, and only when '
                + 'the answer is not in the posting. The question goes to '
                + 'outside services: it never carries the name, email, '
                + 'phone or employers of the person.',
            goesOut: true,
            input: z.object({ question: z.string().min(5).max(1000) }),
            detail: input => input.question.slice(0, 80),
            async run({ question }, signal) {
                if (isPrivate(question, await profiles.get())) {
                    throw new HttpError('invalid', 400,
                        'The question carries personal data: ask without it');
                }
                const ai = aiFor(await settings.get());
                if (!ai.canSearch) {
                    throw new HttpError('noAi', 409,
                        `${ai.name} cannot search the web without a search`
                        + ' key: add one in Settings');
                }
                const limit = AbortSignal.timeout(RESEARCH_TIMEOUT);
                try {
                    return await ai.ask({
                        event: 'WebLookUp',
                        task: 'look up on the web',
                        prompt: fill('look-up', { today: today(), question }),
                        schema: z.object({
                            answer: z.string(), sources: z.array(z.string())
                        }),
                        web: true,
                        effort: 'low',
                        signal: AbortSignal.any([signal, limit])
                    });
                } catch (err) {
                    if (limit.aborted) {
                        throw new HttpError('aiFailed', 504,
                            'The web took too long. Answer without it and'
                            + ' say so; do not search again');
                    }
                    throw err;
                }
            }
        }),
        command({
            name: 'start_hunt',
            about: 'Starts a search for new jobs, in the background: it '
                + 'reads the job sites and scores what is new, in a few '
                + 'minutes. `web` also lets the AI search the web, which '
                + 'is slow (up to half an hour) and spends a lot: only '
                + 'when asked for. Gives the id of the search: last_hunts '
                + 'says how it goes, and find_jobs with the status "new" '
                + 'has what it brought.',
            changes: true,
            adds: true,
            goesOut: true,
            input: z.object({ web: z.boolean().default(false) }),
            async run({ web }) {
                const hunt = await hunter.start({
                    sources: true, web, score: true
                });
                return {
                    id: hunt.id,
                    follow: 'last_hunts says how it goes, and it shows on '
                        + 'the Hunt page'
                };
            }
        }),
        command({
            name: 'last_hunts',
            about: 'How the last 3 searches for jobs went: when, the '
                + 'status of each (running, done, failed, stopped), how '
                + 'many jobs were found and scored, per site, and what '
                + 'failed.',
            input: z.object({}),
            async run() {
                const last = await hunts.list(3, 5);
                return last.map(({ log, ...hunt }) => ({
                    ...hunt, last_lines: log.map(line => line.text)
                }));
            }
        })
    ];
}
