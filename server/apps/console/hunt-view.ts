import { setTimeout as wait } from 'node:timers/promises';
import type { Knex } from 'knex';
import type { Hunt, HuntLine } from '#shared/hunts.js';
import type { JobhunterClient } from '#core/jobhunter-client.js';
import { HuntModel } from '#core/models/hunts.js';
import type { Status } from './status.js';
import { bold, canDraw, count, dim, mark, spin, took } from './terminal.js';

export function isPassing(text: string): boolean {
    return /: read \d+, \d+ new$/.test(text)
        || /^Scored \d+ of \d+$/.test(text);
}

function elapsed(hunt: Hunt, now = Date.now()): number {
    const end = hunt.utc_finished_on
        ? new Date(hunt.utc_finished_on).getTime()
        : now;
    return end - new Date(hunt.utc_created_on).getTime();
}

export function progress(hunt: Hunt, doing: string, now = Date.now()): string {
    const totals = [
        hunt.found && `${hunt.found.toLocaleString('en-US')} read`,
        hunt.created && `${hunt.created} new`,
        hunt.scored && `${hunt.scored} scored`,
        took(elapsed(hunt, now))
    ].filter(Boolean).join(', ');
    return `${doing}  (${totals})`;
}

export class HuntView {
    private readonly hunts: HuntModel;
    private readonly spinner = spin('Starting');
    private doing = 'Starting';
    private shownLines = 0;

    constructor(
        db: Knex,
        private readonly jobhunter: JobhunterClient,
        private readonly id: string
    ) {
        this.hunts = new HuntModel(db);
    }

    async follow(): Promise<Hunt> {
        try {
            let hunt = await this.show();
            while (hunt.status === 'running') {
                await this.checkJobhunter();
                await wait(1000);
                hunt = await this.show();
            }
            return hunt;
        } finally {
            this.spinner.stop();
        }
    }

    private async show(): Promise<Hunt> {
        const hunt = await this.hunts.get(this.id);
        hunt.log.slice(this.shownLines).forEach(line => this.showLine(line));
        this.shownLines = hunt.log.length;
        this.spinner.say(progress(hunt, this.doing));
        return hunt;
    }

    private showLine({ level, text }: HuntLine): void {
        if (level === 'error') {
            this.spinner.keep(`  ${mark('warn')} ${text}`);
            return;
        }
        this.doing = text;
        if (!canDraw() || !isPassing(text)) {
            this.spinner.keep(`  ${text}`);
        }
    }

    private async checkJobhunter(): Promise<void> {
        if (!await this.jobhunter.isUp()) {
            throw new Error('The jobhunter stopped in the middle. What '
                + 'happened is where it runs, or in '
                + '~/.config/pitjob/jobhunter.log');
        }
    }
}

function titleOf({ status, error }: Hunt, time: string): string {
    if (status === 'done') {
        return `  ${mark('ok')} ${bold(`Done in ${time}.`)}`;
    }
    return status === 'stopped'
        ? `  ${mark('warn')} ${bold(`Stopped after ${time}.`)}`
        : `  ${mark('fail')} ${bold(`Failed after ${time}:`)} ${error}`;
}

function nextStep({ status }: Hunt, inbox: string): string {
    if (status === 'failed') {
        return '  What was found is kept. To try again: pitjob hunt';
    }
    return inbox
        ? '  To read them: pitjob'
        : '  Nothing waiting. A deep search looks further: pitjob hunt --web';
}

export function summaryLines(hunt: Hunt, status: Status): string[] {
    const failed = hunt.sources.filter(({ error }) => error);
    const sites = hunt.sources.filter(({ id }) => id !== 'web').length;
    const names = failed.slice(0, 3).map(({ id }) => id).join(', ')
        + (failed.length > 3 ? ` and ${failed.length - 3} more` : '');
    const inbox = [
        status.good && count(status.good, 'good fit'),
        status.maybe && `${status.maybe} maybe`,
        status.unscored && `${status.unscored} not scored`
    ].filter(Boolean).join(', ');

    return [
        '',
        titleOf(hunt, took(elapsed(hunt))),
        `    Read ${count(hunt.found, 'job')} on ${count(sites, 'site')}: `
            + `${hunt.created} new, ${hunt.scored} scored.`,
        ...failed.length ? [
            `    ${count(failed.length, 'site')} did not answer: ${names}. `
                + 'The next search tries again.'
        ] : [],
        ...inbox ? [`    In the inbox: ${inbox}.`] : [],
        '',
        dim(nextStep(hunt, inbox))
    ];
}
