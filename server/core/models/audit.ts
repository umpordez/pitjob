import type { Knex } from 'knex';
import type {
    AuditEntry, AuditKind, AuditPage, AuditRow
} from '../../shared/audit.js';
import type { SettingsInput } from '../../shared/settings.js';
import { HttpError } from '../errors.js';
import { first } from '../util.js';

export type NewAudit = Omit<AuditEntry, 'id' | 'utc_created_on'>;

const KEPT_OF_EACH_KIND = 1000;

const LISTED = [
    'id', 'kind', 'name', 'source', 'summary', 'error', 'utc_created_on'
] as const satisfies (keyof AuditRow)[];

export class AuditModel {
    constructor(private readonly db: Knex) {}

    async isOn(): Promise<boolean> {
        const row = await this.db<SettingsInput>('settings')
            .orderBy(['utc_created_on', 'id']).first('dev_mode');
        return !!row?.dev_mode;
    }

    async add(entry: NewAudit): Promise<void> {
        const { kind } = entry;
        await this.db('audit').insert(entry);
        await this.db('audit').where({ kind }).where(
            'utc_created_on', '<', this.db('audit').where({ kind })
                .select('utc_created_on').orderBy('utc_created_on', 'desc')
                .offset(KEPT_OF_EACH_KIND - 1).limit(1)
        ).delete();
    }

    async list({ kind, search, limit }: {
        kind?: AuditKind; search: string; limit: number;
    }): Promise<AuditPage> {
        const query = this.db<AuditEntry>('audit')
            .where(kind ? { kind } : {})
            .whereRaw(
                'strpos(lower(concat_ws(\' \', name, source, summary, error)), '
                + 'lower(?)) > 0', [search]
            );
        const { count } = first(await query.clone().count());
        const rows = await query.select(LISTED)
            .orderBy('utc_created_on', 'desc').limit(limit);
        return { rows, total: Number(count) };
    }

    async get(id: string): Promise<AuditEntry> {
        const entry = await this.db<AuditEntry>('audit').where({ id }).first();
        if (!entry) {
            throw new HttpError('notFound', 404);
        }
        return entry;
    }

    async clear(): Promise<void> {
        await this.db('audit').delete();
    }
}
