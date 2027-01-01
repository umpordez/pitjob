import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { employerOf, plainName, type Client } from '#shared/company.js';
import {
    APPLIED,
    type Applied,
    type Eligible,
    type Job,
    type JobFilters,
    type JobInput,
    type JobPage,
    type Remote,
    type Requirement,
    type Tldr,
    type Verdict
} from '#shared/jobs.js';
import type { Contract, Hirer, Seniority } from '#shared/facts.js';
import { isPaid, linkTo } from '#shared/parser/links.js';
import { isVersion } from '#shared/parser/versions.js';
import type { PracticeInterview, PracticeReport } from '#shared/sayk.js';
import type { ReplyNext } from '#shared/replies.js';
import type { Known } from '#shared/profile.js';
import type { Agency } from '#shared/settings.js';
import { HttpError, orNotFound } from '../errors.js';
import type { Matchable } from '../jobs/replies.js';
import { siteIn, type FoundJob } from '../crawler/job-sources/index.js';
import type { PostingDates } from '../crawler/posting.js';
import { FoundJobs, TOO_OLD_DAYS } from './found-jobs.js';
import { applyByOf, factColumns, JobFacts } from './job-facts.js';
import { FAVORITES, JobList, LIST_COLUMNS } from './job-list.js';
import { HEAT_ORDER, ORDER } from './job-order.js';

const MAX_SAME_EMPLOYER = 12;
const MIN_GOOD_JOBS = 2;
const MIN_READ_CHARS = 600;

export type PaidJob =
    Pick<Job, 'id' | 'title' | 'company' | 'url' | 'status' | 'favorite'>;

interface Score {
    score: number;
    verdict: Verdict;
    tldr: Tldr;
    summary: string;
    pros: string[];
    cons: string[];
    blockers: string[];
    eligible: Eligible;
    remote: Remote;
    seniority: Seniority | '';
    contract: Contract | '';
    hirer: Hirer;
    requirements: Requirement[];
    how_to_apply: string;
    tags: string[];
    company: string;
    client: string;
    salary: string;
    location: string;
}

const BULK_POSTINGS = 40;
const BULK_DAYS = 60;
const BULK_AGENCIES = `
    SELECT lower(trim(company)) AS name, count(*)::int AS jobs,
        mode() WITHIN GROUP (ORDER BY trim(company)) AS label
    FROM jobs
    WHERE company <> ''
        AND utc_created_on > now() - make_interval(days => ${BULK_DAYS})
    GROUP BY 1
    HAVING count(*) >= ${BULK_POSTINGS}
        AND count(*) FILTER (WHERE hirer = 'agency') * 2 > count(*)
`;
const KEPT_AGENCIES =
    'SELECT jsonb_array_elements_text(kept_agencies) FROM settings';
const DAYS_TO_ASK_DATE_AGAIN = 7;

const toApplied = ({ id, title, status, applied_on }: Applied): Applied =>
    ({ id, title, status, applied_on });

function clientIn(job: Job, name: string): { client?: string } {
    const client = name.trim();
    const isSaid = client.length > 1
        && job.description.toLowerCase().includes(client.toLowerCase())
        && plainName(client) !== plainName(job.company);
    if (!isSaid || job.client) {
        return {};
    }
    const said: Client = {
        name: client, site: siteIn(job.description, client),
        how: 'said', why: ''
    };
    return { client: JSON.stringify(said) };
}

export interface BulkCut {
    less: number;
    go: number;
    maybe: number;
}

interface Boardless {
    company: string;
    board: string;
    urls: string[];
    titles: string[];
}

export class JobModel {
    private readonly jobList: JobList;
    private readonly facts: JobFacts;

    constructor(private readonly db: Knex) {
        this.jobList = new JobList(db);
        this.facts = new JobFacts(db);
    }

    async list(filters: JobFilters): Promise<JobPage> {
        await this.facts.keepHeated();
        return this.jobList.read(filters);
    }

    async addFound(source: string, found: FoundJob[]): Promise<number> {
        return new FoundJobs(this.db, source).add(found);
    }

    async withoutKnown(found: FoundJob[]): Promise<FoundJob[]> {
        return new FoundJobs(this.db, 'web').onlyNew(found);
    }

    async listGoodSites(limit: number): Promise<string[]> {
        const jobs = await this.db('jobs').select('url')
            .where({ source: 'web', verdict: 'go' })
            .whereRaw('length(description) >= ?', [MIN_READ_CHARS]) as
            Pick<Job, 'url'>[];
        const counts = new Map<string, number>();
        for (const { url } of jobs.filter(job => !isPaid(job.url))) {
            const host = linkTo(url)?.host ?? '';
            counts.set(host, (counts.get(host) ?? 0) + 1);
        }
        return [...counts].filter(([host, count]) =>
            host && count >= MIN_GOOD_JOBS)
            .sort(([, a], [, b]) => b - a)
            .slice(0, limit).map(([host]) => host);
    }

    async markSeen(
        source: string, found: FoundJob[], isComplete: boolean
    ): Promise<void> {
        await new FoundJobs(this.db, source).markSeen(found, isComplete);
    }

    async fillFacts(known: Known): Promise<number> {
        return this.facts.fill(known);
    }

    async rematch(known: Known): Promise<void> {
        await this.facts.rematch(known);
    }

    async hasAny(): Promise<boolean> {
        return !!await this.db('jobs').first('id');
    }

    async toMatch(): Promise<Matchable[]> {
        return this.db<Job>('jobs').select(
            'id', 'title', 'company', 'company_site', 'client', 'status',
            'applied_on'
        ).whereNull('duplicate_of').orderBy('utc_updated_on', 'desc');
    }

    async bestNew(company: string, limit: number): Promise<ReplyNext[]> {
        const jobs = await this.db<Job>('jobs')
            .select('id', 'title', 'company', 'score', 'verdict')
            .where({ status: 'new', verdict: 'go' }).whereNull('utc_closed_on')
            .orderByRaw(ORDER.score);
        const name = plainName(company);
        const isThere = (job: ReplyNext) =>
            !!name && plainName(job.company) === name;
        return [
            ...jobs.filter(isThere), ...jobs.filter(job => !isThere(job))
        ].slice(0, limit);
    }

    async get(id: string): Promise<Job> {
        return orNotFound(await this.db<Job>('jobs').where({ id }).first());
    }

    async create(input: Partial<JobInput> & { title: string }): Promise<Job> {
        const row = {
            ...input,
            ...input.tags && { tags: JSON.stringify(input.tags) },
            ...factColumns({
                title: input.title,
                company: input.company ?? '',
                location: input.location ?? '',
                description: input.description ?? ''
            }),
            apply_by: applyByOf('manual', {
                description: input.description ?? '', posted_on: null
            }, new Date()),
            utc_facts_on: this.db.fn.now(),
            source: 'manual',
            external_id: input.url || randomUUID(),
            status: input.status ?? 'new',
            favorite: input.favorite ?? !input.status
        };
        const [job] = await this.db('jobs').insert(row)
            .onConflict(['source', 'external_id'])
            .merge(Object.keys(row).filter(column =>
                !(column === 'status' || column === 'favorite')
                    || input[column] !== undefined))
            .returning('*');
        return job;
    }

    private async save(id: string, changes: object): Promise<Job> {
        const [job] = await this.db('jobs').where({ id })
            .update({ ...changes, utc_updated_on: this.db.fn.now() })
            .returning('*');
        return orNotFound(job);
    }

    async update(id: string, changes: Partial<JobInput>): Promise<Job> {
        return this.save(id, {
            ...changes.status === 'applied' && {
                applied_on: this.db.raw('coalesce(applied_on, current_date)')
            },
            ...changes.status === 'new' && { applied_on: null },
            ...changes,
            ...changes.status && changes.status !== 'archived' && {
                duplicate_of: null
            },
            ...changes.status && {
                utc_status_on: this.db.raw(
                    'CASE WHEN status = ? THEN utc_status_on ELSE now() END',
                    [changes.status]
                )
            },
            ...changes.tags && { tags: JSON.stringify(changes.tags) },
            ...changes.kit && {
                kit: this.db.raw(
                    "coalesce(kit, '{}') || ?::jsonb",
                    [JSON.stringify(changes.kit)]
                )
            }
        });
    }

    async saveInterview(
        id: string, interview: PracticeInterview
    ): Promise<Job> {
        return this.save(id, {
            practice: JSON.stringify({ pack: interview, report: null })
        });
    }

    async saveReport(id: string, report: PracticeReport): Promise<Job> {
        const [job] = await this.db('jobs').where({ id })
            .whereNotNull('practice').update({
                practice: this.db.raw(
                    "jsonb_set(practice, '{report}', ?::jsonb)",
                    [JSON.stringify(report)]
                ),
                utc_updated_on: this.db.fn.now()
            }).returning('*');
        return orNotFound(job);
    }

    async remove(id: string): Promise<void> {
        if (!await this.db('jobs').where({ id }).delete()) {
            throw new HttpError('notFound', 404);
        }
    }

    private statusChanges() {
        return this.db('history').select('id')
            .whereRaw('history.job_id = jobs.id').where({ kind: 'status' });
    }

    private tooOldJobs() {
        return this.db('jobs').whereNot('source', 'like', 'lever:%')
            .where({ favorite: false })
            .whereRaw('posted_on < current_date - ?::int', [TOO_OLD_DAYS])
            .whereNotExists(this.statusChanges());
    }

    private async archive(jobs: Knex.QueryBuilder): Promise<number> {
        return jobs.update({
            status: 'archived',
            utc_status_on: this.db.fn.now(),
            utc_updated_on: this.db.fn.now()
        });
    }

    async dropVersions(id?: string): Promise<string[]> {
        const sent = this.db<Job>('jobs').whereIn('status', [...APPLIED])
            .select('id', 'title', 'company', 'client', 'url')
            .orderBy('applied_on');
        const waiting = this.db<Job>('jobs')
            .where({ status: 'new', favorite: false })
            .select('id', 'title', 'company', 'client', 'url');
        if (id) {
            sent.where({ id });
        } else {
            waiting.whereNotExists(this.statusChanges());
        }
        const applied = await sent;
        const dropped: string[] = [];
        for (const job of await waiting) {
            const original = applied.find(other => isVersion(other, job));
            if (original) {
                await this.setDuplicate(job.id, original.id);
                dropped.push(job.id);
            }
        }
        return dropped;
    }

    async setDuplicate(id: string, original: string): Promise<Job> {
        await this.db('jobs').where({ duplicate_of: id })
            .update({ duplicate_of: original });
        return this.save(id, {
            status: 'archived',
            duplicate_of: original,
            utc_status_on: this.db.fn.now()
        });
    }

    async originalOf(job: Job): Promise<Applied | null> {
        const original = job.duplicate_of && await this.db<Job>('jobs')
            .where({ id: job.duplicate_of })
            .first('id', 'title', 'status', 'applied_on');
        return original || null;
    }

    async sameEmployer(job: Job): Promise<Applied[]> {
        if (job.duplicate_of) {
            return [];
        }
        const name = plainName(employerOf(job).name);
        const isSent = !!job.applied_on;
        const others = await this.db<Job>('jobs').whereNot({ id: job.id })
            .whereNull('duplicate_of').where(some => {
                void some.whereNotNull('applied_on');
                if (!isSent) {
                    void some.orWhere({ status: 'new' });
                }
            })
            .select('id', 'title', 'company', 'company_site', 'client',
                'url', 'status', 'applied_on')
            .orderByRaw('applied_on NULLS LAST, utc_created_on');
        const versions = others.filter(other => isVersion(other, job));
        const rest = others.filter(other => !versions.includes(other)
            && !!name && plainName(employerOf(other).name) === name);
        return [...versions, ...rest].slice(0, MAX_SAME_EMPLOYER)
            .map(toApplied);
    }

    async archiveOld(): Promise<number> {
        return this.archive(this.tooOldJobs().where({ status: 'new' }));
    }

    async likedAndDismissed(limit: number): Promise<{
        liked: string[]; dismissed: string[];
    }> {
        const line = (job: Job) => `- ${job.title} at ${job.company}`
            + (job.location ? ` (${job.location})` : '');
        const latest = () => this.db<Job>('jobs')
            .orderBy('utc_updated_on', 'desc').limit(limit);
        const liked = await latest().where(some => {
            void some.whereIn('status', APPLIED).orWhereRaw(FAVORITES);
        });
        const dismissed = await latest().where({ status: 'archived' })
            .where('score', '>=', 55).whereNull('duplicate_of')
            .whereNotIn('id', this.tooOldJobs().select('id'));
        return {
            liked: liked.map(line),
            dismissed: dismissed
                .filter(job => !liked.some(other => isVersion(other, job)))
                .map(line)
        };
    }

    async withoutBoard(limit: number): Promise<Boardless[]> {
        const { rows } = await this.db.raw<{ rows: Boardless[] }>(`
            SELECT company, max(board) AS board,
                json_agg(url) AS urls, json_agg(title) AS titles
            FROM jobs
            WHERE verdict IN ('go', 'maybe') AND source NOT LIKE '%:%'
                AND company <> '' AND utc_closed_on IS NULL
            GROUP BY company
            HAVING count(utc_board_on) = 0
            ORDER BY max(score) DESC, company
            LIMIT ?
        `, [limit]);
        return rows;
    }

    async saveBoardCheck(company: string): Promise<void> {
        await this.db('jobs').where({ company })
            .update({ utc_board_on: this.db.fn.now() });
    }

    async withLinkToCheck(
        limit: number
    ): Promise<Pick<Job, 'id' | 'url' | 'posted_on'>[]> {
        return this.db<Job>('jobs').select('id', 'url', 'posted_on')
            .where({ status: 'new' })
            .whereNull('utc_closed_on').whereNot({ url: '' })
            .where(due => {
                void due.whereRaw(`(favorite OR verdict = 'go') AND coalesce(
                    greatest(utc_last_seen_on, utc_link_checked_on),
                    '-infinity'
                ) < now() - interval '1 day'`).orWhereRaw(`posted_on IS NULL
                    AND coalesce(utc_link_checked_on, '-infinity')
                        < now() - make_interval(days => ?)`,
                [DAYS_TO_ASK_DATE_AGAIN]);
            })
            .orderByRaw('score DESC NULLS LAST')
            .limit(limit);
    }

    async saveLinkCheck(
        id: string, isGone: boolean,
        { posted_on: postedOn, apply_by }: Partial<PostingDates> = {}
    ): Promise<void> {
        if (postedOn) {
            await this.db('jobs').where({ id }).whereNull('posted_on').update({
                posted_on: postedOn,
                first_posted_on: this.db.raw(
                    'coalesce(first_posted_on, ?)', [postedOn]
                ),
                heat: null
            });
        }
        await this.db('jobs').where({ id }).update({
            utc_link_checked_on: this.db.fn.now(),
            ...apply_by && {
                apply_by: this.db.raw('coalesce(apply_by, ?)', [apply_by])
            },
            ...isGone && { utc_closed_on: this.db.fn.now() }
        });
    }

    async setClosed(id: string, closed: boolean): Promise<Job> {
        return this.save(id, {
            utc_closed_on: closed ? this.db.fn.now() : null,
            closed_by_hand: closed,
            utc_missing_on: null
        });
    }

    async appliedAt(job: Job): Promise<Applied[]> {
        const name = plainName(employerOf(job).name);
        if (!name) {
            return [];
        }
        const applied = await this.db<Job>('jobs')
            .whereIn('status', [...APPLIED]).whereNot({ id: job.id })
            .select('id', 'title', 'company', 'company_site', 'client',
                'status', 'applied_on')
            .orderBy('applied_on', 'desc');
        return applied
            .filter(other => plainName(employerOf(other).name) === name)
            .map(toApplied);
    }

    async sweep(maxScore: number): Promise<number> {
        return this.archive(this.db('jobs')
            .where({ status: 'new', favorite: false })
            .where('score', '<', maxScore));
    }

    async all(): Promise<Job[]> {
        return this.db('jobs').select(LIST_COLUMNS)
            .orderByRaw(ORDER.score) as unknown as Job[];
    }

    async paid(): Promise<PaidJob[]> {
        const jobs: (PaidJob & { is_resold: boolean })[] = await this.db('jobs')
            .select('id', 'title', 'company', 'url', 'status', 'favorite',
                this.db.raw(
                    '(via ~* ? OR description ~* ?) AS is_resold',
                    ['^jobleads', '\\mjobleads\\s+aggregator\\M']
                ))
            .where({ status: 'new' }).whereNull('utc_closed_on')
            .orderByRaw('score DESC NULLS LAST, id');
        return jobs.filter(job => job.is_resold || isPaid(job.url))
            .map(({ is_resold: _, ...job }) => job);
    }

    async findByUrl(url: string): Promise<Job | null> {
        const job = await this.db<Job>('jobs').where({ url }).first();
        if (job?.duplicate_of) {
            return this.get(job.duplicate_of);
        }
        return job ?? null;
    }

    async moveTo(job: PaidJob, found: FoundJob): Promise<void> {
        const { url, location, salary, description, posted_on } = found;
        await this.db('jobs').where({ id: job.id }).update({
            url,
            external_id: url,
            ...location && { location },
            ...salary && { salary },
            ...description && { description },
            ...posted_on && { posted_on, first_posted_on: posted_on },
            ...job.status === 'new' && { score: null, verdict: null },
            utc_facts_on: null,
            utc_company_on: null,
            utc_link_checked_on: this.db.fn.now(),
            utc_updated_on: this.db.fn.now()
        });
    }

    async listTitles(limit: number): Promise<string[]> {
        const rows = await this.db('jobs')
            .select('title', 'company')
            .whereNull('utc_closed_on')
            .orderByRaw('match DESC NULLS LAST, utc_created_on DESC')
            .limit(limit) as Pick<Job, 'title' | 'company'>[];
        return rows.map(job => `${job.company}: ${job.title}`);
    }

    async unscored(limit: number, minMatch = 0): Promise<Job[]> {
        const paid = await this.paid();
        return this.db<Job>('jobs')
            .whereNotIn('id', paid.map(job => job.id))
            .whereNull('score').whereNull('utc_closed_on')
            .where({ status: 'new' })
            .whereRaw('coalesce(match, 100) >= ?', [minMatch])
            .orderByRaw("(heat = 'ghost') NULLS FIRST, "
                + 'match DESC NULLS LAST, '
                + `${HEAT_ORDER}, id`)
            .limit(limit);
    }

    async saveTldr(
        job: Job, tldr: Tldr, name = '', client = ''
    ): Promise<Job> {
        return this.save(job.id, {
            tldr: JSON.stringify(tldr),
            company: job.company || name,
            ...clientIn(job, client)
        });
    }

    async cutBulk({ less, go, maybe }: BulkCut): Promise<Job[]> {
        const { rows } = await this.db.raw<{ rows: Job[] }>(`
            WITH bulk AS (${BULK_AGENCIES})
            UPDATE jobs SET
                score = greatest(:maybe, score - :less),
                verdict = CASE WHEN score - :less >= :go
                    THEN 'go' ELSE 'maybe' END,
                bulk_cut = true,
                utc_updated_on = now()
            WHERE NOT bulk_cut AND hirer = 'agency'
                AND status = 'new'
                AND verdict IN ('go', 'maybe')
                AND lower(trim(company)) IN (SELECT name FROM bulk)
                AND lower(trim(company)) NOT IN (${KEPT_AGENCIES})
            RETURNING *
        `, { less, go, maybe });
        return rows;
    }

    async restoreKept({ less, go, maybe }: BulkCut): Promise<void> {
        await this.db.raw(`
            UPDATE jobs SET
                score = CASE WHEN score > :maybe
                    THEN score + :less ELSE score END,
                verdict = CASE WHEN score > :maybe AND score + :less >= :go
                    THEN 'go' ELSE verdict END,
                bulk_cut = false,
                utc_updated_on = now()
            WHERE bulk_cut AND lower(trim(company)) IN (${KEPT_AGENCIES})
        `, { less, go, maybe });
    }

    async agencies(): Promise<Agency[]> {
        const { rows } = await this.db.raw<{ rows: Agency[] }>(`
            SELECT *, name IN (${KEPT_AGENCIES}) AS kept
            FROM (${BULK_AGENCIES}) AS bulk ORDER BY jobs DESC, name
        `);
        return rows;
    }

    async saveScore(job: Job, score: Score): Promise<Job> {
        const tags = [...new Set([...job.tags, ...score.tags])];
        return this.save(job.id, {
            score: Math.max(0, Math.min(100, Math.round(score.score))),
            verdict: score.verdict,
            bulk_cut: false,
            tldr: JSON.stringify(score.tldr),
            summary: score.summary,
            pros: JSON.stringify(score.pros),
            cons: JSON.stringify(score.cons),
            blockers: JSON.stringify(score.blockers),
            eligible: score.eligible,
            remote: score.remote,
            ...score.seniority && { seniority: score.seniority },
            ...score.contract && { contract: score.contract },
            hirer: score.hirer,
            requirements: JSON.stringify(score.requirements),
            how_to_apply: score.how_to_apply,
            tags: JSON.stringify(tags),
            company: job.company || score.company,
            ...score.hirer === 'agency' && clientIn(job, score.client),
            salary: job.salary || score.salary,
            location: job.location || score.location,
            utc_scored_on: this.db.fn.now()
        });
    }
}
