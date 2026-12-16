import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { currentBuild } from '../../core/build.js';
import { fileFor } from '../../core/config.js';
import type { Jobhunter } from '../../core/jobhunter.js';

const CHECK_EVERY = 15_000;
// A slow computer, with tables to create.
const START_TIMEOUT = 30_000;

/**
 * Keeps a jobhunter up for whoever types only `pitjob`. It is a process
 * of its own, so a search goes on while the site restarts or updates,
 * and it leaves by itself some time after the site does.
 */
export class Keeper {
    private readonly build = currentBuild();
    private problem = '';
    // Once ours was up, another one is from a newer site: leave it.
    private isSettled = false;

    constructor(
        private readonly jobhunter: Jobhunter,
        private readonly database: string | undefined
    ) {}

    private spawn(): string {
        const log = fileFor('jobhunter.log');
        const out = fs.openSync(log, 'w', 0o600);
        // The same command that started this one, tsx included.
        const child = spawn(
            process.execPath,
            [...process.execArgv, process.argv[1], 'jobhunter', '--attached'],
            {
                detached: true,
                windowsHide: true,
                stdio: ['ignore', out, out],
                env: {
                    ...process.env,
                    ...this.database && {
                        PITJOB_DATABASE_URL: this.database
                    },
                    JOBHUNTER_HTTP_PORT: String(this.jobhunter.port)
                }
            }
        );
        child.once('error', err => {
            console.error('[jobhunter] could not start', err);
        });
        child.unref();
        fs.closeSync(out);
        return log;
    }

    private async until(isUp: boolean): Promise<boolean> {
        const limit = Date.now() + START_TIMEOUT;
        while (Date.now() < limit) {
            if (!!await this.jobhunter.look() === isUp) {
                return true;
            }
            await wait(200);
        }
        return false;
    }

    /** Starts one if there is none, and replaces one with older code. */
    async ensure(): Promise<void> {
        const health = await this.jobhunter.look();
        if (health) {
            this.isSettled ||= !health.attached
                || health.build === this.build;
            // In the middle of a search it stays: the next check sees.
            if (this.isSettled || health.running) {
                return;
            }
            await this.jobhunter.quit();
            await this.until(false);
        }
        const log = this.spawn();
        if (!await this.until(true)) {
            throw new Error(`It did not start. See ${log}`);
        }
    }

    /** Checks now and then, which also tells it that the site is open. */
    async watch(): Promise<void> {
        for (;;) {
            try {
                await this.ensure();
                this.problem = '';
            } catch (err) {
                // Once, not on every check.
                const { message } = err as Error;
                if (message !== this.problem) {
                    console.error(`[jobhunter] ${message}`);
                }
                this.problem = message;
            }
            await wait(CHECK_EVERY);
        }
    }
}
