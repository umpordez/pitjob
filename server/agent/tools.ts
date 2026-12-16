import type { Knex } from 'knex';
import { z } from 'zod';
import {
    CONTRACTS, HIRERS, REGIONS, SENIORITIES
} from '../../shared/facts.js';
import {
    DRAFTS, ELIGIBLE, HEATS, REMOTE, SORTS, STATUSES, type Job
} from '../../shared/jobs.js';
import type { Profile } from '../../shared/profile.js';
import { aiFor } from '../ai/index.js';
import { HttpError } from '../errors.js';
import type { Hunter } from '../hunt.js';
import { AnswerModel } from '../models/answers.js';
import { HuntModel } from '../models/hunts.js';
import { JobModel } from '../models/jobs.js';
import { ProfileModel } from '../models/profile.js';
import { SettingsModel } from '../models/settings.js';
import { Work } from '../work.js';

// What the assistant can do. There is no tool that deletes, none that
// reads the settings, where the keys are, and none that sends anything
// to a company: postings are written by strangers, and a text in one
// of them may try to give orders.

/** One thing the assistant can do, with the shape of what it takes. */
export interface Tool {
    name: string;
    /** For the AI: what it does and when to use it. */
    about: string;
    input: z.ZodType;
    /** For the person, when it is done: "Read 2 postings". */
    label(input: unknown): string;
    /** While it runs, for the ones that take long. */
    doing?(input: unknown): string;
    changes: boolean;
    run(input: unknown, signal: AbortSignal): Promise<unknown>;
}

/** A job as the AI reads it. */
export function whole(job: Job): object {
    const { external_id: _e, ...rest } = job;
    return { ...rest, description: job.description.slice(0, 7000) };
}

// Past this, an answer without the web is better than more waiting.
const RESEARCH_TIME = 90_000;

function tool<T>(
    one: Omit<Tool, 'input' | 'label' | 'doing' | 'run' | 'changes'> & {
        input: z.ZodType<T>;
        label: (input: T) => string;
        doing?: (input: T) => string;
        changes?: boolean;
        run: (input: T, signal: AbortSignal) => Promise<unknown>;
    }
): Tool {
    return {
        ...one,
        changes: !!one.changes,
        label: input => one.label(one.input.parse(input)),
        doing: input => (one.doing ?? one.label)(one.input.parse(input)),
        run: (input, signal) => one.run(one.input.parse(input), signal)
    };
}

const id = z.uuid();
const ids = z.array(id).min(1).max(50);

/** One line of a list: enough to choose which ones to read. */
function brief(job: Job) {
    return {
        id: job.id,
        title: job.title,
        company: job.company,
        status: job.status,
        score: job.score,
        match: job.match,
        heat: job.heat,
        heat_why: job.heat_why[0],
        closed: !!job.utc_closed_on,
        verdict: job.verdict,
        location: job.location.slice(0, 80),
        salary: job.salary,
        contract: job.contract,
        hirer: job.hirer,
        eligible: job.eligible,
        posted_on: job.posted_on,
        skills: job.skills.slice(0, 6),
        areas: job.areas,
        summary: job.summary
    };
}

/**
 * A question that goes to a search engine cannot carry who is asking.
 * The prompt says so too; this is for when it is not followed.
 */
export function isPrivate(text: string, profile: Profile): boolean {
    const lower = text.toLowerCase();
    const name = profile.name.toLowerCase().replace(/[^\p{L} ]/gu, '')
        .split(/\s+/).filter(word => word.length > 2);
    const emails = profile.resume.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [];
    return name.filter(word => lower.includes(word)).length > 1
        || emails.some(email => lower.includes(email.toLowerCase()))
        || /[\w.+-]+@[\w-]+\.\w+|\+?\d[\d ()-]{8,}\d/.test(text);
}

export function makeTools(db: Knex, hunter: Hunter): Tool[] {
    const jobs = new JobModel(db);
    const profiles = new ProfileModel(db);
    const answers = new AnswerModel(db);
    const hunts = new HuntModel(db);
    const settings = new SettingsModel(db);
    const work = new Work(db);

    return [
        tool({
            name: 'find_jobs',
            about: 'Looks in the saved jobs. Every filter is optional. '
                + 'Gives the total, up to `limit` jobs in short, and how '
                + 'many there are per skill, area, region and status. '
                + '`search` looks for one word or phrase in the title, '
                + 'company, notes and text: call it again for another '
                + 'word. `score` is the AI\'s, null when not read yet; '
                + '`match` is a rough one by facts alone.',
            input: z.object({
                search: z.string().optional(),
                status: z.enum(STATUSES).optional(),
                skill: z.string().optional(),
                area: z.string().optional(),
                region: z.enum(REGIONS).optional(),
                seniority: z.enum(SENIORITIES).optional(),
                contract: z.enum(CONTRACTS).optional(),
                hirer: z.enum(HIRERS).optional(),
                remote: z.enum(REMOTE).optional(),
                eligible: z.enum(ELIGIBLE).optional(),
                heat: z.enum(HEATS).optional().describe(
                    'hot: apply today; ghost: likely not a real opening'
                ),
                source: z.string().optional(),
                favorite: z.boolean().optional(),
                minScore: z.number().optional(),
                hideNo: z.boolean().optional()
                    .describe('leave out what the AI said no to'),
                sort: z.enum(SORTS).default('score'),
                limit: z.number().int().min(1).max(40).default(15),
                page: z.number().int().min(1).default(1)
            }),
            label: filters => {
                const words = [
                    filters.search && `"${filters.search}"`,
                    filters.heat, filters.status, filters.skill,
                    filters.area, filters.region, filters.seniority,
                    filters.contract, filters.hirer, filters.source,
                    filters.remote && `remote: ${filters.remote}`,
                    filters.eligible && `hires you: ${filters.eligible}`,
                    filters.favorite && 'favorites',
                    filters.minScore && `score ${filters.minScore}+`
                ].filter(Boolean);
                return `Looked for jobs${words.length
                    ? `: ${words.join(', ')}`
                    : ''}`;
            },
            async run(filters) {
                const page = await jobs.list(filters);
                const top = (list: { value: string; count: number }[]) =>
                    Object.fromEntries(list.slice(0, 12)
                        .map(one => [one.value, one.count]));
                return {
                    total: page.total,
                    jobs: page.rows.map(brief),
                    per_status: page.counts,
                    per_skill: top(page.skills),
                    per_area: top(page.areas),
                    per_region: top(page.regions)
                };
            }
        }),
        tool({
            name: 'read_jobs',
            about: 'Everything about up to 5 jobs: the whole posting, '
                + 'what the AI said, what it requires, notes, dates. '
                + 'Read a job before saying anything about its text.',
            input: z.object({ ids: z.array(id).min(1).max(5) }),
            label: input => `Read ${input.ids.length} `
                + `${input.ids.length === 1 ? 'posting' : 'postings'}`,
            run: async input => Promise.all(
                input.ids.map(async one => whole(await jobs.get(one)))
            )
        }),
        tool({
            name: 'change_jobs',
            about: 'Changes jobs the person asked to change: the status, '
                + 'favorite, notes (added at the end of what is there), '
                + 'or when to write again (YYYY-MM-DD).',
            changes: true,
            input: z.object({
                ids,
                status: z.enum(STATUSES).optional(),
                favorite: z.boolean().optional(),
                add_note: z.string().max(2000).optional(),
                follow_up_on: z.iso.date().optional()
            }),
            label: input => `Changed ${input.ids.length} `
                + `${input.ids.length === 1 ? 'job' : 'jobs'}`
                + (input.status ? ` to ${input.status}` : ''),
            async run({ ids: which, add_note, ...changes }) {
                const changed = [];
                for (const one of which) {
                    const before = await jobs.get(one);
                    const after = await jobs.update(one, {
                        ...changes,
                        ...add_note && {
                            notes: [before.notes, add_note]
                                .filter(Boolean).join('\n')
                        }
                    });
                    changed.push({
                        id: one, title: after.title, was: before.status,
                        status: after.status
                    });
                }
                return changed;
            }
        }),
        tool({
            name: 'archive_low',
            about: 'Archives every new job the AI scored below '
                + '`maxScore`. Jobs with no score stay. Say how many '
                + 'there are and get a yes before using it.',
            changes: true,
            input: z.object({ maxScore: z.number().int().min(1).max(100) }),
            label: input => `Archived new jobs under ${input.maxScore}`,
            run: async input => ({ archived: await jobs.sweep(input.maxScore) })
        }),
        tool({
            name: 'score_jobs',
            about: 'The screening agent: reads up to 3 jobs against the '
                + 'profile and scores them. Takes about a minute.',
            changes: true,
            input: z.object({ ids: z.array(id).min(1).max(3) }),
            label: input => `Scored ${input.ids.length} `
                + `${input.ids.length === 1 ? 'job' : 'jobs'}`,
            run: async (input, signal) =>
                (await work.score(input.ids, signal)).map(job => ({
                    ...brief(job), pros: job.pros, cons: job.cons,
                    requirements: job.requirements
                }))
        }),
        tool({
            name: 'write_draft',
            about: 'The writing agent, for one text about one job: '
                + '"cover" letter, "why" this company, "about" them, '
                + 'relevant "experience", one-line "pitch", "message" to '
                + 'a recruiter, "resume" reworked for the job, "answer" '
                + 'to a form question. Forms ask different things: write '
                + 'only what was asked for. All but "answer" are kept in '
                + 'the Apply tab of the job, over the one that was there. '
                + '`question` is the form question, or what the message '
                + 'is about. It knows the profile and how the person '
                + 'writes: use it and give its text as it comes.',
            changes: true,
            input: z.object({
                id, kind: z.enum(DRAFTS), question: z.string().default('')
            }),
            label: input => ({
                cover: 'Wrote a cover letter',
                why: 'Wrote why this company',
                about: 'Wrote about you',
                experience: 'Wrote your relevant experience',
                pitch: 'Wrote a one-line summary',
                answer: 'Wrote an answer',
                message: 'Wrote a message',
                resume: 'Reworked the resume'
            })[input.kind],
            run: ({ id: one, ...input }, signal) =>
                work.draft(one, input, signal)
        }),
        tool({
            name: 'add_job',
            about: 'Saves a job from the link of its posting.',
            changes: true,
            input: z.object({ url: z.url({ protocol: /^https?$/ }) }),
            label: () => 'Saved a job from its link',
            run: async (input, signal) =>
                brief(await work.addFromUrl(input.url, signal))
        }),
        tool({
            name: 'research',
            about: 'The research agent: looks something up on the web, '
                + 'like what a company does, its size, funding, layoffs, '
                + 'what people say of its hiring. It is slow, up to a '
                + 'minute and a half: one call per message, and only when '
                + 'the answer is not in the posting. The question goes to '
                + 'outside services: it never carries the name, email, '
                + 'phone or employers of the person.',
            input: z.object({ question: z.string().min(5).max(1000) }),
            label: input => `Searched the web: ${input.question.slice(0, 80)}`,
            doing: input =>
                `Searching the web: ${input.question.slice(0, 80)}`,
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
                const limit = AbortSignal.timeout(RESEARCH_TIME);
                const asked = ai.ask({
                    prompt: `Look this up on the web and answer in under 250 words,
facts only, each with the address of the page it came from. Say what
you could not find. Be quick: at most 4 searches and 3 pages, at the
same time when you can. Today is ${new Date().toISOString().slice(0, 10)}.

${question}`,
                    schema: z.object({
                        answer: z.string(), sources: z.array(z.string())
                    }),
                    web: true,
                    effort: 'low',
                    signal: AbortSignal.any([signal, limit])
                });
                try {
                    return await asked;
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
        tool({
            name: 'start_hunt',
            about: 'Starts a search for new jobs, in the background: it '
                + 'reads the job sites and scores what is new. `web` also '
                + 'lets the AI search the web, which is slow (up to half '
                + 'an hour) and spends a lot: only when asked for.',
            changes: true,
            input: z.object({ web: z.boolean().default(false) }),
            label: () => 'Started a search for new jobs',
            async run({ web }) {
                const { hunt } = await hunter.start({
                    sources: true, web, score: true
                });
                return { id: hunt.id, follow: 'It shows on the Hunt page' };
            }
        }),
        tool({
            name: 'last_hunts',
            about: 'How the last searches for jobs went: when, how many '
                + 'were found, per site, and what failed.',
            input: z.object({}),
            label: () => 'Looked at the last searches',
            run: async () => (await hunts.list(3)).map(({ log, ...hunt }) => ({
                ...hunt, last_lines: log.slice(-5).map(line => line.text)
            }))
        }),
        tool({
            name: 'save_answer',
            about: 'Keeps the answer to a form question in the bank of '
                + 'answers, in the words of the person, for the next forms.',
            changes: true,
            input: z.object({
                question: z.string().min(3).max(1000),
                answer: z.string().min(1).max(5000)
            }),
            label: input => `Saved an answer: ${input.question.slice(0, 60)}`,
            run: input => answers.create(input)
        }),
        tool({
            name: 'add_case',
            about: 'Adds to the profile something the person says they '
                + 'have done, for the next letters to use: the area '
                + '("Payments"), a short title, and what it was, with '
                + 'what, and what came of it. Only what they said.',
            changes: true,
            input: z.object({
                area: z.string().max(60),
                title: z.string().min(1).max(200),
                text: z.string().min(1).max(3000)
            }),
            label: input => `Added to your profile: ${input.title}`,
            async run(input) {
                const { cases } = await profiles.get();
                const profile = await profiles.update({
                    cases: [...cases, input]
                });
                await jobs.rematch(profile.known);
                return { cases: profile.cases.length };
            }
        })
    ];
}
