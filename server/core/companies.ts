import type { Knex } from 'knex';
import { boardOfLink, readBoard } from '../../shared/boards.js';
import { linkTo } from '../../shared/facts.js';
import {
    employerOf,
    plainName,
    type About,
    type Client
} from '../../shared/company.js';
import type { Job } from '../../shared/jobs.js';
import { aiFor } from './ai/index.js';
import { HttpError } from './errors.js';
import { CompanyModel } from './models/companies.js';
import { JobModel, type Siteless } from './models/jobs.js';
import { ProfileModel } from './models/profile.js';
import { SettingsModel } from './models/settings.js';
import { readHtml } from './page.js';
import {
    aboutAnswer,
    aboutPrompt,
    anglesAnswer,
    anglesPrompt
} from './prompts.js';
import {
    employerIn, readCompany, siteIn, type Company, type FoundJob
} from './sources/index.js';
import { inParallel } from './util.js';

const AT_ONCE = 4;
const LIMIT = 300;

type Named = Pick<Job, 'company' | 'company_site' | 'client'>;

function keyOf(job: Named): string {
    const { name, site } = employerOf(job);
    return linkTo(site)?.host ?? plainName(name);
}

export class Companies {
    private readonly jobs: JobModel;
    private readonly companies: CompanyModel;

    constructor(private readonly db: Knex) {
        this.jobs = new JobModel(db);
        this.companies = new CompanyModel(db);
    }

    private async of(
        board: string, signal?: AbortSignal
    ): Promise<Company | null> {
        const known = await this.companies.ofBoard(board);
        if (known) {
            return known;
        }
        try {
            const company = await readCompany(
                board, signal ?? new AbortController().signal
            );
            if (company) {
                await this.companies.saveBoard(board, company);
            }
            return company;
        } catch (err) {
            signal?.throwIfAborted();
            console.warn(`[companies] ${board}`, err);
            return null;
        }
    }

    async sign(
        source: string, found: FoundJob[], signal: AbortSignal
    ): Promise<FoundJob[]> {
        const { slug } = readBoard(source) ?? {};
        const company = slug && found.length
            ? await this.of(source, signal)
            : null;
        return company
            ? found.map(job => ({
                ...job,
                company: job.company === slug && company.name
                    ? company.name
                    : job.company,
                company_site: company.site
            }))
            : found;
    }

    async find(signal?: AbortSignal, id?: string): Promise<void> {
        const jobs = await this.jobs.siteless(LIMIT, id);
        const sites = await this.jobs.sites();
        await inParallel(jobs, AT_ONCE, async job => {
            signal?.throwIfAborted();
            const { name, site } = await this.behind(job, sites, signal);
            if (site) {
                sites.set(plainName(name), site);
            }
            await this.jobs.saveCompany(job.id, name, site);
        });
    }

    private async behind(
        job: Siteless, sites: Map<string, string>, signal?: AbortSignal
    ): Promise<Company> {
        const linked = [job.source, job.board].map(readBoard)
            .find(one => !!one) ?? boardOfLink(job.url);
        const board = linked && await this.of(linked.id, signal);
        const name = board?.name
            && (!job.company || job.company === linked!.slug)
            ? board.name
            : job.company;
        const known = board?.site || siteIn(job.description, name)
            || sites.get(plainName(name));
        if (known || !job.url) {
            return { name, site: known ?? '' };
        }
        const page = await readHtml(job.url, signal);
        const employer = page && employerIn(page.html, page.url);
        return {
            name: name || employer?.name || '', site: employer?.site ?? ''
        };
    }

    async about(job: Named): Promise<About | null> {
        const key = keyOf(job);
        return key ? this.companies.about(key) : null;
    }

    async unknown(limit: number): Promise<Job[]> {
        const jobs = await this.jobs.toApplyTo();
        const seen = new Set(await this.companies.keys());
        return jobs.filter(job => {
            if (job.hirer === 'agency') {
                return !job.utc_researched_on;
            }
            const key = keyOf(job);
            const isNew = !!key && !seen.has(key);
            seen.add(key);
            return isNew;
        }).slice(0, limit);
    }

    async research(job: Job, signal?: AbortSignal): Promise<About> {
        const settings = await new SettingsModel(this.db).get();
        const ai = aiFor(settings);
        if (!ai.canSearch) {
            throw new HttpError('noAi', 409, `${ai.name} has no web search`);
        }
        const profile = await new ProfileModel(this.db).get();
        const {
            hirer, client: name, client_how, client_why, ...answer
        } = await ai.ask({
            prompt: aboutPrompt(job, profile.location, settings.locale),
            schema: aboutAnswer,
            web: true,
            signal
        });
        const isWeb = (url: string) => /^https?:\/\//i.test(url)
            && URL.canParse(url);
        const about: About = {
            ...answer,
            site: isWeb(answer.site) ? answer.site : '',
            links: answer.links.filter(isWeb).slice(0, 5)
        };
        const client: Client | null = hirer === 'agency' && name.trim()
            && client_how !== 'unknown'
            ? {
                name: name.trim(),
                site: about.site && new URL(about.site).origin,
                how: client_how,
                why: client_how === 'found' ? client_why : ''
            }
            : null;

        const company_site = client
            ? job.company_site
            : await this.correct(job, about.site);
        const read = { ...job, hirer, client, company_site };
        const key = keyOf(read);
        if (key) {
            await this.companies.saveAbout(key, about);
        }

        const { angles } = about.what
            ? await ai.ask({
                prompt: anglesPrompt(profile, read, about, settings.locale),
                schema: anglesAnswer,
                signal
            })
            : { angles: [] };
        await this.jobs.saveResearch(job.id, {
            hirer, client, angles: angles.slice(0, 3)
        });
        return about;
    }

    private async correct(job: Job, found: string): Promise<string> {
        const { company, company_site } = job;
        const site = found && new URL(found).origin;
        const isSure = company_site
            && await this.companies.isOfBoard(company_site);
        if (
            !site || isSure
            || linkTo(site)?.host === linkTo(company_site)?.host
        ) {
            return company_site;
        }
        await this.jobs.moveSite(company, company_site, site);
        return site;
    }
}
