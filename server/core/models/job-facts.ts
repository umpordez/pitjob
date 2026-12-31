import type { Knex } from 'knex';
import type { Job } from '#shared/jobs.js';
import { deadlineIn } from '#core/parser/deadline.js';
import { readFacts, type Readable } from '#core/parser/facts.js';
import type { HeatReason } from '#shared/jobs.js';
import { heatOf } from '#core/scoring/heat.js';
import type { Known } from '#shared/profile.js';
import { matchOf } from '#core/scoring/match.js';
import type { FoundJob } from '../crawler/job-sources/index.js';
import { chunks, DAY, dayOf } from '../util.js';

const HEAT_BATCH = 150;
const BOARD_ACTIVITY_DAYS = 14;

const today = () => new Date().toDateString();

const plainReasons = (why: HeatReason[]) =>
    why.map(({ code, count = '' }) => code + count).join();

export function applyByOf(
    source: string,
    job: Pick<FoundJob, 'description' | 'posted_on' | 'apply_by'>,
    seenOn: Date
): string | null {
    return job.apply_by ?? deadlineIn(
        job.description, job.posted_on, dayOf(seenOn), source === 'web'
    );
}

export function factColumns(job: Readable) {
    const { skills, regions, areas, ...rest } = readFacts(job);
    return {
        ...rest,
        skills: JSON.stringify(skills),
        regions: JSON.stringify(regions),
        areas: JSON.stringify(areas)
    };
}

export async function updateLocked(
    db: Knex, ids: string[],
    update: (trx: Knex.Transaction) => PromiseLike<unknown>
): Promise<void> {
    await db.transaction(async trx => {
        await trx('jobs').select('id').whereIn('id', ids)
            .orderBy('id').forUpdate();
        await update(trx);
    });
}

export class JobFacts {
    private lastReheatDay = '';
    private reheatInProgress: Promise<void> | undefined;

    constructor(private readonly db: Knex) {}

    async fill(known: Known): Promise<number> {
        const waiting = await this.db<Job>('jobs').whereNull('utc_facts_on')
            .select('id', 'title', 'company', 'location', 'description',
                'utc_scored_on', 'source', 'posted_on', 'apply_by',
                'utc_created_on');
        for (const job of waiting) {
            const { seniority, contract, hirer, ...read } = factColumns(job);
            await this.db('jobs').where({ id: job.id }).update({
                ...read,
                ...!job.utc_scored_on && { seniority, contract, hirer },
                apply_by: applyByOf(
                    job.source, job, new Date(job.utc_created_on)
                ),
                utc_facts_on: this.db.fn.now()
            });
        }
        await this.rematch(known);
        await this.reheat();
        return waiting.length;
    }

    async rematch(known: Known): Promise<void> {
        const jobs = await this.db<Job>('jobs')
            .select('id', 'title', 'location', 'skills', 'areas', 'regions',
                'seniority', 'match');
        const changed = [];
        for (const job of jobs) {
            const match = matchOf(job, known);
            if (match !== job.match) {
                changed.push({ id: job.id, match });
            }
        }
        await this.updateMany(changed, { match: 'integer' });
    }

    async keepHeated(): Promise<void> {
        if (this.lastReheatDay !== today()) {
            this.lastReheatDay = today();
            this.reheat().catch(err => {
                this.lastReheatDay = '';
                console.error('[jobs] heat failed', err);
            });
        }
        if (await this.db('jobs').whereNull('heat').first('id')) {
            this.reheatInProgress ??= this.reheat(true).finally(() => {
                this.reheatInProgress = undefined;
            });
            await this.reheatInProgress;
        }
    }

    private async reheat(onlyNew = false): Promise<void> {
        const since = dayOf(new Date(Date.now() - BOARD_ACTIVITY_DAYS * DAY));
        const boards = await this.db('jobs')
            .select('source').count('* as count')
            .where('source', 'like', '%:%')
            .where('first_posted_on', '>', since)
            .groupBy('source') as unknown as
            { source: string; count: string }[];
        const opened = new Map(boards.map(({ source, count }) =>
            [source, Number(count)]));

        const ids: string[] = await this.db('jobs').pluck('id')
            .whereRaw(onlyNew ? 'heat IS NULL' : 'true');
        for (const some of chunks(ids, HEAT_BATCH)) {
            await this.reheatSome(some, opened);
        }
    }

    private async reheatSome(
        ids: string[], opened: Map<string, number>
    ): Promise<void> {
        const jobs = await this.db<Job>('jobs')
            .select('id', 'title', 'description', 'source',
                'hirer', 'first_posted_on', 'posted_on', 'utc_created_on',
                'reposts', 'pool', 'heat', 'heat_why')
            .whereIn('id', ids);
        const changed = [];
        for (const job of jobs) {
            const { heat, why } = heatOf(job, opened.get(job.source));
            if (
                heat !== job.heat
                || plainReasons(why) !== plainReasons(job.heat_why)
            ) {
                changed.push({ id: job.id, heat, heat_why: why });
            }
        }
        await this.updateMany(changed, { heat: 'text', heat_why: 'jsonb' });
    }

    private async updateMany(
        jobs: { id: string }[], columns: Record<string, string>
    ): Promise<void> {
        if (!jobs.length) {
            return;
        }
        const names = Object.keys(columns);
        await updateLocked(this.db, jobs.map(({ id }) => id), trx => trx.raw(`
            UPDATE jobs SET ${names.map(name =>
                `${name} = new.${name}`).join(', ')}
            FROM jsonb_to_recordset(?::jsonb) AS new (
                id uuid, ${names.map(name =>
                    `${name} ${columns[name]}`).join(', ')}
            )
            WHERE jobs.id = new.id
        `, [JSON.stringify(jobs)]));
    }
}
