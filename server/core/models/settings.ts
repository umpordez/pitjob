import type { Knex } from 'knex';
import {
    KEYED,
    type Keyed,
    type Settings,
    type SettingsChanges,
    type SettingsInput,
    type SourceStats
} from '../../../shared/settings.js';
import { STARTER_BOARDS } from '../../../shared/boards.js';
import { hasClaudeCode } from '../ai/claude-code.js';
import { canSearch, keyOf, searchKeyOf } from '../ai/index.js';
import { SOURCES } from '../sources/index.js';

/** As saved, keys included: it never leaves the server like this. */
export interface StoredSettings extends SettingsInput {
    id: string;
    anthropic_key: string;
    openai_key: string;
    gemini_key: string;
    deepseek_key: string;
    custom_key: string;
    search_key: string;
}

/** The one row of `settings`. */
export class SettingsModel {
    constructor(private readonly db: Knex) {}

    async get(): Promise<StoredSettings> {
        // The oldest: two first requests at once can each create one.
        const row = await this.db<StoredSettings>('settings')
            .orderBy(['utc_created_on', 'id']).first();
        if (row) {
            return row;
        }
        const [created] = await this.db<StoredSettings>('settings')
            .insert({ boards: STARTER_BOARDS }).returning('*');
        return created;
    }

    async update(changes: SettingsChanges): Promise<StoredSettings> {
        const { id } = await this.get();
        const { sources, ...rest } = changes;
        const [row] = await this.db('settings').where({ id }).update({
            ...rest,
            ...sources && { sources: JSON.stringify(sources) },
            utc_updated_on: this.db.fn.now()
        }).returning('*');
        return row;
    }

    async sourceStats(): Promise<SourceStats[]> {
        const { rows } = await this.db.raw<{ rows: SourceStats[] }>(`
            WITH last AS (
                SELECT DISTINCT ON (read->>'id')
                    read->>'id' AS id, read->>'error' AS error
                FROM hunts, jsonb_array_elements(sources) AS read
                ORDER BY read->>'id', hunts.utc_created_on DESC
            ), found AS (
                SELECT source AS id, count(*)::int AS jobs,
                    count(verdict)::int AS scored,
                    (count(*) FILTER (WHERE verdict = 'go'))::int AS good,
                    (count(*) FILTER (WHERE verdict = 'maybe'))::int AS maybe
                FROM jobs GROUP BY source
            )
            SELECT id, COALESCE(jobs, 0) AS jobs,
                COALESCE(scored, 0) AS scored, COALESCE(good, 0) AS good,
                COALESCE(maybe, 0) AS maybe,
                COALESCE(error, '') AS error
            FROM last FULL JOIN found USING (id)
        `);
        return rows;
    }

    /** What the web app may see. */
    async show(stored: StoredSettings): Promise<Settings> {
        const {
            id: _id, anthropic_key: _a, openai_key: _o, gemini_key: _g,
            deepseek_key: _d, custom_key: _c, search_key: _s, ...rest
        } = stored;
        return {
            ...rest,
            has_key: Object.fromEntries(KEYED.map(provider =>
                [provider, !!keyOf(stored, provider)])) as
                Record<Keyed, boolean>,
            can_search: canSearch(stored),
            has_search_key: !!searchKeyOf(stored),
            has_claude_code: await hasClaudeCode(),
            all_sources: SOURCES.map(({ id, label, url }) => ({
                id, label, url
            }))
        };
    }
}
