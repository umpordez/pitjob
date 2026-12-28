import type { Knex } from 'knex';
import type { About } from '../../../shared/company.js';
import type { Company } from '../job-sources/index.js';

export class CompanyModel {
    constructor(private readonly db: Knex) {}

    async ofBoard(board: string): Promise<Company | undefined> {
        return this.db<Company & { board: string }>('board_companies')
            .where({ board }).first('name', 'site');
    }

    async saveBoard(board: string, company: Company): Promise<void> {
        await this.db('board_companies').insert({ board, ...company })
            .onConflict('board').ignore();
    }

    async isOfBoard(site: string): Promise<boolean> {
        return !!await this.db('board_companies').where({ site }).first();
    }

    async about(key: string): Promise<About | null> {
        const row = await this.db<{ key: string; about: About }>('companies')
            .where({ key }).first('about');
        return row?.about ?? null;
    }

    async saveAbout(key: string, about: About): Promise<void> {
        await this.db('companies')
            .insert({ key, about: JSON.stringify(about) })
            .onConflict('key').merge({
                about: JSON.stringify(about),
                utc_updated_on: this.db.fn.now()
            });
    }

    async keys(): Promise<string[]> {
        return this.db('companies').pluck('key');
    }
}
