import type { Knex } from 'knex';
import type { HuntInput, HuntStatus } from '#shared/hunts.js';
import type { JobhunterClient } from '#core/jobhunter-client.js';
import { HuntModel } from '#core/models/hunts.js';
import { SettingsModel } from '#core/models/settings.js';
import { findJobhunter, Keeper } from '#apps/shared/keeper.js';
import { connectOrSetUp } from './database-setup.js';
import { explain, printError } from './errors.js';
import { HuntView, summaryLines } from './hunt-view.js';
import { askForAi } from './setup.js';
import { readStatus } from './status.js';
import { bold, canAsk, dim, INTERRUPTED, spin } from './terminal.js';

const EXIT_CODES: Partial<Record<HuntStatus, number>> = {
    done: 0, stopped: INTERRUPTED
};

async function startOrJoin(
    db: Knex, keeper: Keeper, input: HuntInput
): Promise<string> {
    const starting = spin('Starting the jobhunter');
    try {
        await keeper.ensure();
        const { id } = await keeper.jobhunter.start(input);
        return id;
    } catch (err) {
        const [last] = await new HuntModel(db).list(1);
        if ((err as { code?: string }).code !== 'busy' || !last) {
            throw err;
        }
        starting.keep(dim('  A search was already running: this is it.'));
        return last.id;
    } finally {
        starting.stop();
    }
}

function stopOnInterrupt(jobhunter: JobhunterClient, id: string): void {
    let isStopping = false;
    process.on('SIGINT', () => {
        if (isStopping) {
            process.exit(INTERRUPTED);
        }
        isStopping = true;
        console.log(dim('\n  Stopping it. What was found is kept. '
            + 'Ctrl+C again leaves without waiting.'));
        jobhunter.stop(id).catch(err => {
            printError(explain(err));
            process.exit(1);
        });
    });
}

async function hunt(db: Knex, keeper: Keeper, web: boolean): Promise<void> {
    const { jobhunter } = keeper;
    const { provider } = await new SettingsModel(db).get();
    const hasAi = provider !== 'none';
    const id = await startOrJoin(
        db, keeper, { sources: true, web, score: hasAi }
    );
    console.log('');
    console.log(`  ${bold(web ? 'Deep search' : 'Quick update')}`
        + dim(hasAi
            ? '. Ctrl+C stops it'
            : ', with no AI: jobs come in without a score'));
    stopOnInterrupt(jobhunter, id);

    const ended = await new HuntView(db, jobhunter, id).follow();
    const status = await readStatus(db, jobhunter);
    console.log([...summaryLines(ended, status), ''].join('\n'));
    process.exitCode = EXIT_CODES[ended.status] ?? 1;
}

export async function runHunt(
    flags: { db?: string; web: boolean }
): Promise<void> {
    const { db, url } = await connectOrSetUp(flags.db);
    try {
        const { provider } = await new SettingsModel(db).get();
        if (provider === 'none' && canAsk()) {
            await askForAi(db);
        }
        const keeper = new Keeper(await findJobhunter(db), url);
        await hunt(db, keeper, flags.web);
    } finally {
        await db.destroy();
    }
}
