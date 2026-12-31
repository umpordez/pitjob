import type { Knex } from 'knex';
import { z } from 'zod';
import type { About } from '#shared/company.js';
import type {
    Draft, DraftInput, Job, JobInput, KitText
} from '#shared/jobs.js';
import type {
    Practice,
    Training,
    TrainingInput
} from '#shared/sayk.js';
import type { Profile, ProfileInput } from '#shared/profile.js';
import {
    statusAfter,
    type ReplyFound,
    type ReplyInput,
    type ReplySaved
} from '#shared/replies.js';
import { aiFor } from '../ai/index.js';
import { Companies } from '../crawler/companies.js';
import { HttpError } from '../errors.js';
import { AnswerModel } from '../models/answers.js';
import { HistoryModel } from '../models/history.js';
import { JobModel } from '../models/jobs.js';
import { ProfileModel } from '../models/profile.js';
import { SettingsModel } from '../models/settings.js';
import { interviewAt } from '../crawler/interviews.js';
import { datesOnBoard } from '../crawler/job-sources/index.js';
import { checkLink, readPosting } from '../crawler/page.js';
import { makeInterview } from '../sayk/interview.js';
import { reportOf } from '../sayk/report.js';
import { makeTraining } from '../sayk/training.js';
import {
    draftPrompt, pagePrompt, practiceRequest, replyPrompt, tldrPrompt
} from '../prompts/index.js';
import { isSent, matchReply } from './replies.js';
import { scoreJobs } from '../scoring/score-jobs.js';
import { inParallel } from '../util.js';

const LINKS_AT_ONCE = 4;
const NEXT_JOBS = 3;

const dayIn = (text: string) => z.iso.date().safeParse(text).data ?? null;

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

    async addFromUrl(url: string, signal?: AbortSignal): Promise<Job> {
        const ai = aiFor(await this.settings.get());
        const { text, ...marked } = await readPosting(url, signal);
        if (!text && !ai.canSearch) {
            throw new HttpError('unreachable', 422, `${url} has no text`);
        }
        const page = await ai.ask({ ...pagePrompt(url, text), signal });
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
        await this.jobs.saveLinkCheck(job.id, false, {
            ...marked, posted_on: marked.posted_on ?? dayIn(page.posted_on)
        });
        await this.companies.fillCompanies(signal, job.id);
        await this.history.add(job.id, 'added');
        return this.jobs.get(job.id);
    }

    async change(
        id: string, changes: Partial<JobInput>
    ): Promise<{ before: Job; after: Job; versions: string[] }> {
        const before = await this.jobs.get(id);
        const after = await this.jobs.update(id, changes);
        await this.history.addChanges(before, after);
        const versions = isSent(after.status) && !isSent(before.status)
            ? await this.dropVersions(id)
            : [];
        return { before, after, versions };
    }

    async dropVersions(id?: string): Promise<string[]> {
        const dropped = await this.jobs.dropVersions(id);
        for (const one of dropped) {
            await this.history.add(one, 'status', {
                from: 'new', to: 'archived'
            });
        }
        return dropped;
    }

    async setDuplicate(id: string, of: string): Promise<Job> {
        const original = await this.jobs.get(of);
        const job = await this.jobs.get(id);
        if (id === of || original.duplicate_of) {
            throw new HttpError(
                'invalid', 400, 'The original has to be another job, and '
                    + 'not a duplicate itself'
            );
        }
        if (job.applied_on && !original.applied_on) {
            throw new HttpError(
                'invalid', 400, 'The one applied to is the original'
            );
        }
        const after = await this.jobs.setDuplicate(id, of);
        await this.history.add(id, 'duplicate');
        return after;
    }

    async setClosed(id: string, closed: boolean): Promise<Job> {
        const before = await this.jobs.get(id);
        const after = await this.jobs.setClosed(id, closed);
        if (!!before.utc_closed_on !== closed) {
            await this.history.add(id, 'closed', { on: closed });
        }
        return after;
    }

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

    async checkLinks(
        jobs: Pick<Job, 'id' | 'url' | 'posted_on'>[], signal?: AbortSignal
    ): Promise<number> {
        let gone = 0;
        await inParallel(jobs, LINKS_AT_ONCE, async job => {
            signal?.throwIfAborted();
            const { gone: isGone, ...marked } =
                await checkLink(job.url, signal);
            const isDated = isGone || job.posted_on || marked.posted_on;
            await this.jobs.saveLinkCheck(job.id, isGone, isDated
                ? marked
                : await datesOnBoard(job.url, signal));
            gone += Number(isGone);
        });
        return gone;
    }

    async tldr(id: string, signal?: AbortSignal): Promise<Job> {
        const job = await this.jobs.get(id);
        const settings = await this.settings.get();
        const ai = aiFor(settings, 'score');
        const { name, client, ...tldr } = await ai.ask({
            ...tldrPrompt(job, settings.locale), signal
        });
        return this.jobs.saveTldr(job, tldr, name, client);
    }

    async about(id: string, signal?: AbortSignal): Promise<About> {
        const about = await this.companies.research(
            await this.jobs.get(id), signal
        );
        await this.history.add(id, 'researched');
        return about;
    }

    async draft(
        id: string, input: DraftInput, signal?: AbortSignal
    ): Promise<Draft> {
        const job = await this.jobs.get(id);
        const settings = await this.settings.get();
        const draft = await aiFor(settings).ask({
            ...draftPrompt(
                await this.profiles.get(), job, input,
                await this.answers.list(), await this.companies.about(job),
                input.kind === 'prep' ? await interviewAt(job) : null,
                settings.locale
            ),
            signal
        });
        if (input.kind !== 'answer') {
            await this.saveDraft(id, input.kind, draft.text);
        }
        return draft;
    }

    async saveDraft(
        id: string, kind: KitText, text: string
    ): Promise<void> {
        await this.jobs.update(id, { kit: { [kind]: text } });
        await this.history.add(id, 'wrote', { text: kind });
    }

    async readReply(text: string, signal?: AbortSignal): Promise<ReplyFound> {
        const settings = await this.settings.get();
        const { is_reply, ...read } = await aiFor(settings, 'score').ask({
            ...replyPrompt(
                await this.profiles.get(), text, settings.locale
            ),
            signal
        });
        if (!is_reply) {
            throw new HttpError(
                'notReply', 422, 'Not an answer to an application'
            );
        }
        return {
            reply: { ...read, received_on: dayIn(read.received_on) },
            ...matchReply(read, await this.jobs.toMatch())
        };
    }

    async saveReply(input: ReplyInput): Promise<ReplySaved> {
        const { job_id, title, company, kind, received_on } = input;
        const found = job_id
            ? await this.jobs.get(job_id)
            : await this.jobs.create({ title, company, status: 'applied' });
        if (!job_id) {
            await this.history.add(found.id, 'added');
        }
        const { after: job } = await this.change(found.id, {
            status: statusAfter(kind, found.status),
            applied_on: input.applied_on ?? found.applied_on
                ?? (kind === 'received' ? received_on : null)
        });
        await this.history.add(job.id, 'replied', {
            reply: kind, said: input.summary, message: input.message,
            received_on
        });
        return {
            job,
            next: kind === 'rejection'
                ? await this.jobs.bestNew(job.company, NEXT_JOBS)
                : []
        };
    }

    async practice(
        id: string, refresh = false, signal?: AbortSignal
    ): Promise<Practice> {
        const job = await this.jobs.get(id);
        if (job.practice && !refresh) {
            return job.practice;
        }
        const settings = await this.settings.get();
        const interview = await makeInterview(aiFor(settings), {
            job,
            profile: await this.profiles.get(),
            answers: await this.answers.list(),
            about: await this.companies.about(job),
            interview: await interviewAt(job),
            locale: settings.locale
        }, signal);
        const saved = await this.jobs.saveInterview(id, interview);
        await this.history.add(id, 'practice');
        return saved.practice as Practice;
    }

    async makeTraining(
        input: TrainingInput, signal?: AbortSignal
    ): Promise<Training> {
        const settings = await this.settings.get();
        return makeTraining(aiFor(settings), {
            input,
            job: input.job_id ? await this.jobs.get(input.job_id) : null,
            profile: await this.profiles.get(),
            answers: await this.answers.list(),
            locale: settings.locale
        }, signal);
    }

    async practiceRequest(input: TrainingInput): Promise<string> {
        return practiceRequest(
            await this.profiles.get(),
            await this.answers.list(),
            input.job_id ? await this.jobs.get(input.job_id) : null,
            input,
            (await this.settings.get()).locale
        );
    }

    async savePracticeReport(id: string, exported: string): Promise<Practice> {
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
