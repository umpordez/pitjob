import type { Knex } from 'knex';
import { plainName, type About, type Client } from '#shared/company.js';
import type { Job } from '#shared/jobs.js';
import type { Hirer } from '#shared/facts.js';
import { linkTo } from '#shared/parser/links.js';
import type { Company } from '../crawler/job-sources/index.js';

export type Siteless = Pick<
    Job, 'id' | 'company' | 'url' | 'source' | 'description'
> & { board: string };

export class CompanyModel {
    constructor(private readonly db: Knex) {}

    async findByBoard(board: string): Promise<Company | undefined> {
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

    async getAbout(key: string): Promise<About | null> {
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

    async listKeys(): Promise<string[]> {
        return this.db('companies').pluck('key');
    }

    async findJobsWithoutSite(
        limit: number, id?: string
    ): Promise<Siteless[]> {
        return this.db<Job & { board: string }>('jobs')
            .select('id', 'company', 'url', 'board', 'source', 'description')
            .whereNull('utc_company_on')
            .where(query => {
                if (id) {
                    query.where({ id });
                } else {
                    query.whereIn('verdict', ['go', 'maybe'])
                        .whereNot({ status: 'archived' });
                }
            })
            .orderByRaw('score DESC NULLS LAST, id').limit(limit);
    }

    async listSites(): Promise<Map<string, string>> {
        const rows = await this.db('jobs').distinct('company', 'company_site')
            .whereNot({ company_site: '' }) as
            Pick<Job, 'company' | 'company_site'>[];
        const sites = new Map<string, string>();
        for (const { company, company_site } of rows) {
            const name = plainName(company);
            const known = sites.get(name);
            const isOther = known !== undefined
                && linkTo(known)?.host !== linkTo(company_site)?.host;
            sites.set(name, isOther ? '' : company_site);
        }
        return sites;
    }

    async saveJobCompany(
        id: string, company: string, site: string
    ): Promise<void> {
        await this.db('jobs').where({ id }).update({
            company,
            company_site: this.db.raw(
                "coalesce(nullif(?, ''), company_site)", [site]
            ),
            utc_company_on: this.db.fn.now()
        });
    }

    async moveSite(company: string, from: string, to: string): Promise<void> {
        await this.db('jobs').where({ company, company_site: from })
            .update({ company_site: to });
    }

    async findJobsToApplyTo(): Promise<Job[]> {
        return this.db<Job>('jobs')
            .where({ verdict: 'go', status: 'new' })
            .whereNot({ company: '' }).whereNull('utc_closed_on')
            .orderBy('score', 'desc');
    }

    async saveResearch(id: string, { hirer, client, angles }: {
        hirer: Hirer; client: Client | null; angles: string[];
    }): Promise<void> {
        await this.db('jobs').where({ id }).update({
            hirer,
            client: client && JSON.stringify(client),
            angles: JSON.stringify(angles),
            utc_researched_on: this.db.fn.now()
        });
    }
}
