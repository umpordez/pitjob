import type { Knex } from 'knex';
import {
    HISTORY_GROUPS,
    type HistoryDetail,
    type HistoryEntry,
    type HistoryGroup,
    type HistoryKind,
    type HistoryPage
} from '../../../shared/history.js';
import type { Job } from '../../../shared/jobs.js';

// The same link again this soon is the same visit: a double click, a
// tab closed by mistake.
const SAME_VISIT = 5 * 60 * 1000;
const OF_A_JOB = 50;

/** Everything that touches the `history` table. */
export class HistoryModel {
    constructor(private readonly db: Knex) {}

    async add(
        job_id: string, kind: HistoryKind, detail: HistoryDetail = {}
    ): Promise<void> {
        if (detail.url) {
            const again = await this.db('history').where({ job_id, kind })
                .whereRaw("detail->>'url' = ?", [detail.url])
                .where(
                    'utc_created_on', '>', new Date(Date.now() - SAME_VISIT)
                )
                .first('id');
            if (again) {
                return;
            }
        }
        await this.db('history')
            .insert({ job_id, kind, detail: JSON.stringify(detail) });
    }

    /** What a change to a job leaves behind: where it went, the star. */
    async changed(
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

    /** The newest first, each with the job it is about. */
    async list(
        { group, limit }: { group?: HistoryGroup; limit: number }
    ): Promise<HistoryPage> {
        const query = this.db('history')
            .join('jobs', 'jobs.id', 'history.job_id');
        if (group) {
            query.whereIn('history.kind', HISTORY_GROUPS[group]);
        }
        const [{ count }] = await query.clone().count();
        const rows = await query
            .select('history.*', 'jobs.title', 'jobs.company', 'jobs.status')
            .orderBy('history.utc_created_on', 'desc')
            .limit(limit);
        return { rows, total: Number(count) };
    }

    async ofJob(job_id: string): Promise<HistoryEntry[]> {
        return this.db<HistoryEntry>('history').where({ job_id })
            .orderBy('utc_created_on', 'desc').limit(OF_A_JOB);
    }
}
