import type { Knex } from 'knex';
import {
    PILES,
    STATUSES,
    type Facet,
    type Job,
    type JobFilters,
    type JobPage,
    type Status,
    type Verdict
} from '#shared/jobs.js';
import { pageOf } from '#shared/page.js';
import { lettersOnly, withoutAccents } from '#shared/parser/clean.js';
import { ORDER } from './job-order.js';

export const LIST_COLUMNS = [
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

export const NOT_CLOSED_IN_INBOX = "(status <> 'new' OR utc_closed_on IS NULL)";

export const FAVORITES = "favorite AND status NOT IN ('rejected', 'archived')";

const IS_POSTING = {
    open: 'utc_closed_on IS NULL', closed: 'utc_closed_on IS NOT NULL'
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

export const emptyCounts = <T extends string>(names: readonly T[]) =>
    Object.fromEntries(names.map(name => [name, 0])) as Record<T, number>;

export class JobList {
    constructor(private readonly db: Knex) {}

    async read(filters: JobFilters): Promise<JobPage> {
        const { status, sort, page, limit, hideNo, pile } = filters;
        const names = namePatterns(filters.search ?? '');

        const [groups, rows, facets] = await Promise.all([
            this.matching({ ...filters, pile: undefined, hideNo: false })
                .select('status', 'verdict').count('* as count')
                .groupBy('status', 'verdict') as unknown as Promise<{
                status: Status; verdict: Verdict | null; count: string;
            }[]>,
            this.matching(filters).where(status ? { status } : {})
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

    private matching(filters: JobFilters) {
        const {
            search, tag, skill, area, region, source, seniority, contract,
            hirer, remote, eligible, heat, status, minScore, favorite,
            hideNo, pile, since, until, posting = heat && 'open'
        } = filters;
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
            for (const [column, value] of Object.entries({
                tags: tag, skills: skill, areas: area, regions: region
            })) {
                if (value) {
                    query.whereRaw(
                        `${column} @> ?::jsonb`, [JSON.stringify([value])]
                    );
                }
            }
            for (const [column, value] of Object.entries({
                source, seniority, contract, hirer, remote, eligible, heat
            })) {
                if (value) {
                    query.where(column, value);
                }
            }
            if (posting) {
                query.whereRaw(IS_POSTING[posting]);
            }
            if (!posting && status === 'new') {
                query.whereRaw(NOT_CLOSED_IN_INBOX);
            }
            if (minScore) {
                query.where('score', '>=', minScore);
            }
            if (favorite) {
                query.whereRaw(status ? 'favorite' : FAVORITES);
            }
            if (hideNo) {
                query.whereRaw("verdict IS DISTINCT FROM 'no'");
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
        });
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
}
