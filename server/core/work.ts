import type { Knex } from 'knex';
import type { About } from '../../shared/company.js';
import type {
    Draft,
    DraftInput,
    Job,
    JobInput,
    KitText
} from '../../shared/jobs.js';
import type { Practice } from '../../shared/practice.js';
import type { Profile, ProfileInput } from '../../shared/profile.js';
import { aiFor } from './ai/index.js';
import { Companies } from './companies.js';
import { HttpError } from './errors.js';
import { AnswerModel } from './models/answers.js';
import { HistoryModel } from './models/history.js';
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
 * What is done to a job or to the profile, with everything that goes
 * with it: the line in the job's history, the jobs matched again.
 * The buttons of the app, the assistant of the chat and the MCP all
 * come here, so one of them cannot forget a part.
 */
export class Work {
    private readonly jobs: JobModel;
    private readonly profiles: ProfileModel;
    private readonly settings: SettingsModel;
    private readonly answers: AnswerModel;
    private readonly companies: Companies;
    private readonly history: HistoryModel;

    constructor(db: Knex) {
        this.jobs = new JobModel(db);
        this.profiles = new ProfileModel(db);
        this.settings = new SettingsModel(db);
        this.answers = new AnswerModel(db);
        this.companies = new Companies(db);
        this.history = new HistoryModel(db);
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
        await this.history.add(job.id, 'added');
        return this.jobs.get(job.id);
    }

    /** Changes a job, and its history says what moved. */
    async change(
        id: string, changes: Partial<JobInput>
    ): Promise<{ before: Job; after: Job }> {
        const before = await this.jobs.get(id);
        const after = await this.jobs.update(id, changes);
        await this.history.changed(before, after);
        return { before, after };
    }

    /**
     * Changes the profile. What they know changed, so how much each
     * job looks like them did too.
     */
    async changeProfile(changes: Partial<ProfileInput>): Promise<Profile> {
        const profile = await this.profiles.update(changes);
        await this.jobs.rematch(profile.known);
        return profile;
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
        const about = await this.companies.research(
            await this.jobs.get(id), signal
        );
        await this.history.add(id, 'researched');
        return about;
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
            // An answer is to a form, and is kept in Answers or nowhere.
            await this.history.add(id, 'wrote', { text: input.kind });
        }
        return draft;
    }

    /** Keeps a text someone else wrote, where draft() keeps its own. */
    async keepDraft(
        id: string, kind: KitText, text: string
    ): Promise<void> {
        await this.jobs.update(id, { kit: { [kind]: text } });
        await this.history.add(id, 'wrote', { text: kind });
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
        const saved = await this.jobs.savePack(id, pack);
        // One that was kept is only shown again, with no line.
        await this.history.add(id, 'practice');
        return saved.practice as Practice;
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
        const saved = await this.jobs.saveReport(id, report);
        await this.history.add(id, 'practiced');
        return saved.practice as Practice;
    }
}
