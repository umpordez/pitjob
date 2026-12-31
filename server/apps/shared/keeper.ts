import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import type { Knex } from 'knex';
import { JobhunterClient } from '#core/jobhunter-client.js';
import { SettingsModel } from '#core/models/settings.js';
import { currentBuild } from '#core/build.js';
import { fileFor } from '#core/config.js';
import { env } from '#core/env.js';
import { nodeArgs } from './launch.js';

const START_TIMEOUT = 30_000;

export async function findJobhunter(db: Knex): Promise<JobhunterClient> {
    const { id } = await new SettingsModel(db).get();
    return new JobhunterClient(Number(env.jobhunterPort), id);
}

export class Keeper {
    private readonly build = currentBuild();
    private isSettled = false;

    constructor(
        readonly jobhunter: JobhunterClient,
        private readonly database: string | undefined
    ) {}

    private spawn(): string {
        const log = fileFor('jobhunter.log');
        const out = fs.openSync(log, 'w', 0o600);
        const child = spawn(
            process.execPath,
            nodeArgs(['jobhunter', '--attached']),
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
            if (!!await this.jobhunter.readHealth() === isUp) {
                return true;
            }
            await wait(200);
        }
        return false;
    }

    async ensure(): Promise<void> {
        const health = await this.jobhunter.readHealth();
        if (health) {
            this.isSettled ||= !health.attached
                || health.build === this.build;
            if (this.isSettled || health.running) {
                return;
            }
            await this.jobhunter.shutdown();
            await this.until(false);
        }
        const log = this.spawn();
        if (!await this.until(true)) {
            throw new Error(`It did not start. See ${log}`);
        }
    }

    async blocked(): Promise<string> {
        const health = await this.jobhunter.readHealth();
        if (!health) {
            return '';
        }
        if (!health.attached) {
            return `already up on port ${this.jobhunter.port}, on its own. `
                + 'What it does shows where it runs';
        }
        if (health.running) {
            return 'a search is already running. What it does is in '
                + fileFor('jobhunter.log');
        }
        await this.jobhunter.shutdown();
        return await this.until(false) ? '' : 'the last one does not shut down';
    }
}
