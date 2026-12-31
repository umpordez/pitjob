import type { Knex } from 'knex';
import type { Job } from '#shared/jobs.js';
import { linkKey } from '#shared/parser/versions.js';
import { siteIn, type FoundJob } from '../crawler/job-sources/index.js';
import { chunks, DAY, daysBetween } from '../util.js';
import { applyByOf, factColumns, updateLocked } from './job-facts.js';

export const TOO_OLD_DAYS = 365;

const REPOST_DAYS = 14;
const HALF_A_DAY = DAY / 2;
const INSERT_BATCH = 500;

const SAVED_COLUMNS = [
    'id', 'external_id', 'title', 'company', 'posted_on', 'reposts',
    'utc_closed_on', 'closed_by_hand', 'utc_missing_on', 'first_posted_on',
    'pool', 'board', 'company_site', 'via', 'apply_by', 'utc_created_on'
] as const;

type StoredJob = Job & { board: string; closed_by_hand: boolean };

type SavedJob = Pick<StoredJob, typeof SAVED_COLUMNS[number]>;

const isTooOld = (source: string, postedOn: string | null) =>
    !!postedOn && !source.startsWith('lever:')
    && daysBetween(postedOn, new Date().toISOString()) > TOO_OLD_DAYS;

function nameKey({ title, company }: Pick<Job, 'title' | 'company'>): string {
    const [name, role] = [company, title].map(text =>
        text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''));
    return name && role ? `${name}|${role}` : '';
}

const hasAlready = (job: SavedJob, changes: Partial<StoredJob>): boolean =>
    Object.entries(changes)
        .every(([column, value]) => job[column as keyof SavedJob] === value);

export class FoundJobs {
    constructor(private readonly db: Knex, private readonly source: string) {}

    async add(found: FoundJob[]): Promise<number> {
        let created = 0;
        for (const some of chunks(await this.onlyNew(found), INSERT_BATCH)) {
            const rows = await this.db('jobs')
                .insert(some.map(job => ({
                    ...job,
                    company_site: job.company_site
                        || siteIn(job.description, job.company),
                    ...factColumns(job),
                    apply_by: applyByOf(this.source, job, new Date()),
                    utc_facts_on: null,
                    utc_last_seen_on: this.db.fn.now(),
                    first_posted_on: job.posted_on,
                    source: this.source
                })))
                .onConflict(['source', 'external_id']).ignore()
                .returning('id');
            created += rows.length;
        }
        return created;
    }

    private async onlyNew(found: FoundJob[]): Promise<FoundJob[]> {
        const saved = await this.db('jobs').select('url', 'title', 'company') as
            Pick<Job, 'url' | 'title' | 'company'>[];
        const urls = new Set(saved.map(job => linkKey(job.url)));
        const names = new Set(saved.map(nameKey));

        return found.filter(job => {
            const url = linkKey(job.url);
            const name = nameKey(job);
            if (
                !job.title || urls.has(url) || (name && names.has(name))
                || isTooOld(this.source, job.posted_on)
            ) {
                return false;
            }
            urls.add(url);
            names.add(name);
            return true;
        });
    }

    async markSeen(found: FoundJob[], isComplete: boolean): Promise<void> {
        if (!found.length) {
            return;
        }
        const saved = await this.db<StoredJob>('jobs')
            .where({ source: this.source }).select(...SAVED_COLUMNS);
        const byId = new Map(found.map(job => [job.external_id, job]));
        const byName = new Map(found.map(job => [nameKey(job), job]));
        byName.delete('');
        const takenIds = new Set(saved.map(job => job.external_id));
        const unchanged: string[] = [];

        for (const job of saved) {
            const named = byName.get(nameKey(job));
            const isNamedFree = named && !takenIds.has(named.external_id);
            const now = byId.get(job.external_id)
                ?? (isNamedFree ? named : undefined);
            if (!now) {
                if (isComplete && !job.utc_closed_on) {
                    await this.markMissing(job);
                }
                continue;
            }
            takenIds.add(now.external_id);
            const changes = this.changesOf(job, now);
            const isClosedByHand = job.closed_by_hand
                && job.external_id === now.external_id;
            if (isClosedByHand || hasAlready(job, changes)) {
                unchanged.push(job.id);
                continue;
            }
            await this.db('jobs').where({ id: job.id }).update({
                ...changes, utc_last_seen_on: this.db.fn.now()
            });
        }
        await updateLocked(this.db, unchanged, trx => trx('jobs')
            .whereIn('id', unchanged)
            .update({ utc_last_seen_on: trx.fn.now() }));
    }

    private changesOf(job: SavedJob, now: FoundJob): Partial<StoredJob> {
        const isSamePosting = job.external_id === now.external_id;
        const isRepost = !!now.posted_on && !!job.posted_on
            && daysBetween(job.posted_on, now.posted_on) >= REPOST_DAYS;
        const isNamedBySlug = job.company !== now.company
            && job.company === this.source.split(':')[1];
        const isDeadlineUntold = isSamePosting && !isRepost
            && now.apply_by === undefined;
        const applyBy = applyByOf(
            this.source, now, new Date(job.utc_created_on)
        );
        return {
            utc_closed_on: null,
            closed_by_hand: false,
            utc_missing_on: null,
            pool: !!now.pool,
            apply_by: applyBy ?? (isDeadlineUntold ? job.apply_by : null),
            company_site: job.company_site || now.company_site || '',
            ...isNamedBySlug && { company: now.company },
            ...now.board && { board: now.board },
            ...now.via && { via: now.via },
            ...now.posted_on && {
                posted_on: now.posted_on,
                first_posted_on: [job.first_posted_on ?? '', now.posted_on]
                    .filter(Boolean).sort()[0]
            },
            ...!isSamePosting && {
                external_id: now.external_id, url: now.url
            },
            ...isRepost && { reposts: job.reposts + 1 }
        };
    }

    private async markMissing(
        { id, utc_missing_on: missingOn }: SavedJob
    ): Promise<void> {
        if (!missingOn) {
            await this.db('jobs').where({ id })
                .update({ utc_missing_on: this.db.fn.now() });
            return;
        }
        if (Date.now() - new Date(missingOn).getTime() >= HALF_A_DAY) {
            await this.db('jobs').where({ id })
                .update({ utc_closed_on: this.db.fn.now() });
        }
    }
}
