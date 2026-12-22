import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import {
    HEATS,
    APPLIED,
    PILES,
    STATUSES,
    WAITING,
    type Applied,
    type Eligible,
    type Facet,
    type Job,
    type JobFilters,
    type JobInput,
    type JobPage,
    type Remote,
    type Requirement,
    type Tldr,
    type Status,
    type Verdict
} from '../../../shared/jobs.js';
import {
    linkTo,
    matchOf,
    readFacts,
    type Known,
    type Contract,
    type Facts,
    type Hirer,
    type Readable,
    type Seniority
} from '../../../shared/facts.js';
import { heatOf, type HeatReason } from '../../../shared/heat.js';
import type {
    PracticePack, PracticeReport
} from '../../../shared/practice.js';
import type { Stats, Week } from '../../../shared/stats.js';
import { HttpError } from '../errors.js';
import {
    employerOf,
    plainName,
    type Client
} from '../../../shared/company.js';
import { siteIn } from '../sources/index.js';
import type { FoundJob } from '../sources/types.js';
import { chunks } from '../util.js';

// The list leaves the description out: it is most of the weight.
const LIST_COLUMNS = [
    'id', 'source', 'external_id', 'url', 'title', 'company',
    'company_site', 'client', 'location', 'salary', 'posted_on', 'status',
    'favorite', 'tags', 'notes',
    'applied_on', 'follow_up_on', 'score', 'verdict', 'tldr', 'summary',
    'pros', 'cons', 'blockers', 'eligible', 'remote', 'skills', 'regions',
    'seniority', 'contract', 'hirer', 'kit', 'areas', 'match',
    'requirements', 'how_to_apply', 'heat', 'heat_why', 'via',
    'first_posted_on', 'utc_last_seen_on', 'reposts', 'utc_closed_on',
    'utc_status_on', 'utc_scored_on', 'utc_created_on', 'utc_updated_on'
];

// A closed job goes under the open ones, whatever its score.
const OPEN_FIRST = 'utc_closed_on IS NOT NULL, ';

const HEAT_ORDER = `array_position('{${HEATS.join()}}', heat)`;

const ORDER = {
    // What nobody has read yet and looks like a ghost goes last.
    // Scores come in round numbers: among equals, the newest first.
    score: OPEN_FIRST + 'score DESC NULLS LAST, '
        + "heat IS NOT DISTINCT FROM 'ghost', "
        + `CASE WHEN score IS NOT NULL THEN ${HEAT_ORDER} END, `
        + 'match DESC NULLS LAST, '
        + 'utc_created_on DESC, id',
    newest: OPEN_FIRST
        + 'coalesce(first_posted_on, posted_on, utc_created_on::date) DESC, '
        + 'utc_created_on DESC, id'
};

/** What the AI says about a job. */
export interface Score {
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

// A date that moves less than this is an edit of the text.
const REPOST_DAYS = 14;

const DAY = 86_400_000;
const HALF_A_DAY = DAY / 2;

const daysBetween = (from: string, to: string) =>
    (Date.parse(to) - Date.parse(from)) / DAY;

const today = () => new Date().toDateString();

/** To compare: PostgreSQL gives the keys of a JSON in its own order. */
const plainReasons = (why: HeatReason[]) =>
    why.map(({ code, count = '' }) => code + count).join();

/**
 * The same posting shows up on several sites: one way to compare. ''
 * when it cannot tell: with no company, "Backend Developer" is the
 * title of many jobs, and so is one with no letters or numbers left.
 */
export function sameAs(title: string, company: string): string {
    const [name, role] = [company, title].map(text =>
        text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''));
    return name && role ? `${name}|${role}` : '';
}

/** The facts of a posting, as the columns take them. */
function factColumns(job: Readable) {
    const { skills, regions, areas, ...rest }: Facts = readFacts(job);
    return {
        ...rest,
        skills: JSON.stringify(skills),
        regions: JSON.stringify(regions),
        areas: JSON.stringify(areas)
    };
}

/**
 * The client the AI read in a posting. Only when its text does have the
 * name, and never over one that was already known.
 */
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

export type Siteless = Pick<
    Job, 'id' | 'company' | 'url' | 'source' | 'description'
> & { board: string };

export interface Boardless {
    company: string;
    board: string;
    urls: string[];
    titles: string[];
}

const FACETS = {
    sources: 'source',
    heats: 'heat',
    seniorities: 'seniority',
    contracts: 'contract',
    hirers: 'hirer',
    remotes: 'remote',
    eligibles: 'eligible'
} as const;

const LIST_FACETS = {
    tags: 'tags', skills: 'skills', regions: 'regions', areas: 'areas'
};

type Facets = Pick<JobPage, keyof typeof FACETS | keyof typeof LIST_FACETS>;

const MAX_FACETS = 200;

// How far back the page of numbers goes.
const WEEKS = 8;

// What stops the app from answering while it is worked out: about 50 ms.
const HEAT_BATCH = 150;

// PostgreSQL takes 65,535 values in one query, and a job is some thirty.
const INSERT_BATCH = 500;

const emptyCounts = <T extends string>(names: readonly T[]) =>
    Object.fromEntries(names.map(name => [name, 0])) as Record<T, number>;

/** Everything that touches the `jobs` table. */
export class JobModel {
    private heatedOn = '';
    private heating: Promise<void> | undefined;

    constructor(private readonly db: Knex) {}

    private matching(
        filters: JobFilters, status?: Status
    ) {
        const { search, tag, source, minScore, favorite, hideNo, pile } =
            filters;
        const { since } = filters;
        const { skill, region } = filters;
        const { seniority, contract, hirer, remote, eligible } = filters;
        return this.db<Job>('jobs').where(query => {
            if (search) {
                const text = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
                query.where(any => any
                    .whereILike('title', text)
                    .orWhereILike('company', text)
                    .orWhereILike('notes', text)
                    .orWhereILike('description', text));
            }
            if (tag) {
                query.whereRaw('tags @> ?::jsonb', [JSON.stringify([tag])]);
            }
            if (skill) {
                query.whereRaw('skills @> ?::jsonb', [JSON.stringify([skill])]);
            }
            if (filters.area) {
                query.whereRaw(
                    'areas @> ?::jsonb', [JSON.stringify([filters.area])]
                );
            }
            if (region) {
                query.whereRaw(
                    'regions @> ?::jsonb', [JSON.stringify([region])]
                );
            }
            for (const [column, value] of Object.entries({
                source, seniority, contract, hirer, remote, eligible,
                heat: filters.heat
            })) {
                if (value) {
                    query.where(column, value);
                }
            }
            if (minScore) {
                query.where('score', '>=', minScore);
            }
            if (favorite) {
                query.where({ favorite: true });
            }
            if (hideNo) {
                query.where(keep => keep
                    .whereNull('verdict').orWhereNot({ verdict: 'no' }));
            }
            if (pile) {
                query.where({ verdict: pile === 'unread' ? null : pile });
            }
            if (since) {
                query.where('utc_created_on', '>=', since);
            }
            if (status) {
                query.where({ status });
            }
        });
    }

    async list(filters: JobFilters): Promise<JobPage> {
        const { status, sort, page, limit, hideNo, pile } = filters;
        await this.keepHeated();

        // At once: with a search, each one reads every description.
        const [groups, rows, facets] = await Promise.all([
            this.matching({ ...filters, pile: undefined, hideNo: false })
                .select('status', 'verdict').count('* as count')
                .groupBy('status', 'verdict') as unknown as Promise<{
                status: Status; verdict: Verdict | null; count: string;
            }[]>,
            this.matching(filters, status)
                .select(LIST_COLUMNS)
                .select(this.db.raw("'' AS description"))
                .orderByRaw(ORDER[sort])
                .limit(limit)
                .offset((page - 1) * limit) as unknown as Promise<Job[]>,
            this.facets(status, filters.facets !== false)
        ]);

        const counts = emptyCounts(STATUSES);
        const piles = emptyCounts(PILES);
        for (const group of groups) {
            const count = Number(group.count);
            const its = group.verdict ?? 'unread';
            if ((!pile || its === pile) && !(hideNo && its === 'no')) {
                counts[group.status] += count;
            }
            if (!status || group.status === status) {
                piles[its] += count;
            }
        }
        const total = status
            ? counts[status]
            : Object.values(counts).reduce((sum, n) => sum + n, 0);

        return {
            rows, total, page, limit, counts, piles,
            totalPages: Math.ceil(total / limit),
            ...facets
        };
    }

    /**
     * What there is in the status on screen, whatever the other
     * filters: they are the way out of an empty list.
     */
    private async facets(
        status: Status | undefined, wanted: boolean
    ): Promise<Facets> {
        const facets = Object.fromEntries(
            [...Object.keys(FACETS), ...Object.keys(LIST_FACETS)]
                .map(name => [name, []])
        ) as unknown as Facets;
        if (!wanted) {
            return facets;
        }
        const { rows } = await this.db.raw<{
            rows: (Facet & { name: keyof Facets })[];
        }>(`
            SELECT name, value, count(*)::int AS count
            FROM jobs, LATERAL (
                VALUES ${Object.entries(FACETS)
                    .map(([name, column]) => `('${name}', ${column})`)
                    .join(', ')}
                ${Object.entries(LIST_FACETS).map(([name, column]) =>
                    `UNION ALL SELECT '${name}',`
                    + ` jsonb_array_elements_text(${column})`).join(' ')}
            ) AS facet (name, value)
            WHERE value <> '' ${status ? 'AND status = ?' : ''}
            GROUP BY name, value
            ORDER BY count DESC, value
        `, status ? [status] : []);
        for (const { name, value, count } of rows) {
            if (facets[name].length < MAX_FACETS) {
                facets[name].push({ value, count });
            }
        }
        return facets;
    }

    /** How many there are in each status. */
    async counts(): Promise<Record<Status, number>> {
        const groups = await this.db('jobs').select('status')
            .count('* as count').groupBy('status') as
            unknown as { status: Status; count: string }[];
        const counts = emptyCounts(STATUSES);
        for (const { status, count } of groups) {
            counts[status] = Number(count);
        }
        return counts;
    }

    /** There is at least one. */
    async any(): Promise<boolean> {
        return !!await this.db('jobs').first('id');
    }

    /** How the search for a job is going, in a few numbers. */
    async stats(): Promise<Stats> {
        const groups = await this.db('jobs')
            .select('status').groupBy('status')
            // The number next to the inbox is what is worth reading:
            // what the AI picked, or all of it while it read nothing.
            .select(this.db.raw(
                "CASE WHEN status <> 'new' OR count(verdict) = 0"
                + ' THEN count(*)'
                + " ELSE count(*) FILTER (WHERE verdict IN ('go', 'maybe'))"
                + ' END AS count'
            )) as unknown as { status: Status; count: string }[];
        const counts = emptyCounts(STATUSES);
        for (const { status, count } of groups) {
            counts[status] = Number(count);
        }

        const [sent] = await this.db('jobs').whereNotNull('applied_on')
            .count('* as applied')
            .select(this.db.raw(
                "count(*) FILTER (WHERE status IN ('interview', 'offer'))"
                + ' AS answered'
            )) as unknown as { applied: string; answered: string }[];

        // Every week shows, also the ones with nothing sent.
        const weeks = await this.db.raw<{ rows: Week[] }>(`
            SELECT to_char(week, 'YYYY-MM-DD') AS week,
                count(jobs.id)::int AS applied
            FROM generate_series(
                date_trunc('week', now()) - (? - 1) * interval '1 week',
                date_trunc('week', now()),
                interval '1 week'
            ) AS week
            LEFT JOIN jobs
                ON date_trunc('week', jobs.applied_on) = week
            GROUP BY week ORDER BY week
        `, [WEEKS]);

        const followUps = await this.db('jobs')
            .select('id', 'title', 'company', 'status', 'follow_up_on')
            .whereIn('status', WAITING)
            .where('follow_up_on', '<=', this.db.fn.now())
            .orderBy('follow_up_on') as Stats['follow_ups'];

        return {
            counts,
            applied: Number(sent.applied),
            answered: Number(sent.answered),
            weeks: weeks.rows,
            follow_ups: followUps
        };
    }

    async get(id: string): Promise<Job> {
        const job = await this.db<Job>('jobs').where({ id }).first();
        if (!job) {
            throw new HttpError('notFound', 404);
        }
        return job;
    }

    /** A job someone typed in or pasted the link of. */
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
            utc_facts_on: this.db.fn.now(),
            source: 'manual',
            external_id: input.url || randomUUID(),
            // Someone went after this one: it is past "new".
            status: input.status ?? 'saved'
        };
        // The same link again is the same job, and it stays in the
        // status it had got to: "applied" does not go back to "saved".
        const [job] = await this.db('jobs').insert(row)
            .onConflict(['source', 'external_id'])
            .merge(Object.keys(row).filter(column =>
                column !== 'status' || input.status))
            .returning('*');
        return job;
    }

    async update(id: string, changes: Partial<JobInput>): Promise<Job> {
        // Applying sets the day, unless the person gave it.
        const applied = changes.status === 'applied' && {
            applied_on: this.db.raw('coalesce(applied_on, current_date)')
        };
        const [job] = await this.db('jobs').where({ id }).update({
            ...applied,
            ...changes,
            // The old status is still in the row while this runs.
            ...changes.status && {
                utc_status_on: this.db.raw(
                    'CASE WHEN status = ? THEN utc_status_on ELSE now() END',
                    [changes.status]
                )
            },
            ...changes.tags && { tags: JSON.stringify(changes.tags) },
            // On top of what is there: two texts can be in the works.
            ...changes.kit && {
                kit: this.db.raw(
                    "coalesce(kit, '{}') || ?::jsonb",
                    [JSON.stringify(changes.kit)]
                )
            },
            utc_updated_on: this.db.fn.now()
        }).returning('*');
        if (!job) {
            throw new HttpError('notFound', 404);
        }
        return job;
    }

    /** A new pack asks other questions: what was practiced goes. */
    async savePack(id: string, pack: PracticePack): Promise<Job> {
        const [job] = await this.db('jobs').where({ id }).update({
            practice: JSON.stringify({ pack, report: null }),
            utc_updated_on: this.db.fn.now()
        }).returning('*');
        if (!job) {
            throw new HttpError('notFound', 404);
        }
        return job;
    }

    /** Only for a job that has a pack. */
    async saveReport(id: string, report: PracticeReport): Promise<Job> {
        const [job] = await this.db('jobs').where({ id })
            .whereNotNull('practice').update({
                practice: this.db.raw(
                    "jsonb_set(practice, '{report}', ?::jsonb)",
                    [JSON.stringify(report)]
                ),
                utc_updated_on: this.db.fn.now()
            }).returning('*');
        if (!job) {
            throw new HttpError('notFound', 404);
        }
        return job;
    }

    async remove(id: string): Promise<void> {
        if (!await this.db('jobs').where({ id }).delete()) {
            throw new HttpError('notFound', 404);
        }
    }

    /**
     * Saves what a search found and says how many were new. A job is
     * skipped when it is here already: same id on that site, same link,
     * or same title at the same company from another site.
     */
    async addFound(source: string, found: FoundJob[]): Promise<number> {
        const known = await this.db('jobs')
            .select('url', 'title', 'company') as
            Pick<Job, 'url' | 'title' | 'company'>[];
        const urls = new Set(known.map(job => job.url));
        const same = new Set(known.map(j => sameAs(j.title, j.company)));

        const fresh = found.filter(job => {
            const key = sameAs(job.title, job.company);
            if (!job.title || urls.has(job.url) || (key && same.has(key))) {
                return false;
            }
            urls.add(job.url);
            same.add(key);
            return true;
        });
        let created = 0;
        for (const some of chunks(fresh, INSERT_BATCH)) {
            const rows = await this.db('jobs')
                .insert(some.map(job => ({
                    ...job,
                    company_site: job.company_site
                        || siteIn(job.description, job.company),
                    ...factColumns(job),
                    // The next search works out the match.
                    utc_facts_on: null,
                    utc_last_seen_on: this.db.fn.now(),
                    first_posted_on: job.posted_on,
                    source
                })))
                .onConflict(['source', 'external_id']).ignore()
                .returning('id');
            created += rows.length;
        }
        return created;
    }

    /**
     * Marks the saved jobs that a site still lists, before the new
     * ones are added.
     *
     * @param complete - the site lists every open job, so the ones
     *     missing are closed
     */
    async seen(
        source: string, found: FoundJob[], complete: boolean
    ): Promise<void> {
        // Nothing at all is more likely a site with a problem.
        if (!found.length) {
            return;
        }
        const saved = await this.db<Job & { board: string }>('jobs')
            .where({ source })
            .select('id', 'external_id', 'title', 'company', 'posted_on',
                'reposts', 'utc_closed_on', 'utc_missing_on',
                'first_posted_on', 'pool', 'board', 'company_site', 'via');
        const unchanged: string[] = [];
        const byId = new Map(found.map(job => [job.external_id, job]));
        const ids = new Set(saved.map(job => job.external_id));
        const byName = new Map(found.map(job =>
            [sameAs(job.title, job.company), job]));
        byName.delete('');

        for (const job of saved) {
            const same = byId.get(job.external_id);
            // Gone under its id and back under another: posted again.
            const named = byName.get(sameAs(job.title, job.company));
            const again = !same && named && !ids.has(named.external_id)
                ? named
                : undefined;
            const now = same ?? again;
            // Two of the same name gone, one back: it is only one of them.
            if (again) {
                ids.add(again.external_id);
            }
            if (!now) {
                if (complete && !job.utc_closed_on) {
                    await this.miss(job);
                }
                continue;
            }
            const newer = !!now.posted_on && !!job.posted_on
                && daysBetween(job.posted_on, now.posted_on) >= REPOST_DAYS;
            // From before the name behind the board was known.
            const unnamed = job.company !== now.company
                && job.company === source.split(':')[1];
            const site = job.company_site || now.company_site || '';
            // Most of them, every time: one update for all.
            if (
                same && !job.utc_closed_on && !job.utc_missing_on
                && job.pool === !!now.pool
                && !unnamed && site === job.company_site
                && (!now.board || now.board === job.board)
                && (!now.via || now.via === job.via)
                && (!now.posted_on || (now.posted_on === job.posted_on
                    && !!job.first_posted_on
                    && job.first_posted_on <= now.posted_on))
            ) {
                unchanged.push(job.id);
                continue;
            }
            await this.db('jobs').where({ id: job.id }).update({
                utc_last_seen_on: this.db.fn.now(),
                utc_closed_on: null,
                utc_missing_on: null,
                pool: !!now.pool,
                company_site: site,
                ...unnamed && { company: now.company },
                ...now.board && { board: now.board },
                ...now.via && { via: now.via },
                ...now.posted_on && {
                    posted_on: now.posted_on,
                    first_posted_on: [job.first_posted_on, now.posted_on]
                        .filter(one => !!one).sort()[0]
                },
                ...again && { external_id: now.external_id, url: now.url },
                // A new id with the old date is another city, not news.
                ...newer && { reposts: job.reposts + 1 }
            });
        }
        await this.locking(unchanged, async trx => {
            await trx('jobs').whereIn('id', unchanged)
                .update({ utc_last_seen_on: trx.fn.now() });
        });
    }

    /** Out of its board twice, half a day apart: closed. */
    private async miss(
        job: Pick<Job, 'id' | 'utc_missing_on'>
    ): Promise<void> {
        const missing = job.utc_missing_on;
        if (!missing) {
            await this.db('jobs').where({ id: job.id })
                .update({ utc_missing_on: this.db.fn.now() });
        } else if (Date.now() - new Date(missing).getTime() >= HALF_A_DAY) {
            await this.db('jobs').where({ id: job.id })
                .update({ utc_closed_on: this.db.fn.now() });
        }
    }

    /**
     * Before a list: gives the jobs that just came in their heat, and
     * once a day sets off the whole table, which nobody waits for.
     */
    private async keepHeated(): Promise<void> {
        if (this.heatedOn !== today()) {
            this.heatedOn = today();
            this.reheat().catch(err => {
                this.heatedOn = '';
                console.error('[jobs] heat failed', err);
            });
        }
        // Several lists can ask at the same time: one works it out.
        if (await this.db('jobs').whereNull('heat').first('id')) {
            this.heating ??= this.reheat(true).finally(() => {
                this.heating = undefined;
            });
            await this.heating;
        }
    }

    /**
     * Works out again how hot each job is: it changes by the day. It
     * reads every description, so it goes in parts and lets the app
     * answer in between.
     *
     * @param onlyNew - the ones that never had it
     */
    async reheat(onlyNew = false): Promise<void> {
        const since = new Date(Date.now() - 14 * DAY);
        const boards = await this.db('jobs')
            .select('source').count('* as count')
            .where('source', 'like', '%:%')
            .where('first_posted_on', '>', since.toISOString().slice(0, 10))
            .groupBy('source') as unknown as
            { source: string; count: string }[];
        const opened = new Map(boards.map(({ source, count }) =>
            [source, Number(count)]));

        const ids: string[] = await this.db('jobs').pluck('id')
            .where(query => {
                if (onlyNew) {
                    query.whereNull('heat');
                }
            });
        for (let at = 0; at < ids.length; at += HEAT_BATCH) {
            await this.reheatSome(ids.slice(at, at + HEAT_BATCH), opened);
        }
    }

    private async reheatSome(
        ids: string[], opened: Map<string, number>
    ): Promise<void> {
        const jobs = await this.db<Job>('jobs')
            .select('id', 'title', 'description', 'source',
                'hirer', 'first_posted_on', 'posted_on', 'utc_created_on',
                'reposts', 'pool', 'heat', 'heat_why')
            .whereIn('id', ids);
        const changed = [];
        for (const job of jobs) {
            const { heat, why } = heatOf(job, opened.get(job.source));
            if (
                heat !== job.heat
                || plainReasons(why) !== plainReasons(job.heat_why)
            ) {
                changed.push({ id: job.id, heat, heat_why: why });
            }
        }
        await this.updateMany(changed, { heat: 'text', heat_why: 'jsonb' });
    }

    /** One UPDATE for many jobs, each with its own values. */
    private async updateMany(
        jobs: { id: string }[], columns: Record<string, string>
    ): Promise<void> {
        if (!jobs.length) {
            return;
        }
        const names = Object.keys(columns);
        await this.locking(jobs.map(({ id }) => id), trx => trx.raw(`
            UPDATE jobs SET ${names.map(name =>
                `${name} = new.${name}`).join(', ')}
            FROM jsonb_to_recordset(?::jsonb) AS new (
                id uuid, ${names.map(name =>
                    `${name} ${columns[name]}`).join(', ')}
            )
            WHERE jobs.id = new.id
        `, [JSON.stringify(jobs)]));
    }

    /**
     * A search and a page can write to the same jobs at once: taking
     * them always in the same order, neither waits for the other forever.
     */
    private async locking(
        ids: string[], write: (trx: Knex.Transaction) => PromiseLike<unknown>
    ): Promise<void> {
        await this.db.transaction(async trx => {
            await trx('jobs').select('id').whereIn('id', ids)
                .orderBy('id').forUpdate();
            await write(trx);
        });
    }

    /**
     * What the person did with jobs so far, as "Title at Company
     * (place)": the AI scores the next ones with it in view.
     */
    async taste(limit: number): Promise<{
        liked: string[]; dismissed: string[];
    }> {
        const line = (job: Job) => `- ${job.title} at ${job.company}`
            + (job.location ? ` (${job.location})` : '');
        const pick = (statuses: string[]) => this.db<Job>('jobs')
            .whereIn('status', statuses)
            .orderBy('utc_updated_on', 'desc').limit(limit);
        return {
            liked: (await pick(['saved', 'applied', 'interview', 'offer']))
                .map(line),
            // Archived by hand, after the AI had liked it: a correction.
            dismissed: (await pick(['archived']).where('score', '>=', 55))
                .map(line)
        };
    }

    /** Reads the facts of jobs that came in before a fact existed. */
    async fillFacts(known: Known): Promise<number> {
        const waiting = await this.db<Job>('jobs').whereNull('utc_facts_on')
            .select('id', 'title', 'company', 'location', 'description',
                'utc_scored_on');
        for (const job of waiting) {
            const { seniority, contract, hirer, ...read } = factColumns(job);
            await this.db('jobs').where({ id: job.id }).update({
                ...read,
                // What the AI said of these stays.
                ...!job.utc_scored_on && { seniority, contract, hirer },
                utc_facts_on: this.db.fn.now()
            });
        }
        await this.rematch(known);
        await this.reheat();
        return waiting.length;
    }

    /** Works out again how much each job looks like the profile. */
    async rematch(known: Known): Promise<void> {
        const jobs = await this.db<Job>('jobs')
            .select('id', 'title', 'location', 'skills', 'areas', 'regions',
                'seniority', 'match');
        const changed = [];
        for (const job of jobs) {
            const match = matchOf(job, known);
            if (match !== job.match) {
                changed.push({ id: job.id, match });
            }
        }
        await this.updateMany(changed, { match: 'integer' });
    }

    /**
     * Companies with a job worth a look that came from some other site,
     * and whose own board was not looked for yet. The best first.
     */
    async boardless(limit: number): Promise<Boardless[]> {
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

    async boardChecked(company: string): Promise<void> {
        await this.db('jobs').where({ company })
            .update({ utc_board_on: this.db.fn.now() });
    }

    /**
     * Jobs worth a look whose company has no site yet, or no name, the
     * best first. Each is looked up once.
     */
    async siteless(limit: number, id?: string): Promise<Siteless[]> {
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

    /** The sites known so far, by the plain name of the company. */
    async sites(): Promise<Map<string, string>> {
        const rows = await this.db('jobs').distinct('company', 'company_site')
            .whereNot({ company_site: '' }) as
            Pick<Job, 'company' | 'company_site'>[];
        const sites = new Map<string, string>();
        for (const { company, company_site } of rows) {
            const name = plainName(company);
            const known = sites.get(name);
            // Two companies with one name: the name does not say which.
            const isOther = known !== undefined
                && linkTo(known)?.host !== linkTo(company_site)?.host;
            sites.set(name, isOther ? '' : company_site);
        }
        return sites;
    }

    async saveCompany(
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

    /** The site of a company turned out to be another one. */
    async moveSite(company: string, from: string, to: string): Promise<void> {
        await this.db('jobs').where({ company, company_site: from })
            .update({ company_site: to });
    }

    /** The new jobs the AI said to apply to, the best first. */
    async toApplyTo(): Promise<Job[]> {
        return this.db<Job>('jobs')
            .where({ verdict: 'go', status: 'new' })
            .whereNot({ company: '' }).whereNull('utc_closed_on')
            .orderBy('score', 'desc');
    }

    /**
     * The jobs worth a click that no site vouched for since yesterday:
     * the ones found on the web, or on a site that lists only some.
     */
    async toCheck(limit: number): Promise<Pick<Job, 'id' | 'url'>[]> {
        return this.db<Job>('jobs').select('id', 'url')
            .whereNull('utc_closed_on').whereNot({ url: '' })
            .where(worth => worth.where({ status: 'saved' })
                .orWhere({ status: 'new', verdict: 'go' }))
            .whereRaw(`coalesce(
                greatest(utc_last_seen_on, utc_link_checked_on), '-infinity'
            ) < now() - interval '1 day'`)
            .orderByRaw('score DESC NULLS LAST')
            .limit(limit);
    }

    async linkChecked(id: string, isGone: boolean): Promise<void> {
        await this.db('jobs').where({ id }).update({
            utc_link_checked_on: this.db.fn.now(),
            ...isGone && { utc_closed_on: this.db.fn.now() }
        });
    }

    /** What a search on the web found of who is behind a job. */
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

    /** Where this person already applied in the same company. */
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
            .map(({ id, title, status, applied_on }) => ({
                id, title, status, applied_on
            }));
    }

    /** Archives what is new and scored low. Says how many. */
    async sweep(maxScore: number): Promise<number> {
        return this.db('jobs')
            .where({ status: 'new' }).where('score', '<', maxScore)
            .update({
                status: 'archived',
                utc_status_on: this.db.fn.now(),
                utc_updated_on: this.db.fn.now()
            });
    }

    /** Everything but the description, for a spreadsheet. */
    async all(): Promise<Job[]> {
        return this.db('jobs').select(LIST_COLUMNS)
            .orderByRaw(ORDER.score) as unknown as Job[];
    }

    /** "Company: Title" of the jobs a search would bring again. */
    async known(limit: number): Promise<string[]> {
        const rows = await this.db('jobs')
            .select('title', 'company')
            .whereNull('utc_closed_on')
            .orderByRaw('match DESC NULLS LAST, utc_created_on DESC')
            .limit(limit) as Pick<Job, 'title' | 'company'>[];
        return rows.map(job => `${job.company}: ${job.title}`);
    }

    /**
     * New jobs the AI has not read yet, the most likely fits first.
     * Closed ones never, likely ghosts only when nothing else is left.
     * What has less than `minMatch` is left out: see MIN_MATCH.
     */
    async unscored(limit: number, minMatch = 0): Promise<Job[]> {
        return this.db<Job>('jobs')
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
        const [saved] = await this.db('jobs').where({ id: job.id }).update({
            tldr: JSON.stringify(tldr),
            company: job.company || name,
            ...clientIn(job, client),
            utc_updated_on: this.db.fn.now()
        }).returning('*');
        return saved;
    }

    async saveScore(job: Job, score: Score): Promise<Job> {
        const tags = [...new Set([...job.tags, ...score.tags])];
        const [saved] = await this.db('jobs').where({ id: job.id }).update({
            score: Math.max(0, Math.min(100, Math.round(score.score))),
            verdict: score.verdict,
            tldr: JSON.stringify(score.tldr),
            summary: score.summary,
            pros: JSON.stringify(score.pros),
            cons: JSON.stringify(score.cons),
            blockers: JSON.stringify(score.blockers),
            eligible: score.eligible,
            remote: score.remote,
            // The AI read the whole posting; the first reading was
            // by words. It only replaces what it is sure of.
            ...score.seniority && { seniority: score.seniority },
            ...score.contract && { contract: score.contract },
            hirer: score.hirer,
            requirements: JSON.stringify(score.requirements),
            how_to_apply: score.how_to_apply,
            tags: JSON.stringify(tags),
            // What the site said wins over what the AI read.
            company: job.company || score.company,
            ...score.hirer === 'agency' && clientIn(job, score.client),
            salary: job.salary || score.salary,
            location: job.location || score.location,
            utc_scored_on: this.db.fn.now(),
            utc_updated_on: this.db.fn.now()
        }).returning('*');
        return saved;
    }
}
