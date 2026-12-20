import { setTimeout as wait } from 'node:timers/promises';
import type { Knex } from 'knex';
import type { Hunt } from '../../../shared/hunts.js';
import type { Jobhunter } from '../../core/jobhunter.js';
import { HuntModel } from '../../core/models/hunts.js';
import type { Status } from './status.js';
import { bold, canDraw, count, dim, mark, spin, took } from './terminal.js';

// `pitjob hunt`: a search as it goes, read from its row in `hunts`,
// which is also where the page of the browser reads it.

/**
 * A line that is news for a second: what one of 140 sites brought, how
 * far the scoring is. On a terminal these pass by next to the spinner,
 * and the totals stay. As written by hunter.ts: one that changes there
 * and is not known here just stays on the screen.
 */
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

/** The totals so far, next to what it is doing. */
export function progress(hunt: Hunt, doing: string, now = Date.now()): string {
    const totals = [
        hunt.found && `${hunt.found.toLocaleString('en-US')} read`,
        hunt.created && `${hunt.created} new`,
        hunt.scored && `${hunt.scored} scored`,
        took(elapsed(hunt, now))
    ].filter(Boolean).join(', ');
    return `${doing}  (${totals})`;
}

/** Shows a search until it ends, and gives it back as it ended. */
export async function follow(
    db: Knex, jobhunter: Jobhunter, id: string
): Promise<Hunt> {
    const hunts = new HuntModel(db);
    const spinner = spin('Starting');
    let doing = 'Starting';
    try {
        for (let shown = 0; ;) {
            const hunt = await hunts.get(id);
            for (const { level, text } of hunt.log.slice(shown)) {
                if (level === 'error') {
                    spinner.keep(`  ${mark('warn')} ${text}`);
                } else if (canDraw() && isPassing(text)) {
                    doing = text;
                } else {
                    spinner.keep(`  ${text}`);
                    doing = text;
                }
            }
            shown = hunt.log.length;
            spinner.say(progress(hunt, doing));
            if (hunt.status !== 'running') {
                return hunt;
            }
            if (!await jobhunter.health()) {
                throw new Error('The jobhunter stopped in the middle. Its '
                    + 'log is in ~/.config/pitjob/jobhunter.log');
            }
            await wait(1000);
        }
    } finally {
        spinner.stop();
    }
}

/** How it ended, what it brought, and what to do with it. */
export function summaryLines(hunt: Hunt, status: Status): string[] {
    const time = took(elapsed(hunt));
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
        hunt.status === 'done'
            ? `  ${mark('ok')} ${bold(`Done in ${time}.`)}`
            : hunt.status === 'stopped'
                ? `  ${mark('warn')} ${bold(`Stopped after ${time}.`)}`
                : `  ${mark('fail')} ${bold(`Failed after ${time}:`)} `
                    + hunt.error,
        `    Read ${count(hunt.found, 'job')} on ${count(sites, 'site')}: `
            + `${hunt.created} new, ${hunt.scored} scored.`,
        ...failed.length ? [
            `    ${count(failed.length, 'site')} did not answer: ${names}. `
                + 'The next search tries again.'
        ] : [],
        ...inbox ? [`    In the inbox: ${inbox}.`] : [],
        '',
        dim(hunt.status === 'failed'
            ? '  What was found is kept. To try again: pitjob hunt'
            : inbox
                ? '  To read them: pitjob'
                : '  Nothing waiting. A deep search looks further: '
                    + 'pitjob hunt --web')
    ];
}
