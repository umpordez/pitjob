import type { Knex } from 'knex';
import { boardOfLink, readBoard } from '#shared/boards.js';
import { isWebUrl, linkTo } from '#shared/parser/links.js';
import {
    employerOf,
    plainName,
    type About,
    type Client
} from '#shared/company.js';
import type { Job } from '#shared/jobs.js';
import { aiFor } from '../ai/index.js';
import { HttpError } from '../errors.js';
import { askedAngles } from '../guard.js';
import { CompanyModel, type Siteless } from '../models/companies.js';
import { ProfileModel } from '../models/profile.js';
import { SettingsModel } from '../models/settings.js';
import { readHtml } from '../web/page.js';
import { aboutPrompt, anglesPrompt } from '../prompts/index.js';
import {
    employerIn, readCompany, siteIn, type Company, type FoundJob
} from '../job-sources/index.js';
import { inParallel } from '../util.js';

const SITES_AT_ONCE = 4;
const MAX_JOBS = 300;

type Named = Pick<Job, 'company' | 'company_site' | 'client'>;

function keyOf(job: Named): string {
    const { name, site } = employerOf(job);
    return linkTo(site)?.host ?? plainName(name);
}

const originOf = (url: string): string => url && new URL(url).origin;

export class Companies {
    private readonly companies: CompanyModel;

    constructor(private readonly db: Knex) {
        this.companies = new CompanyModel(db);
    }

    private async findByBoard(
        board: string, signal?: AbortSignal
    ): Promise<Company | null> {
        const known = await this.companies.findByBoard(board);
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

    async addCompany(
        source: string, found: FoundJob[], signal: AbortSignal
    ): Promise<FoundJob[]> {
        const { slug } = readBoard(source) ?? {};
        if (!slug || !found.length) {
            return found;
        }
        const company = await this.findByBoard(source, signal);
        if (!company) {
            return found;
        }
        return found.map(job => ({
            ...job,
            company: (job.company === slug && company.name)
                || job.company,
            company_site: company.site
        }));
    }

    async fillCompanies(signal?: AbortSignal, id?: string): Promise<void> {
        const jobs = await this.companies.findJobsWithoutSite(MAX_JOBS, id);
        const sites = await this.companies.listSites();
        await inParallel(jobs, SITES_AT_ONCE, async job => {
            signal?.throwIfAborted();
            const { name, site } =
                await this.findEmployer(job, sites, signal);
            if (site) {
                sites.set(plainName(name), site);
            }
            await this.companies.saveJobCompany(job.id, name, site);
        });
    }

    private async findEmployer(
        job: Siteless, sites: Map<string, string>, signal?: AbortSignal
    ): Promise<Company> {
        const linked = [job.source, job.board].map(readBoard)
            .find(one => !!one) ?? boardOfLink(job.url);
        const board = linked && await this.findByBoard(linked.id, signal);
        const name = board?.name
            && (!job.company || job.company === linked?.slug)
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
        return key ? this.companies.getAbout(key) : null;
    }

    async findUnresearched(limit: number): Promise<Job[]> {
        const jobs = await this.companies.findJobsToApplyTo();
        const seen = new Set(await this.companies.listKeys());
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
        const { hirer, client: name, client_how, client_why, ...answer } =
            await ai.ask({
                ...aboutPrompt(job, profile.location, settings.locale),
                signal
            });
        const about: About = {
            ...answer,
            site: isWebUrl(answer.site) ? answer.site : '',
            links: answer.links.filter(isWebUrl).slice(0, 5)
        };
        const isKnown = hirer === 'agency' && name.trim()
            && client_how !== 'unknown';
        const client: Client | null = isKnown ? {
            name: name.trim(),
            site: originOf(about.site),
            how: client_how,
            why: client_how === 'found' ? client_why : ''
        } : null;
        const company_site = client
            ? job.company_site
            : await this.correctSite(job, about.site);
        const read = { ...job, hirer, client, company_site };
        const key = keyOf(read);
        if (key) {
            await this.companies.saveAbout(key, about);
        }

        const { angles } = about.what
            ? await ai.ask({
                ...anglesPrompt(profile, read, about, settings.locale),
                signal
            })
            : { angles: [] };
        await this.companies.saveResearch(job.id, {
            hirer, client, angles: askedAngles(job.description, angles)
        });
        return about;
    }

    private async correctSite(job: Job, found: string): Promise<string> {
        const { company, company_site } = job;
        const site = originOf(found);
        const isSure = company_site
            && await this.companies.isOfBoard(company_site);
        if (
            !site || isSure
            || linkTo(site)?.host === linkTo(company_site)?.host
        ) {
            return company_site;
        }
        await this.companies.moveSite(company, company_site, site);
        return site;
    }
}
