import {
    CONTRACTS, HIRERS, REGIONS, SENIORITIES
} from '../../shared/facts.js';
import { ELIGIBLE, REMOTE } from '../../shared/jobs.js';
import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { DRAFTS, SORTS, STATUSES } from '../../shared/jobs.js';
import { aiFor } from '../ai/index.js';
import { HttpError } from '../errors.js';
import { JobModel } from '../models/jobs.js';
import { AnswerModel } from '../models/answers.js';
import { ProfileModel } from '../models/profile.js';
import { SettingsModel } from '../models/settings.js';
import { readPage } from '../page.js';
import {
    draftAnswer,
    draftPrompt,
    kitAnswer,
    kitPrompt,
    pageAnswer,
    pagePrompt
} from '../prompts.js';
import { scoreJobs } from '../scoring.js';

const status = z.enum(STATUSES);
const params = z.object({ id: z.uuid() });
const tag = z.string().trim().toLowerCase().min(1).max(40);

const text = z.string().max(10_000);

const jobInput = z.object({
    title: z.string().trim().min(1).max(300),
    company: z.string().trim().max(200),
    url: z.union([z.literal(''), z.url({ protocol: /^https?$/ })]),
    location: z.string().trim().max(200),
    salary: z.string().trim().max(200),
    description: z.string().max(100_000),
    status,
    favorite: z.boolean(),
    tags: z.array(tag).max(30).transform(tags => [...new Set(tags)]),
    notes: z.string().max(20_000),
    applied_on: z.iso.date().nullable(),
    follow_up_on: z.iso.date().nullable(),
    kit: z.object({
        pitch: text, note: text, about: text, why: text, experience: text,
        missing: z.array(z.string().max(500)).max(10)
    }).nullable()
});

const filters = z.object({
    search: z.string().trim().optional(),
    status: status.optional(),
    tag: tag.optional(),
    source: z.string().optional(),
    minScore: z.coerce.number().int().min(0).max(100).optional(),
    favorite: z.stringbool().optional(),
    skill: z.string().max(40).optional(),
    area: z.string().max(40).optional(),
    region: z.enum(REGIONS).optional(),
    seniority: z.enum(SENIORITIES).optional(),
    contract: z.enum(CONTRACTS).optional(),
    hirer: z.enum(HIRERS).optional(),
    remote: z.enum(REMOTE).optional(),
    eligible: z.enum(ELIGIBLE).optional(),
    hideNo: z.stringbool().optional(),
    sort: z.enum(SORTS).default('score'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(30)
});

const sweepInput = z.object({ maxScore: z.number().int().min(1).max(100) });

const CSV_COLUMNS = [
    'title', 'company', 'location', 'salary', 'status', 'score', 'verdict',
    'summary', 'tags', 'applied_on', 'follow_up_on', 'posted_on', 'source',
    'url', 'notes'
] as const;

function csvCell(value: unknown): string {
    const text = Array.isArray(value) ? value.join(', ') : String(value ?? '');
    return `"${text.replace(/"/g, '""')}"`;
}

const fromUrl = z.object({ url: z.url({ protocol: /^https?$/ }) });

const draftInput = z.object({
    kind: z.enum(DRAFTS),
    question: z.string().trim().max(4000).default('')
});

/** Mounted on /api/jobs. Express 5 forwards what a handler throws. */
export function jobRoutes(db: Knex): Router {
    const router = Router();
    const jobs = new JobModel(db);
    const profiles = new ProfileModel(db);
    const settings = new SettingsModel(db);
    const answers = new AnswerModel(db);

    router.get('/', async (req, res) => {
        const page = await jobs.list(filters.parse(req.query));
        res.json({ ok: true, ...page });
    });

    router.post('/', async (req, res) => {
        const input = jobInput.partial().required({ title: true })
            .parse(req.body);
        res.status(201).json({ ok: true, job: await jobs.create(input) });
    });

    router.get('/export.csv', async (_req, res) => {
        const lines = (await jobs.all()).map(job =>
            CSV_COLUMNS.map(column => csvCell(job[column])).join(','));
        res.attachment('jobpit.csv')
            .send([CSV_COLUMNS.join(','), ...lines].join('\n'));
    });

    router.post('/sweep', async (req, res) => {
        const { maxScore } = sweepInput.parse(req.body);
        res.json({ ok: true, archived: await jobs.sweep(maxScore) });
    });

    // The AI reads the posting, so pasting a link is enough.
    router.post('/from-url', async (req, res) => {
        const { url } = fromUrl.parse(req.body);
        const ai = aiFor(await settings.get());
        const text = await readPage(url);
        if (!text && !ai.canSearch) {
            throw new HttpError('unreachable', 422, `${url} has no text`);
        }
        const page = await ai.ask({
            prompt: pagePrompt(url, text), schema: pageAnswer, web: !text
        });
        if (!page.is_job || !page.title) {
            throw new HttpError('unreachable', 422, `${url} is not a job`);
        }
        const job = await jobs.create({
            url,
            title: page.title,
            company: page.company,
            location: page.location,
            salary: page.salary,
            description: page.description
        });
        res.status(201).json({ ok: true, job });
    });

    router.get('/:id', async (req, res) => {
        const { id } = params.parse(req.params);
        res.json({ ok: true, job: await jobs.get(id) });
    });

    router.patch('/:id', async (req, res) => {
        const { id } = params.parse(req.params);
        const changes = jobInput.partial().parse(req.body);
        res.json({ ok: true, job: await jobs.update(id, changes) });
    });

    router.delete('/:id', async (req, res) => {
        await jobs.remove(params.parse(req.params).id);
        res.json({ ok: true });
    });

    router.post('/:id/score', async (req, res) => {
        const job = await jobs.get(params.parse(req.params).id);
        const ai = aiFor(await settings.get(), 'score');
        const [scored] = await scoreJobs(
            ai, jobs, await profiles.get(), [job]
        );
        if (!scored) {
            throw new HttpError('aiFailed', 502, 'The AI skipped the job');
        }
        res.json({ ok: true, job: scored });
    });

    router.post('/:id/draft', async (req, res) => {
        const job = await jobs.get(params.parse(req.params).id);
        const ai = aiFor(await settings.get());
        const { text, missing } = await ai.ask({
            prompt: draftPrompt(
                await profiles.get(), job, draftInput.parse(req.body),
                await answers.list()
            ),
            schema: draftAnswer
        });
        res.json({ ok: true, text, missing });
    });

    // Every text the application form will ask, in one go, kept with
    // the job so it is there to copy when the form is open.
    router.post('/:id/kit', async (req, res) => {
        const job = await jobs.get(params.parse(req.params).id);
        const kit = await aiFor(await settings.get()).ask({
            prompt: kitPrompt(
                await profiles.get(), job, await answers.list()
            ),
            schema: kitAnswer
        });
        res.json({ ok: true, job: await jobs.update(job.id, { kit }) });
    });

    return router;
}
