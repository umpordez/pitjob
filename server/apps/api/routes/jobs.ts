import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import {
    CONTRACTS, HIRERS, REGIONS, SENIORITIES
} from '../../../../shared/facts.js';
import {
    DRAFTS,
    ELIGIBLE,
    HEATS,
    KIT_TEXTS,
    PILES,
    POSTINGS,
    REMOTE,
    SORTS,
    STATUSES
} from '../../../../shared/jobs.js';
import { Companies } from '../../../core/companies.js';
import { HttpError } from '../../../core/errors.js';
import { interviewAt } from '../../../core/interviews.js';
import { HistoryModel } from '../../../core/models/history.js';
import { JobModel } from '../../../core/models/jobs.js';
import { fileOf, fileText } from '../../../core/practice.js';
import { Work } from '../../../core/work.js';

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
    kit: z.partialRecord(z.enum(KIT_TEXTS), text).nullable()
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
    heat: z.enum(HEATS).optional(),
    posting: z.enum(POSTINGS).optional(),
    region: z.enum(REGIONS).optional(),
    seniority: z.enum(SENIORITIES).optional(),
    contract: z.enum(CONTRACTS).optional(),
    hirer: z.enum(HIRERS).optional(),
    remote: z.enum(REMOTE).optional(),
    eligible: z.enum(ELIGIBLE).optional(),
    hideNo: z.stringbool().optional(),
    pile: z.enum(PILES).optional(),
    since: z.iso.datetime().optional(),
    facets: z.stringbool().optional(),
    sort: z.enum(SORTS).default('score'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(30)
});

const sweepInput = z.object({ maxScore: z.number().int().min(1).max(100) });

const CSV_COLUMNS = [
    'title', 'company', 'location', 'salary', 'status', 'score', 'verdict',
    'summary', 'tags', 'applied_on', 'follow_up_on', 'posted_on', 'apply_by',
    'source', 'url', 'notes'
] as const;

function csvCell(value: unknown): string {
    const text = Array.isArray(value) ? value.join(', ') : String(value ?? '');
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
}

const fromUrl = z.object({ url: z.url({ protocol: /^https?$/ }) });

const duplicateInput = z.object({ of: z.uuid() });
const closedInput = z.object({ closed: z.boolean() });

const draftInput = z.object({
    kind: z.enum(DRAFTS),
    question: z.string().trim().max(4000).default('')
});

const practiceInput = z.object({ refresh: z.boolean().default(false) });

const reportInput = z.object({ export: z.string().min(2) });

export function jobRoutes(db: Knex): Router {
    const router = Router();
    const jobs = new JobModel(db);
    const work = new Work(db);
    const companies = new Companies(db);
    const history = new HistoryModel(db);

    router.get('/', async (req, res) => {
        const page = await jobs.list(filters.parse(req.query));
        res.json({ ok: true, ...page });
    });

    router.post('/', async (req, res) => {
        const input = jobInput.partial().required({ title: true })
            .parse(req.body);
        const job = await jobs.create(input);
        await history.add(job.id, 'added');
        res.status(201).json({ ok: true, job });
    });

    router.get('/export.csv', async (_req, res) => {
        const lines = (await jobs.all()).map(job =>
            CSV_COLUMNS.map(column => csvCell(job[column])).join(','));
        res.attachment('pitjob.csv')
            .send([CSV_COLUMNS.join(','), ...lines].join('\n'));
    });

    router.post('/sweep', async (req, res) => {
        const { maxScore } = sweepInput.parse(req.body);
        res.json({ ok: true, archived: await jobs.sweep(maxScore) });
    });

    router.post('/from-url', async (req, res) => {
        const { url } = fromUrl.parse(req.body);
        const job = await work.addFromUrl(url);
        res.status(201).json({ ok: true, job });
    });

    router.get('/:id', async (req, res) => {
        const { id } = params.parse(req.params);
        const job = await jobs.get(id);
        res.json({
            ok: true, job,
            applied: await jobs.appliedAt(job),
            original: await jobs.originalOf(job),
            same: await jobs.sameEmployer(job),
            about: await companies.about(job),
            history: await history.ofJob(id)
        });
    });

    router.get('/:id/interview', async (req, res) => {
        const job = await jobs.get(params.parse(req.params).id);
        res.json({ ok: true, interview: await interviewAt(job) });
    });

    router.patch('/:id', async (req, res) => {
        const { id } = params.parse(req.params);
        const changes = jobInput.partial().parse(req.body);
        const { after: job, versions } = await work.change(id, changes);
        res.json({ ok: true, job, versions });
    });

    router.delete('/:id', async (req, res) => {
        await jobs.remove(params.parse(req.params).id);
        res.json({ ok: true });
    });

    router.post('/:id/duplicate', async (req, res) => {
        const { id } = params.parse(req.params);
        const { of } = duplicateInput.parse(req.body);
        res.json({ ok: true, job: await work.setDuplicate(id, of) });
    });

    router.post('/:id/closed', async (req, res) => {
        const { id } = params.parse(req.params);
        const { closed } = closedInput.parse(req.body);
        res.json({ ok: true, job: await work.setClosed(id, closed) });
    });

    router.post('/:id/score', async (req, res) => {
        const [job] = await work.score([params.parse(req.params).id]);
        res.json({ ok: true, job });
    });

    router.post('/:id/tldr', async (req, res) => {
        const job = await work.tldr(params.parse(req.params).id);
        res.json({ ok: true, job });
    });

    router.post('/:id/about', async (req, res) => {
        const { id } = params.parse(req.params);
        const about = await work.about(id);
        res.json({ ok: true, about });
    });

    router.post('/:id/draft', async (req, res) => {
        const { id } = params.parse(req.params);
        const input = draftInput.parse(req.body);
        const draft = await work.draft(id, input);
        res.json({ ok: true, ...draft });
    });

    router.post('/:id/practice', async (req, res) => {
        const { id } = params.parse(req.params);
        const { refresh } = practiceInput.parse(req.body ?? {});
        const practice = await work.practice(id, refresh);
        res.json({ ok: true, practice });
    });

    router.get('/:id/practice.json', async (req, res) => {
        const { practice } = await jobs.get(params.parse(req.params).id);
        if (!practice) {
            throw new HttpError('notFound', 404, 'No practice pack yet');
        }
        res.set(
            'Content-Disposition',
            `attachment; filename="${fileOf(practice.pack)}"`
        ).type('json').send(fileText(practice.pack));
    });

    router.post('/:id/practice/report', async (req, res) => {
        const { id } = params.parse(req.params);
        const { export: exported } = reportInput.parse(req.body);
        const practice = await work.practiced(id, exported);
        res.json({ ok: true, practice });
    });

    return router;
}
