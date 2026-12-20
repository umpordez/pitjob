import { z } from 'zod';
import {
    BOARD_KINDS, boardOfLink, readBoard, readBoards
} from '../../../shared/boards.js';
import type { Profile } from '../../../shared/profile.js';
import type { BoardFound } from '../../../shared/settings.js';
import { getJson, valid } from './http.js';
import { toDate, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

// The career pages of one company, on the systems with an open
// API. `slug` is the company's name in the address of its job board.

const greenhouseJob = z.object({
    id: z.number(),
    absolute_url: z.string(),
    title: z.string(),
    company_name: z.string().nullish(),
    location: z.object({ name: z.string().nullish() }).nullish(),
    // HTML with its tags escaped as entities.
    content: z.string().nullish(),
    first_published: z.string().nullish(),
    internal_job_id: z.number().nullish()
});

export function parseGreenhouse(data: unknown, slug: string): FoundJob[] {
    const { jobs } = z.object({ jobs: z.unknown() }).parse(data);
    return valid(greenhouseJob, jobs).map(found => ({
        external_id: String(found.id),
        url: found.absolute_url,
        title: found.title.trim(),
        company: found.company_name?.trim() || slug,
        location: found.location?.name ?? '',
        salary: '',
        description: toText(toText(found.content ?? '')),
        posted_on: toDate(found.first_published),
        // A post that belongs to no job: a talent pool.
        ...found.internal_job_id === null && { pool: true }
    }));
}

const leverJob = z.object({
    id: z.string(),
    hostedUrl: z.string(),
    text: z.string(),
    categories: z.object({
        location: z.string().nullish(),
        allLocations: z.array(z.string()).nullish(),
        commitment: z.string().nullish()
    }).default({}),
    workplaceType: z.string().nullish(),
    descriptionPlain: z.string().nullish(),
    lists: z.array(z.object({
        text: z.string(), content: z.string()
    })).default([]),
    additionalPlain: z.string().nullish(),
    salaryDescriptionPlain: z.string().nullish(),
    salaryRange: z.object({
        min: z.number().nullish(),
        max: z.number().nullish(),
        currency: z.string().nullish(),
        interval: z.string().nullish()
    }).nullish(),
    createdAt: z.number().nullish()
});

export function parseLever(data: unknown, slug: string): FoundJob[] {
    return valid(leverJob, data).map(found => {
        const { categories, salaryRange: pay } = found;
        const places = categories.allLocations?.length
            ? categories.allLocations
            : [categories.location];
        return {
            external_id: found.id,
            url: found.hostedUrl,
            title: found.text.trim(),
            company: slug,
            location: [...places, found.workplaceType, categories.commitment]
                .filter(Boolean).join(', '),
            salary: pay?.min || pay?.max
                ? [pay.currency, pay.min, pay.max && `- ${pay.max}`,
                    pay.interval].filter(Boolean).join(' ')
                : '',
            description: [
                found.descriptionPlain,
                ...found.lists.map(list =>
                    `${list.text}\n${toText(list.content)}`),
                found.additionalPlain,
                // Some companies put the whole posting here.
                found.salaryDescriptionPlain
            ].filter(Boolean).join('\n\n').trim().slice(0, 12_000),
            posted_on: toDate(found.createdAt)
        };
    });
}

const ashbyJob = z.object({
    id: z.string(),
    jobUrl: z.string(),
    title: z.string(),
    isListed: z.boolean().default(true),
    location: z.string().nullish(),
    secondaryLocations: z.array(z.object({
        location: z.string().nullish()
    })).default([]),
    workplaceType: z.string().nullish(),
    employmentType: z.string().nullish(),
    descriptionPlain: z.string().nullish(),
    compensation: z.object({
        compensationTierSummary: z.string().nullish()
    }).nullish(),
    publishedAt: z.string().nullish()
});

export function parseAshby(data: unknown, slug: string): FoundJob[] {
    const { jobs } = z.object({ jobs: z.unknown() }).parse(data);
    return valid(ashbyJob, jobs)
        .filter(found => found.isListed)
        .map(found => ({
            external_id: found.id,
            url: found.jobUrl,
            title: found.title.trim(),
            company: slug,
            location: [...new Set([
                found.location,
                ...found.secondaryLocations.map(place => place.location),
                found.workplaceType, found.employmentType
            ])].filter(Boolean).join(', '),
            salary: found.compensation?.compensationTierSummary ?? '',
            description: (found.descriptionPlain ?? '').trim()
                .slice(0, 12_000),
            posted_on: toDate(found.publishedAt)
        }));
}

const recruiteeJob = z.object({
    id: z.number(),
    title: z.string(),
    careers_url: z.string(),
    description: z.string().nullish(),
    requirements: z.string().nullish(),
    location: z.string().nullish(),
    locations: z.array(z.object({
        country: z.string().nullish()
    })).nullish(),
    remote: z.boolean().nullish(),
    company_name: z.string().nullish(),
    salary: z.object({
        min: z.string().or(z.number()).nullish(),
        max: z.string().or(z.number()).nullish(),
        currency: z.string().nullish(),
        period: z.string().nullish()
    }).nullish(),
    published_at: z.string().nullish()
});

export function parseRecruitee(data: unknown, slug: string): FoundJob[] {
    const { offers } = z.object({ offers: z.unknown() }).parse(data);
    // The same job is listed once per country, or once with them all.
    const countries = new Map<string, Set<string>>();
    const jobs = valid(recruiteeJob, offers);
    for (const { title, locations } of jobs) {
        const known = countries.get(title) ?? new Set<string>();
        locations?.forEach(one => one.country && known.add(one.country));
        countries.set(title, known);
    }
    const titles = new Set<string>();
    return jobs
        .filter(({ title }) => !titles.has(title) && titles.add(title))
        .map(found => ({
            external_id: String(found.id),
            url: found.careers_url,
            title: found.title.trim(),
            company: found.company_name?.trim() || slug,
            location: [...new Set([
                // "Remote job" is what they write when there is no city.
                found.remote && 'Remote',
                found.location?.replace(/^remote job$/i, ''),
                ...countries.get(found.title) ?? []
            ])].filter(Boolean).join(', '),
            salary: found.salary?.min || found.salary?.max
                ? [found.salary.currency, found.salary.min,
                    found.salary.max && `- ${found.salary.max}`,
                    found.salary.period].filter(Boolean).join(' ')
                : '',
            description: toText(
                `${found.description ?? ''}\n${found.requirements ?? ''}`
            ).slice(0, 12_000),
            posted_on: toDate(found.published_at)
        }));
}

const gemJob = z.object({
    id: z.string(),
    absolute_url: z.string(),
    title: z.string(),
    location: z.object({ name: z.string().nullish() }).nullish(),
    location_type: z.string().nullish(),
    employment_type: z.string().nullish(),
    content_plain: z.string().nullish(),
    first_published_at: z.string().nullish()
});

export function parseGem(data: unknown, slug: string): FoundJob[] {
    return valid(gemJob, data).map(found => ({
        external_id: found.id,
        url: found.absolute_url,
        title: found.title.trim(),
        company: slug,
        location: [
            found.location?.name, found.location_type, found.employment_type
        ].filter(Boolean).join(', '),
        salary: '',
        description: toText(found.content_plain ?? '').slice(0, 12_000),
        posted_on: toDate(found.first_published_at)
    }));
}

const workableJob = z.object({
    shortcode: z.string(),
    title: z.string(),
    url: z.string(),
    telecommuting: z.boolean().nullish(),
    employment_type: z.string().nullish(),
    published_on: z.string().nullish(),
    created_at: z.string().nullish(),
    description: z.string().nullish(),
    locations: z.array(z.object({
        country: z.string().nullish(), city: z.string().nullish()
    })).nullish()
});

export function parseWorkable(data: unknown, slug: string): FoundJob[] {
    const { name, jobs } = z.object({
        name: z.string().nullish(), jobs: z.unknown()
    }).parse(data);
    return valid(workableJob, jobs).map(found => ({
        external_id: found.shortcode,
        url: found.url,
        title: found.title.trim(),
        company: name?.trim() || slug,
        location: [
            found.telecommuting && 'Remote',
            ...(found.locations ?? []).map(place =>
                [place.city, place.country].filter(Boolean).join(', '))
        ].filter(Boolean).join(', '),
        salary: '',
        description: [
            found.employment_type && `Employment: ${found.employment_type}`,
            toText(found.description ?? '')
        ].filter(Boolean).join('\n\n').slice(0, 12_000),
        posted_on: toDate(found.created_at ?? found.published_on)
    }));
}

const breezyPlace = z.object({
    name: z.string().nullish(),
    is_remote: z.boolean().nullish()
});

const breezyJob = z.object({
    id: z.string(),
    name: z.string(),
    url: z.string(),
    published_date: z.string().nullish(),
    type: z.object({ name: z.string().nullish() }).nullish(),
    location: breezyPlace.nullish(),
    locations: z.array(breezyPlace).nullish(),
    salary: z.string().nullish(),
    company: z.object({ name: z.string().nullish() }).nullish(),
    description: z.string().nullish()
});

export function parseBreezy(data: unknown, slug: string): FoundJob[] {
    return valid(breezyJob, data).map(found => {
        const places = found.locations?.length
            ? found.locations
            : [found.location];
        return {
            external_id: found.id,
            url: found.url,
            title: found.name.trim(),
            company: found.company?.name?.trim() || slug,
            location: [...new Set([
                places.some(place => place?.is_remote) && 'Remote',
                ...places.map(place => place?.name),
                found.type?.name
            ])].filter(Boolean).join(', '),
            salary: found.salary ?? '',
            description: toText(found.description ?? '').slice(0, 12_000),
            posted_on: toDate(found.published_date)
        };
    });
}

const KINDS = {
    breezy: {
        // Without `verbose` there is no description.
        api: (slug: string) => `https://${slug}.breezy.hr/json?verbose=true`,
        parse: parseBreezy
    },
    gem: {
        api: (slug: string) =>
            `https://api.gem.com/job_board/v0/${slug}/job_posts/`,
        parse: parseGem
    },
    workable: {
        api: (slug: string) => 'https://apply.workable.com/api/v1/widget/'
            + `accounts/${slug}?details=true`,
        parse: parseWorkable
    },
    recruitee: {
        api: (slug: string) => `https://${slug}.recruitee.com/api/offers/`,
        parse: parseRecruitee
    },
    greenhouse: {
        api: (slug: string) => 'https://boards-api.greenhouse.io/v1/boards/'
            + `${slug}/jobs?content=true`,
        parse: parseGreenhouse
    },
    lever: {
        api: (slug: string) =>
            `https://api.lever.co/v0/postings/${slug}?mode=json`,
        parse: parseLever
    },
    ashby: {
        api: (slug: string) => 'https://api.ashbyhq.com/posting-api/'
            + `job-board/${slug}?includeCompensation=true`,
        parse: parseAshby
    }
};

/** The boards followed in Settings, see readBoards. */
export function boardSources(boards: string): Source[] {
    return readBoards(boards).map(({ id, kind, slug, url }) => ({
        id,
        label: `${slug} (${kind})`,
        url,
        complete: true,
        find: async (_profile, signal) => KINDS[kind].parse(
            await getJson(KINDS[kind].api(encodeURIComponent(slug)), signal),
            slug
        )
    }));
}

/**
 * The boards of a company, by its name, by a link to its jobs, or as
 * "kind:slug". A name is tried on every service; only boards with an
 * open job come back, the fullest first.
 */
export async function findBoards(
    text: string, signal: AbortSignal
): Promise<BoardFound[]> {
    const exact = readBoard(text) ?? boardOfLink(text);
    const found = await read(exact ? [exact.id] : namedLike(text), signal);
    return found.map(({ id, url, jobs }) => ({ id, url, jobs: jobs.length }));
}

/** "Acme Labs" → "AcmeLabs" and "Acme-Labs". */
const slugsOf = (name: string) => [
    name.replace(/[^\w.]+/g, '').replace(/_/g, ''),
    name.replace(/[^a-z0-9.]+/gi, '-').replace(/^-|-$/g, '')
].filter(Boolean);

/**
 * A name on every service, in one word and with dashes. Lever tells
 * "Flex" from "flex" and answers 404 to the wrong one: there it is
 * also tried as written and with a capital.
 */
function namedLike(company: string): string[] {
    const name = company.trim();
    const capital = name.charAt(0).toUpperCase() + name.slice(1);
    return [...new Set([
        ...slugsOf(name.toLowerCase()).flatMap(slug =>
            BOARD_KINDS.map(kind => `${kind}:${slug}`)),
        ...[...slugsOf(name), ...slugsOf(capital)]
            .map(slug => `lever:${slug}`)
    ])];
}

/** The boards that answer with an open job, the fullest first. */
async function read(
    ids: string[], signal: AbortSignal
): Promise<{ id: string; url: string; jobs: FoundJob[] }[]> {
    const found = await Promise.all(boardSources(ids.join('\n')).map(
        async ({ id, url, find }) => {
            try {
                return { id, url, jobs: await find({} as Profile, signal) };
            } catch {
                // Most services don't have the company: that is the answer.
                return { id, url, jobs: [] };
            }
        }
    ));
    return found.filter(({ jobs }) => jobs.length > 0)
        .sort((a, b) => b.jobs.length - a.jobs.length);
}

/** "Senior Engineer (Remote, LATAM)" and "Senior Engineer" are one. */
const plain = (title: string) => title.toLowerCase()
    .replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '');

/**
 * The company's own board, for one whose jobs were seen on another
 * site. `known` is a board or a link when there is one, and then it
 * is enough that it has open jobs. Found by the name alone it can be
 * another company: it has to list one of the same jobs.
 */
export async function ownBoard(
    company: string, known: string, titles: string[], signal: AbortSignal
): Promise<string | null> {
    const exact = readBoard(known) ?? boardOfLink(known);
    if (exact) {
        return (await read([exact.id], signal))[0]?.id ?? null;
    }
    const wanted = new Set(titles.map(plain));
    const guesses = namedLike(
        company.replace(/[,.]?\s+(?:inc|llc|ltd|corp)\.?$/i, '')
    );
    // Workable stops answering after some forty requests, and the
    // boards followed there need them: only its usual spelling.
    const usual = guesses.filter(id =>
        id.startsWith('workable:')).at(-1);
    const found = await read(guesses.filter(id =>
        !id.startsWith('workable:') || id === usual), signal);
    return found.find(({ jobs }) =>
        jobs.some(({ title }) => wanted.has(plain(title))))?.id ?? null;
}
