import type { Knex } from 'knex';
import type {
    Hunt,
    HuntLine,
    HuntSource,
    HuntStatus
} from '../../shared/hunts.js';
import { HttpError } from '../errors.js';

/** Everything that touches the `hunts` table. */
export class HuntModel {
    constructor(private readonly db: Knex) {}

    async list(limit: number): Promise<Hunt[]> {
        return this.db<Hunt>('hunts')
            .orderBy('utc_created_on', 'desc').limit(limit);
    }

    async get(id: string): Promise<Hunt> {
        const hunt = await this.db<Hunt>('hunts').where({ id }).first();
        if (!hunt) {
            throw new HttpError('notFound', 404);
        }
        return hunt;
    }

    async create(): Promise<Hunt> {
        const [hunt] = await this.db<Hunt>('hunts').insert({}).returning('*');
        return hunt;
    }

    async say(id: string, level: HuntLine['level'], text: string) {
        const line: HuntLine = {
            at: new Date().toISOString(), level, text
        };
        await this.db('hunts').where({ id }).update({
            log: this.db.raw('log || ?::jsonb', [JSON.stringify([line])])
        });
    }

    async addSource(id: string, source: HuntSource): Promise<void> {
        await this.db('hunts').where({ id }).update({
            sources: this.db.raw(
                'sources || ?::jsonb', [JSON.stringify([source])]
            ),
            found: this.db.raw('found + ?', [source.read]),
            created: this.db.raw('created + ?', [source.kept])
        });
    }

    async addScored(id: string, count: number): Promise<void> {
        await this.db('hunts').where({ id }).increment('scored', count);
    }

    async finish(id: string, status: HuntStatus, error = ''): Promise<void> {
        await this.db('hunts').where({ id }).update({
            status, error,
            utc_finished_on: this.db.fn.now(),
            utc_updated_on: this.db.fn.now()
        });
    }

    /** The app closed in the middle of a search: it is not running. */
    async closeStale(): Promise<void> {
        await this.db('hunts').where({ status: 'running' }).update({
            status: 'stopped', utc_finished_on: this.db.fn.now()
        });
    }
}
