import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import {
    HEATS,
    APPLIED,
    PILES,
    STATUSES,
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
} from '#shared/jobs.js';
import {
    readFacts,
    type Contract,
    type Facts,
    type Hirer,
    type Readable,
    type Seniority
} from '#shared/parser/facts.js';
import { pageOf } from '#shared/page.js';
import { matchOf, type Known } from '#shared/scoring/match.js';
import { lettersOnly, withoutAccents } from '#shared/parser/clean.js';
import { isPaid, linkTo } from '#shared/parser/links.js';
import { heatOf, type HeatReason } from '#shared/scoring/heat.js';
import {
    HEAT_POINTS, MAX_REQUIREMENTS_PENALTY, ORDER_PENALTIES
} from '#shared/scoring/points.js';
import type {
    PracticePack, PracticeReport
} from '#shared/practice.js';
import type { ReplyNext } from '#shared/replies.js';
import type { Agency } from '#shared/settings.js';
import type { Stats, Week } from '#shared/stats.js';
import { isVersion, linkKey } from '#shared/parser/versions.js';
import { deadlineIn } from '#shared/parser/deadline.js';
import { HttpError } from '../errors.js';
import type { Matchable } from '../jobs/replies.js';
import {
    employerOf,
    plainName,
    type Client
} from '#shared/company.js';
import type { PostingDates } from '../web/posting.js';
import { siteIn, type FoundJob } from '../job-sources/index.js';
import { chunks, first } from '../util.js';

const MAX_SAME_EMPLOYER = 12;

export type PaidJob =
    Pick<Job, 'id' | 'title' | 'company' | 'url' | 'status' | 'favorite'>;

const LIST_COLUMNS = [
    'id', 'source', 'external_id', 'url', 'title', 'company',
    'company_site', 'client', 'location', 'salary', 'posted_on', 'apply_by',
    'status', 'favorite', 'tags', 'notes',
    'applied_on', 'score', 'verdict', 'tldr', 'summary',
    'pros', 'cons', 'blockers', 'eligible', 'remote', 'skills', 'regions',
    'seniority', 'contract', 'hirer', 'kit', 'areas', 'match',
    'requirements', 'how_to_apply', 'heat', 'heat_why', 'via',
    'first_posted_on', 'utc_last_seen_on', 'reposts', 'utc_closed_on',
    'utc_status_on', 'utc_scored_on', 'utc_created_on', 'utc_updated_on',
    'duplicate_of'
];

const OPEN_FIRST = 'utc_closed_on IS NOT NULL, ';

const NOT_CLOSED_IN_INBOX = "(status <> 'new' OR utc_closed_on IS NULL)";

const FAVORITES = "favorite AND status NOT IN ('rejected', 'archived')";

const HEAT_ORDER = `array_position('{${HEATS.join()}}', heat)`;

const REQUIREMENTS_PENALTY = `(
        SELECT least(${MAX_REQUIREMENTS_PENALTY}, coalesce(sum(CASE one->>'has'
            WHEN 'no' THEN ${ORDER_PENALTIES.requirementLacked}
            WHEN 'partly' THEN ${ORDER_PENALTIES.requirementPartlyMet}
            ELSE 0 END), 0))
        FROM jsonb_array_elements(requirements) one
    )`;

const NAME_BEFORE_PARENS = "lower(trim(split_part(company, '(', 1)))";
const NAME_IN_PARENS = "lower(trim(split_part(split_part(company, '(', 2), ')', 1)))";

const WHERE_APPLIED = `hirer IS DISTINCT FROM 'agency' AND (
        (${NAME_BEFORE_PARENS} <> '' AND ${NAME_BEFORE_PARENS} IN (
            SELECT unnest(ARRAY[${NAME_BEFORE_PARENS}, ${NAME_IN_PARENS}]) FROM jobs
            WHERE applied_on IS NOT NULL
        )) OR (${NAME_IN_PARENS} <> '' AND ${NAME_IN_PARENS} IN (
            SELECT ${NAME_BEFORE_PARENS} FROM jobs WHERE applied_on IS NOT NULL
        )))`;

const CHANCE_SCORE = `score + CASE WHEN status <> 'new' THEN 0 ELSE
    CASE heat ${HEATS.map(heat =>
        `WHEN '${heat}' THEN ${HEAT_POINTS[heat]}`).join(' ')} ELSE 0 END
    - CASE WHEN eligible = 'unclear'
        THEN ${ORDER_PENALTIES.unclearPlace} ELSE 0 END
    - CASE WHEN ${WHERE_APPLIED}
        THEN ${ORDER_PENALTIES.appliedThere} ELSE 0 END
    - ${REQUIREMENTS_PENALTY} END`;

const ORDER = {
    score: OPEN_FIRST + `${CHANCE_SCORE} DESC NULLS LAST, `
        + 'score DESC NULLS LAST, '
        + `CASE WHEN score IS NOT NULL THEN ${HEAT_ORDER} END, `
        + 'match DESC NULLS LAST, '
        + 'utc_created_on DESC, id',
    newest: OPEN_FIRST
        + 'coalesce(first_posted_on, posted_on, utc_created_on::date) DESC, '
        + 'utc_created_on DESC, id'
};

const lettersOf = (text: string): string =>
    `regexp_replace(lower(normalize(${text}, NFKD)), '[^a-z0-9]', '', 'g')`;

const COMPANY_NAMES = `('|' || ${lettersOf('company')} || '|'
        || ${lettersOf("coalesce(client->>'name', '')")} || '|')`;

const MIN_LETTERS_INSIDE_NAME = 4;

function namePatterns(search: string): string[] {
    const name = lettersOnly(withoutAccents(search));
    return !name ? [] : [
        `%|${name}|%`,
        name.length < MIN_LETTERS_INSIDE_NAME ? `%|${name}%` : `%${name}%`
    ];
}

function namedFirst(patterns: string[]): string {
    const ranks = patterns.map((_, rank) =>
        `WHEN ${COMPANY_NAMES} LIKE ? THEN ${rank}`);
    return ranks.length
        ? `CASE ${ranks.join(' ')} ELSE ${ranks.length} END, `
        : '';
}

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

const REPOST_DAYS = 14;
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
const TOO_OLD_DAYS = 365;
const DAYS_TO_ASK_DATE_AGAIN = 7;

const DAY = 86_400_000;
const HALF_A_DAY = DAY / 2;

const daysBetween = (from: string, to: string) =>
    (Date.parse(to) - Date.parse(from)) / DAY;

const isTooOld = (source: string, postedOn: string | null) =>
    !!postedOn && !source.startsWith('lever:')
    && daysBetween(postedOn, new Date().toISOString()) > TOO_OLD_DAYS;

const today = () => new Date().toDateString();

const toDay = (date: Date) => date.toISOString().slice(0, 10);

function applyByOf(
    source: string,
    job: Pick<FoundJob, 'description' | 'posted_on' | 'apply_by'>,
    seenOn: Date
): string | null {
    return job.apply_by ?? deadlineIn(
        job.description, job.posted_on, toDay(seenOn), source === 'web'
    );
}

const plainReasons = (why: HeatReason[]) =>
    why.map(({ code, count = '' }) => code + count).join();

export function sameAs(title: string, company: string): string {
    const [name, role] = [company, title].map(text =>
        text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''));
    return name && role ? `${name}|${role}` : '';
}

function factColumns(job: Readable) {
    const { skills, regions, areas, ...rest }: Facts = readFacts(job);
    return {
        ...rest,
        skills: JSON.stringify(skills),
        regions: JSON.stringify(regions),
        areas: JSON.stringify(areas)
    };
}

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
    heats: 'CASE WHEN utc_closed_on IS NULL THEN heat END',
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

const WEEKS = 8;

const HEAT_BATCH = 150;

const INSERT_BATCH = 500;

const emptyCounts = <T extends string>(names: readonly T[]) =>
    Object.fromEntries(names.map(name => [name, 0])) as Record<T, number>;

export interface Summary {
    good: number;
    maybe: number;
    unscored: number;
    favorites: number;
    applied: number;
    interview: number;
    offer: number;
}

export class JobModel {
    private lastReheatDay = '';
    private reheatInProgress: Promise<void> | undefined;

    constructor(private readonly db: Knex) {}

    private matching(
        filters: JobFilters, status?: Status
    ) {
        const { search, tag, source, minScore, favorite, hideNo, pile } =
            filters;
        const { since, until } = filters;
        const { skill, region } = filters;
        const { seniority, contract, hirer, remote, eligible } = filters;
        return this.db<Job>('jobs').where(query => {
            if (search) {
                const text = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
                query.where(any => {
                    void any
                        .whereILike('title', text)
                        .orWhereILike('company', text)
                        .orWhereILike('notes', text)
                        .orWhereILike('description', text);
                    for (const pattern of namePatterns(search)) {
                        void any.orWhereRaw(
                            `${COMPANY_NAMES} LIKE ?`, [pattern]
                        );
                    }
                });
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
            const { posting = filters.heat && 'open' } = filters;
            if (posting === 'open') {
                query.whereNull('utc_closed_on');
            }
            if (!posting && filters.status === 'new') {
                query.whereRaw(NOT_CLOSED_IN_INBOX);
            }
            if (posting === 'closed') {
                query.whereNotNull('utc_closed_on');
            }
            if (minScore) {
                query.where('score', '>=', minScore);
            }
            if (favorite) {
                query.whereRaw(filters.status ? 'favorite' : FAVORITES);
            }
            if (hideNo) {
                query.where(keep => {
                    void keep
                        .whereNull('verdict').orWhereNot({ verdict: 'no' });
                });
            }
            if (pile) {
                query.where({ verdict: pile === 'unread' ? null : pile });
            }
            if (since) {
                query.where('utc_created_on', '>=', since);
            }
            if (until) {
                query.where('utc_created_on', '<=', until);
            }
            if (status) {
                query.where({ status });
            }
        });
    }

    async list(filters: JobFilters): Promise<JobPage> {
        const { status, sort, page, limit, hideNo, pile } = filters;
        const names = namePatterns(filters.search ?? '');
        await this.keepHeated();

        const [groups, rows, facets] = await Promise.all([
            this.matching({ ...filters, pile: undefined, hideNo: false })
                .select('status', 'verdict').count('* as count')
                .groupBy('status', 'verdict') as unknown as Promise<{
                status: Status; verdict: Verdict | null; count: string;
            }[]>,
            this.matching(filters, status)
                .select(LIST_COLUMNS)
                .select(this.db.raw("'' AS description"))
                .orderByRaw(namedFirst(names) + ORDER[sort], names)
                .limit(limit)
                .offset((page - 1) * limit) as unknown as Promise<Job[]>,
            this.facets(filters)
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
            ...pageOf(rows, total, { page, limit }), counts, piles, ...facets
        };
    }

    private async facets(
        { status, favorite, facets: wanted = true }: JobFilters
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
            WHERE value <> '' AND ${NOT_CLOSED_IN_INBOX}
                ${status ? 'AND status = ?' : ''}
                ${favorite && !status ? `AND ${FAVORITES}` : ''}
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

    async summary(): Promise<Summary> {
        const isNew = "status = 'new' AND";
        const { rows } = await this.db.raw<{ rows: Summary[] }>(`
            SELECT
                (count(*) FILTER (WHERE ${isNew} verdict = 'go'))::int AS good,
                (count(*) FILTER (WHERE ${isNew} verdict = 'maybe'))::int
                    AS maybe,
                (count(*) FILTER (WHERE ${isNew} verdict IS NULL))::int
                    AS unscored,
                (count(*) FILTER (WHERE ${isNew} favorite))::int
                    AS favorites,
                (count(*) FILTER (WHERE status = 'applied'))::int AS applied,
                (count(*) FILTER (WHERE status = 'interview'))::int
                    AS interview,
                (count(*) FILTER (WHERE status = 'offer'))::int AS offer
            FROM jobs
        `);
        return first(rows);
    }

    async hasAny(): Promise<boolean> {
        return !!await this.db('jobs').first('id');
    }

    async stats(): Promise<Stats> {
        const groups = await this.db('jobs')
            .select('status').groupBy('status').whereRaw(NOT_CLOSED_IN_INBOX)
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

        const [starred] = await this.db('jobs').whereRaw(FAVORITES)
            .count('* as count');

        const sent = first(await this.db('jobs').whereNotNull('applied_on')
            .whereNull('duplicate_of')
            .count('* as applied')
            .select(this.db.raw(
                "count(*) FILTER (WHERE status IN ('interview', 'offer'))"
                + ' AS answered'
            )) as unknown as { applied: string; answered: string }[]);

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
                AND jobs.duplicate_of IS NULL
            GROUP BY week ORDER BY week
        `, [WEEKS]);

        const replies = first((await this.db.raw<{
            rows: { replied: number; days: number | null }[];
        }>(`
            SELECT count(*)::int AS replied,
                round(percentile_cont(0.5) WITHIN GROUP (
                    ORDER BY came_on - applied_on
                ))::int AS days
            FROM (
                SELECT jobs.applied_on,
                    min((detail->>'received_on')::date) AS came_on
                FROM history JOIN jobs ON jobs.id = history.job_id
                WHERE history.kind = 'replied'
                    AND detail->>'reply' <> 'received'
                GROUP BY jobs.id
            ) AS firsts
            WHERE came_on >= applied_on
        `)).rows);

        return {
            counts,
            favorites: Number(starred?.count),
            applied: Number(sent.applied),
            answered: Number(sent.answered),
            replied: replies.replied,
            days_to_reply: replies.days,
            weeks: weeks.rows
        };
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
        const job = await this.db<Job>('jobs').where({ id }).first();
        if (!job) {
            throw new HttpError('notFound', 404);
        }
        return job;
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

    async update(id: string, changes: Partial<JobInput>): Promise<Job> {
        const applied = changes.status === 'applied' && {
            applied_on: this.db.raw('coalesce(applied_on, current_date)')
        };
        const [job] = await this.db('jobs').where({ id }).update({
            ...applied,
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
            },
            utc_updated_on: this.db.fn.now()
        }).returning('*');
        if (!job) {
            throw new HttpError('notFound', 404);
        }
        return job;
    }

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

    async addFound(source: string, found: FoundJob[]): Promise<number> {
        const known = await this.db('jobs')
            .select('url', 'title', 'company') as
            Pick<Job, 'url' | 'title' | 'company'>[];
        const urls = new Set(known.map(job => linkKey(job.url)));
        const same = new Set(known.map(j => sameAs(j.title, j.company)));

        const fresh = found.filter(job => {
            const key = sameAs(job.title, job.company);
            if (
                !job.title || urls.has(linkKey(job.url))
                || (key && same.has(key))
                || isTooOld(source, job.posted_on)
            ) {
                return false;
            }
            urls.add(linkKey(job.url));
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
                    apply_by: applyByOf(source, job, new Date()),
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

    private tooOldJobs() {
        return this.db('jobs').whereNot('source', 'like', 'lever:%')
            .where({ favorite: false })
            .whereRaw('posted_on < current_date - ?::int', [TOO_OLD_DAYS])
            .whereNotExists(this.db('history').select('id')
                .whereRaw('history.job_id = jobs.id')
                .where({ kind: 'status' }));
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
            waiting.whereNotExists(this.db('history')
                .whereRaw('history.job_id = jobs.id')
                .where({ kind: 'status' }).select('id'));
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
        const [job] = await this.db('jobs').where({ id }).update({
            status: 'archived',
            duplicate_of: original,
            utc_status_on: this.db.fn.now(),
            utc_updated_on: this.db.fn.now()
        }).returning('*');
        if (!job) {
            throw new HttpError('notFound', 404);
        }
        return job;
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
            .map(({ id, title, status, applied_on }) => ({
                id, title, status, applied_on
            }));
    }

    async archiveOld(): Promise<number> {
        return this.tooOldJobs().where({ status: 'new' }).update({
            status: 'archived',
            utc_status_on: this.db.fn.now(),
            utc_updated_on: this.db.fn.now()
        });
    }

    async markSeen(
        source: string, found: FoundJob[], complete: boolean
    ): Promise<void> {
        if (!found.length) {
            return;
        }
        const saved = await this.db<Job & {
            board: string; closed_by_hand: boolean;
        }>('jobs')
            .where({ source })
            .select('id', 'external_id', 'title', 'company', 'posted_on',
                'reposts', 'utc_closed_on', 'closed_by_hand', 'utc_missing_on',
                'first_posted_on', 'pool', 'board', 'company_site', 'via',
                'apply_by', 'utc_created_on');
        const unchanged: string[] = [];
        const byId = new Map(found.map(job => [job.external_id, job]));
        const ids = new Set(saved.map(job => job.external_id));
        const byName = new Map(found.map(job =>
            [sameAs(job.title, job.company), job]));
        byName.delete('');

        for (const job of saved) {
            const same = byId.get(job.external_id);
            const named = byName.get(sameAs(job.title, job.company));
            const again = !same && named && !ids.has(named.external_id)
                ? named
                : undefined;
            const now = same ?? again;
            if (again) {
                ids.add(again.external_id);
            }
            if (!now) {
                if (complete && !job.utc_closed_on) {
                    await this.markMissing(job);
                }
                continue;
            }
            if (same && job.closed_by_hand) {
                unchanged.push(job.id);
                continue;
            }
            const newer = !!now.posted_on && !!job.posted_on
                && daysBetween(job.posted_on, now.posted_on) >= REPOST_DAYS;
            const unnamed = job.company !== now.company
                && job.company === source.split(':')[1];
            const site = job.company_site || now.company_site || '';
            const isUntold = same && !newer && now.apply_by === undefined;
            const applyBy = applyByOf(
                source, now, new Date(job.utc_created_on)
            ) ?? (isUntold ? job.apply_by : null);
            if (
                same && !job.utc_closed_on && !job.utc_missing_on
                && job.pool === !!now.pool && applyBy === job.apply_by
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
                closed_by_hand: false,
                utc_missing_on: null,
                pool: !!now.pool,
                apply_by: applyBy,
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
                ...newer && { reposts: job.reposts + 1 }
            });
        }
        await this.locking(unchanged, async trx => {
            await trx('jobs').whereIn('id', unchanged)
                .update({ utc_last_seen_on: trx.fn.now() });
        });
    }

    private async markMissing(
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

    private async keepHeated(): Promise<void> {
        if (this.lastReheatDay !== today()) {
            this.lastReheatDay = today();
            this.reheat().catch(err => {
                this.lastReheatDay = '';
                console.error('[jobs] heat failed', err);
            });
        }
        if (await this.db('jobs').whereNull('heat').first('id')) {
            this.reheatInProgress ??= this.reheat(true).finally(() => {
                this.reheatInProgress = undefined;
            });
            await this.reheatInProgress;
        }
    }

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

    private async locking(
        ids: string[], write: (trx: Knex.Transaction) => PromiseLike<unknown>
    ): Promise<void> {
        await this.db.transaction(async trx => {
            await trx('jobs').select('id').whereIn('id', ids)
                .orderBy('id').forUpdate();
            await write(trx);
        });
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

    async fillFacts(known: Known): Promise<number> {
        const waiting = await this.db<Job>('jobs').whereNull('utc_facts_on')
            .select('id', 'title', 'company', 'location', 'description',
                'utc_scored_on', 'source', 'posted_on', 'apply_by',
                'utc_created_on');
        for (const job of waiting) {
            const { seniority, contract, hirer, ...read } = factColumns(job);
            await this.db('jobs').where({ id: job.id }).update({
                ...read,
                ...!job.utc_scored_on && { seniority, contract, hirer },
                apply_by: applyByOf(
                    job.source, job, new Date(job.utc_created_on)
                ),
                utc_facts_on: this.db.fn.now()
            });
        }
        await this.rematch(known);
        await this.reheat();
        return waiting.length;
    }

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

    async boardChecked(company: string): Promise<void> {
        await this.db('jobs').where({ company })
            .update({ utc_board_on: this.db.fn.now() });
    }

    async withoutSite(limit: number, id?: string): Promise<Siteless[]> {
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

    async sites(): Promise<Map<string, string>> {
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

    async moveSite(company: string, from: string, to: string): Promise<void> {
        await this.db('jobs').where({ company, company_site: from })
            .update({ company_site: to });
    }

    async toApplyTo(): Promise<Job[]> {
        return this.db<Job>('jobs')
            .where({ verdict: 'go', status: 'new' })
            .whereNot({ company: '' }).whereNull('utc_closed_on')
            .orderBy('score', 'desc');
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

    async linkChecked(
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
        const [job] = await this.db('jobs').where({ id }).update({
            utc_closed_on: closed ? this.db.fn.now() : null,
            closed_by_hand: closed,
            utc_missing_on: null,
            utc_updated_on: this.db.fn.now()
        }).returning('*');
        if (!job) {
            throw new HttpError('notFound', 404);
        }
        return job;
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

    async sweep(maxScore: number): Promise<number> {
        return this.db('jobs')
            .where({ status: 'new', favorite: false })
            .where('score', '<', maxScore)
            .update({
                status: 'archived',
                utc_status_on: this.db.fn.now(),
                utc_updated_on: this.db.fn.now()
            });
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

    async atUrl(url: string): Promise<Job | null> {
        const job = await this.db<Job>('jobs').where({ url }).first();
        return job?.duplicate_of
            ? this.get(job.duplicate_of)
            : job ?? null;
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

    async known(limit: number): Promise<string[]> {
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
        const [saved] = await this.db('jobs').where({ id: job.id }).update({
            tldr: JSON.stringify(tldr),
            company: job.company || name,
            ...clientIn(job, client),
            utc_updated_on: this.db.fn.now()
        }).returning('*');
        return saved;
    }

    async cutBulk({ less, go, maybe }: {
        less: number; go: number; maybe: number;
    }): Promise<Job[]> {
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

    async restoreKept({ less, go, maybe }: {
        less: number; go: number; maybe: number;
    }): Promise<void> {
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
        const [saved] = await this.db('jobs').where({ id: job.id }).update({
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
            utc_scored_on: this.db.fn.now(),
            utc_updated_on: this.db.fn.now()
        }).returning('*');
        return saved;
    }
}
