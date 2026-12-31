import type { Knex } from 'knex';
import {
    HISTORY_GROUPS,
    type HistoryDetail,
    type HistoryEntry,
    type HistoryGroup,
    type HistoryKind,
    type HistoryRow
} from '#shared/history.js';
import type { Job } from '#shared/jobs.js';
import { pageOf, type Page, type Paging } from '#shared/page.js';
import { first } from '../util.js';

const SAME_VISIT_MS = 5 * 60 * 1000;
const MAX_PER_JOB = 50;

export class HistoryModel {
    constructor(private readonly db: Knex) {}

    async add(
        job_id: string, kind: HistoryKind, detail: HistoryDetail = {}
    ): Promise<void> {
        if (detail.url) {
            const again = await this.db('history').where({ job_id, kind })
                .whereRaw("detail->>'url' = ?", [detail.url])
                .where(
                    'utc_created_on', '>', new Date(Date.now() - SAME_VISIT_MS)
                )
                .first('id');
            if (again) {
                return;
            }
        }
        await this.db('history')
            .insert({ job_id, kind, detail: JSON.stringify(detail) });
    }

    async addChanges(
        before: Pick<Job, 'status' | 'favorite'>, after: Job
    ): Promise<void> {
        if (before.status !== after.status) {
            await this.add(after.id, 'status', {
                from: before.status, to: after.status
            });
        }
        if (before.favorite !== after.favorite) {
            await this.add(after.id, 'favorite', { on: after.favorite });
        }
    }

    async list(
        { group, ...paging }: Paging & { group?: HistoryGroup }
    ): Promise<Page<HistoryRow>> {
        const query = this.db('history')
            .join('jobs', 'jobs.id', 'history.job_id');
        if (group) {
            query.whereIn('history.kind', HISTORY_GROUPS[group]);
        }
        const { count } = first(await query.clone().count());
        const rows = await query
            .select('history.*', 'jobs.title', 'jobs.company', 'jobs.status')
            .orderByRaw('history.utc_created_on DESC, history.id')
            .limit(paging.limit)
            .offset((paging.page - 1) * paging.limit);
        return pageOf(rows, Number(count), paging);
    }

    async ofJob(job_id: string): Promise<HistoryEntry[]> {
        return this.db<HistoryEntry>('history').where({ job_id })
            .orderBy('utc_created_on', 'desc').limit(MAX_PER_JOB);
    }
}
