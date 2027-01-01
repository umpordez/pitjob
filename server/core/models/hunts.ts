import type { Knex } from 'knex';
import type {
    Hunt,
    HuntLine,
    HuntSource,
    HuntStatus
} from '#shared/hunts.js';
import { orNotFound } from '../errors.js';
import { first } from '../util.js';

export class HuntModel {
    constructor(private readonly db: Knex) {}

    async list(limit: number, lines = 1): Promise<Hunt[]> {
        return this.db('hunts')
            .select('id', 'web', 'status', 'found', 'created', 'scored', 'sources',
                'error', 'utc_finished_on', 'utc_created_on')
            .select(this.db.raw(
                'jsonb_path_query_array(log, ?::jsonpath) AS log',
                [`$[last - ${lines - 1} to last]`]
            ))
            .orderBy('utc_created_on', 'desc').limit(limit);
    }

    async hasAny(): Promise<boolean> {
        return !!await this.db('hunts').first('id');
    }

    async get(id: string): Promise<Hunt> {
        return orNotFound(
            await this.db<Hunt>('hunts').where({ id }).first()
        );
    }

    async create(web: boolean): Promise<Hunt> {
        return first(
            await this.db<Hunt>('hunts').insert({ web }).returning('*')
        );
    }

    async wentToWeb(since: Date): Promise<boolean> {
        return !!await this.db('hunts').where({ web: true })
            .where('utc_created_on', '>=', since).first('id');
    }

    async listSearchResults(limit: number): Promise<string[]> {
        const { rows } = await this.db.raw<{ rows: { text: string }[] }>(`
            SELECT line->>'text' AS text
            FROM hunts, jsonb_array_elements(log) AS line
            WHERE web AND line->>'text' LIKE '% leads, % new: %'
            ORDER BY line->>'at' DESC LIMIT ?
        `, [limit]);
        return rows.map(row => row.text);
    }

    async addLine(
        id: string, level: HuntLine['level'], text: string
    ): Promise<void> {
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

    async closeStale(): Promise<void> {
        await this.db('hunts').where({ status: 'running' }).update({
            status: 'stopped', utc_finished_on: this.db.fn.now()
        });
    }
}
