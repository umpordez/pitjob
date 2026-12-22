import type { Knex } from 'knex';
import type { About } from '../../shared/company.js';
import type { Draft, DraftInput, Job } from '../../shared/jobs.js';
import type { Practice } from '../../shared/practice.js';
import { aiFor } from './ai/index.js';
import { Companies } from './companies.js';
import { HttpError } from './errors.js';
import { AnswerModel } from './models/answers.js';
import { JobModel } from './models/jobs.js';
import { ProfileModel } from './models/profile.js';
import { SettingsModel } from './models/settings.js';
import { isGone, readPage } from './page.js';
import { makePack, reportOf } from './practice.js';
import {
    draftAnswer,
    draftPrompt,
    pageAnswer,
    pagePrompt,
    tldrAnswer,
    tldrPrompt
} from './prompts.js';
import { scoreJobs } from './scoring.js';
import { inParallel } from './util.js';

const LINKS_AT_ONCE = 4;

/**
 * What the AI does for one job. The buttons of the app and the
 * assistant of the chat both come here.
 */
export class Work {
    private readonly jobs: JobModel;
    private readonly profiles: ProfileModel;
    private readonly settings: SettingsModel;
    private readonly answers: AnswerModel;
    private readonly companies: Companies;

    constructor(db: Knex) {
        this.jobs = new JobModel(db);
        this.profiles = new ProfileModel(db);
        this.settings = new SettingsModel(db);
        this.answers = new AnswerModel(db);
        this.companies = new Companies(db);
    }

    /** The AI reads the posting, so pasting a link is enough. */
    async addFromUrl(url: string, signal?: AbortSignal): Promise<Job> {
        const ai = aiFor(await this.settings.get());
        const text = await readPage(url, signal);
        if (!text && !ai.canSearch) {
            throw new HttpError('unreachable', 422, `${url} has no text`);
        }
        const page = await ai.ask({
            prompt: pagePrompt(url, text), schema: pageAnswer, web: !text,
            signal
        });
        if (!page.is_job || !page.title) {
            throw new HttpError('unreachable', 422, `${url} is not a job`);
        }
        const job = await this.jobs.create({
            url,
            title: page.title,
            company: page.company,
            location: page.location,
            salary: page.salary,
            description: page.description
        });
        await this.companies.find(signal, job.id);
        return this.jobs.get(job.id);
    }

    async score(ids: string[], signal?: AbortSignal): Promise<Job[]> {
        const settings = await this.settings.get();
        const ai = aiFor(settings, 'score');
        const batch = await Promise.all(ids.map(id => this.jobs.get(id)));
        const scored = await scoreJobs(
            ai, this.jobs, await this.profiles.get(), batch,
            settings.locale, signal
        );
        if (!scored.length) {
            throw new HttpError('aiFailed', 502, 'The AI skipped the job');
        }
        return scored;
    }

    /** Opens each posting, closes the ones that are gone, counts them. */
    async checkLinks(
        jobs: Pick<Job, 'id' | 'url'>[], signal?: AbortSignal
    ): Promise<number> {
        let gone = 0;
        await inParallel(jobs, LINKS_AT_ONCE, async job => {
            signal?.throwIfAborted();
            const isClosed = await isGone(job.url, signal);
            await this.jobs.linkChecked(job.id, isClosed);
            gone += Number(isClosed);
        });
        return gone;
    }

    /** What the company does and what the work is, without a score. */
    async tldr(id: string, signal?: AbortSignal): Promise<Job> {
        const job = await this.jobs.get(id);
        const settings = await this.settings.get();
        const ai = aiFor(settings, 'score');
        const { name, client, ...tldr } = await ai.ask({
            prompt: tldrPrompt(job, settings.locale),
            schema: tldrAnswer,
            effort: 'low',
            signal
        });
        return this.jobs.saveTldr(job, tldr, name, client);
    }

    /** Looks the company up on the web, for this job and its others. */
    async about(id: string, signal?: AbortSignal): Promise<About> {
        return this.companies.research(await this.jobs.get(id), signal);
    }

    /**
     * One text for one job. All but the answers are kept with it, so
     * they are there to copy when the form is open.
     */
    async draft(
        id: string, input: DraftInput, signal?: AbortSignal
    ): Promise<Draft> {
        const job = await this.jobs.get(id);
        const settings = await this.settings.get();
        const draft = await aiFor(settings).ask({
            prompt: draftPrompt(
                await this.profiles.get(), job, input,
                await this.answers.list(), await this.companies.about(job),
                settings.locale
            ),
            schema: draftAnswer,
            signal
        });
        if (input.kind !== 'answer') {
            await this.jobs.update(id, { kit: { [input.kind]: draft.text } });
        }
        return draft;
    }

    /**
     * The interview of a job to practice out loud, for SayK. Made once
     * and kept; `refresh` makes another, with other questions.
     */
    async practice(
        id: string, refresh = false, signal?: AbortSignal
    ): Promise<Practice> {
        const job = await this.jobs.get(id);
        if (job.practice && !refresh) {
            return job.practice;
        }
        const settings = await this.settings.get();
        const pack = await makePack(aiFor(settings), {
            job,
            profile: await this.profiles.get(),
            answers: await this.answers.list(),
            about: await this.companies.about(job),
            locale: settings.locale
        }, signal);
        return (await this.jobs.savePack(id, pack)).practice as Practice;
    }

    /** Reads what SayK exported, and keeps how the practice went. */
    async practiced(id: string, exported: string): Promise<Practice> {
        const { practice } = await this.jobs.get(id);
        if (!practice) {
            throw new HttpError(
                'notFound', 404, 'This job has no practice pack yet'
            );
        }
        const report = reportOf(practice.pack, exported);
        return (await this.jobs.saveReport(id, report)).practice as Practice;
    }
}
