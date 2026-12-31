import type { Knex } from 'knex';
import type { Hunt, HuntInput } from '#shared/hunts.js';
import { HttpError } from '#core/errors.js';
import { Work } from '#core/jobs/work.js';
import { logStep } from '#core/log.js';
import { HuntModel } from '#core/models/hunts.js';
import { JobModel } from '#core/models/jobs.js';
import { isFilled, ProfileModel } from '#core/models/profile.js';
import { SettingsModel } from '#core/models/settings.js';
import { HuntRun } from './hunt-run.js';
import { checkOldLinks } from './link-check.js';

const CHECK_EVERY = 10 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const MORNING_HOUR = 6;

export function morningOf(now: Date): Date | null {
    const start = new Date(now);
    start.setHours(MORNING_HOUR, 0, 0, 0);
    return now >= start ? start : null;
}

export class Hunter {
    private readonly hunts: HuntModel;
    private readonly jobs: JobModel;
    private readonly profiles: ProfileModel;
    private readonly settings: SettingsModel;
    private readonly work: Work;
    private readonly closing = new AbortController();
    private isBusy = false;
    private isChecking = false;
    private current: { run: HuntRun; done: Promise<void> } | null = null;
    private timer: NodeJS.Timeout | undefined;

    constructor(private readonly db: Knex) {
        this.hunts = new HuntModel(db);
        this.jobs = new JobModel(db);
        this.profiles = new ProfileModel(db);
        this.settings = new SettingsModel(db);
        this.work = new Work(db);
    }

    get running(): boolean {
        return this.isBusy;
    }

    async start(input: HuntInput): Promise<Hunt> {
        if (this.isBusy) {
            throw new HttpError('busy', 409, 'A search is already running');
        }
        this.isBusy = true;
        try {
            const profile = await this.profiles.get();
            if (!isFilled(profile)) {
                throw new HttpError('noProfile', 409, 'The profile is empty');
            }
            const hunt = await this.hunts.create(input.web);
            const run = new HuntRun(this.db, hunt.id, input, profile);
            this.current = { run, done: this.follow(run) };
            return hunt;
        } catch (err) {
            this.isBusy = false;
            throw err;
        }
    }

    stop(id: string): void {
        if (this.current?.run.id === id) {
            this.current.run.stop();
        }
    }

    async close(): Promise<void> {
        clearInterval(this.timer);
        this.closing.abort();
        this.current?.run.stop();
        await this.current?.done;
    }

    watch(): void {
        this.timer = setInterval(() => void this.check(), CHECK_EVERY);
        void this.check();
    }

    private async follow(run: HuntRun): Promise<void> {
        logStep('jobhunter', 'The search started');
        try {
            await run.run();
        } catch (err) {
            console.error('[hunt] could not be closed', err);
        } finally {
            logStep('jobhunter', 'The search ended');
            this.current = null;
            this.isBusy = false;
        }
    }

    private async check(): Promise<void> {
        if (this.isChecking) {
            return;
        }
        this.isChecking = true;
        try {
            await this.startIfDue();
            if (!this.isBusy) {
                await checkOldLinks(
                    this.jobs, this.work,
                    text => logStep('jobhunter', text),
                    this.closing.signal
                );
            }
        } catch (err) {
            if (!this.closing.signal.aborted) {
                console.error('[hunt] automatic check failed', err);
            }
        } finally {
            this.isChecking = false;
        }
    }

    private async startIfDue(): Promise<void> {
        if (this.isBusy) {
            return;
        }
        const settings = await this.settings.get();
        const web = settings.morning_search && await this.isMorningDue();
        if (web || await this.isUpdateDue(settings.auto_hours)) {
            await this.start({ sources: true, web, score: true });
        }
    }

    private async isMorningDue(): Promise<boolean> {
        const morning = morningOf(new Date());
        return !!morning && !await this.hunts.wentToWeb(morning);
    }

    private async isUpdateDue(everyHours: number): Promise<boolean> {
        const [last] = await this.hunts.list(1);
        const lastStart = last ? new Date(last.utc_created_on).getTime() : 0;
        return everyHours > 0 && Date.now() - lastStart > everyHours * HOUR;
    }
}
