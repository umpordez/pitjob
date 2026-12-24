import { z } from 'zod';
import {
    BOARD_KINDS, boardOfLink, readBoard, readBoards, type BoardKind
} from '../../../shared/boards.js';
import type { Profile } from '../../../shared/profile.js';
import type { BoardFound } from '../../../shared/settings.js';
import { getJson, valid } from './http.js';
import { toDate, toSalary, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

const writtenDay = (date: string | null | undefined) =>
    /^\d{4}-\d\d-\d\d/.exec(date ?? '')?.[0] ?? null;

const greenhouseJob = z.object({
    id: z.number(),
    absolute_url: z.string(),
    title: z.string(),
    company_name: z.string().nullish(),
    location: z.object({ name: z.string().nullish() }).nullish(),
    content: z.string().nullish(),
    first_published: z.string().nullish(),
    application_deadline: z.string().nullish(),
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
        apply_by: writtenDay(found.application_deadline),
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
    published_at: z.string().nullish(),
    close_at: z.string().nullish()
});

export function parseRecruitee(data: unknown, slug: string): FoundJob[] {
    const { offers } = z.object({ offers: z.unknown() }).parse(data);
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
            posted_on: toDate(found.published_at),
            apply_by: writtenDay(found.close_at)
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
        posted_on: toDate(found.published_on ?? found.created_at)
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

const teamtailorJob = z.object({
    id: z.string(),
    title: z.string(),
    url: z.string(),
    date_published: z.string().nullish(),
    content_html: z.string().nullish(),
    _jobposting: z.object({
        jobLocationType: z.string().nullish(),
        employmentType: z.string().nullish(),
        hiringOrganization: z.object({ name: z.string().nullish() }).nullish(),
        jobLocation: z.array(z.object({
            address: z.object({
                addressLocality: z.string().nullish(),
                addressCountry: z.string().nullish()
            }).nullish()
        })).nullish()
    }).nullish()
});

export function parseTeamtailor(data: unknown, slug: string): FoundJob[] {
    const { title: company, items } = z.object({
        title: z.string().nullish(), items: z.unknown()
    }).parse(data);
    return valid(teamtailorJob, items).map(found => {
        const { _jobposting: posting } = found;
        return {
            external_id: found.id,
            url: found.url,
            title: found.title.trim(),
            company: posting?.hiringOrganization?.name?.trim()
                || company?.trim() || slug,
            location: [...new Set([
                posting?.jobLocationType === 'TELECOMMUTE' && 'Remote',
                ...(posting?.jobLocation ?? []).flatMap(({ address }) =>
                    [address?.addressLocality, address?.addressCountry])
            ])].filter(Boolean).join(', '),
            salary: '',
            description: toText(found.content_html ?? ''),
            posted_on: toDate(found.date_published)
        };
    });
}

const manatalJob = z.object({
    id: z.string(),
    is_hide_salary: z.boolean().nullish(),
    payment_frequency: z.string().nullish(),
    currency: z.string().nullish(),
    minimum_salary: z.coerce.number().nullish(),
    maximum_salary: z.coerce.number().nullish(),
    location: z.object({
        country: z.string().nullish(), city: z.string().nullish()
    }).nullish(),
    translations: z.tuple([z.object({
        name: z.string(), description: z.string().nullish()
    })], z.unknown())
});

const oldManatalJob = z.object({
    hash: z.string(),
    position_name: z.string(),
    description: z.string().nullish(),
    country: z.string().nullish(),
    city: z.string().nullish(),
    is_remote: z.boolean().nullish()
});

export function parseManatal(data: unknown, slug: string): FoundJob[] {
    const { items, results } = z.object({
        items: z.unknown().optional(), results: z.unknown().optional()
    }).parse(data);
    const same = { company: slug, posted_on: null };
    return [
        ...valid(manatalJob, items).map(found => ({
            ...same,
            external_id: found.id,
            url: `https://${slug}.careers-page.com/jobs/${found.id}`,
            title: found.translations[0].name.trim(),
            location: [found.location?.city, found.location?.country]
                .filter(Boolean).join(', '),
            salary: found.is_hide_salary ? '' : toSalary(
                found.minimum_salary, found.maximum_salary,
                found.currency, found.payment_frequency
            ),
            description: toText(found.translations[0].description ?? '')
        })),
        ...valid(oldManatalJob, results).map(found => ({
            ...same,
            external_id: found.hash,
            url: `https://www.careers-page.com/${slug}/job/${found.hash}`,
            title: found.position_name.trim(),
            location: [found.is_remote && 'Remote', found.city, found.country]
                .filter(Boolean).join(', '),
            salary: '',
            description: toText(found.description ?? '')
        }))
    ];
}

interface Kind {
    api: (slug: string) => string;
    spare?: (slug: string) => string;
    parse: (data: unknown, slug: string) => FoundJob[];
}

const KINDS: Record<BoardKind, Kind> = {
    teamtailor: {
        api: (slug: string) =>
            `https://${slug}.teamtailor.com/jobs.json?per_page=100`,
        parse: parseTeamtailor
    },
    manatal: {
        api: (slug: string) => 'https://api.careers-page.com/open/v1/'
            + `career-pages/${slug}/job-posts?size=250`,
        spare: (slug: string) => 'https://api.manatal.com/open/v3/'
            + `career-page/${slug}/jobs/?page_size=100`,
        parse: parseManatal
    },
    breezy: {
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

async function readKind(
    kind: BoardKind, slug: string, signal: AbortSignal
): Promise<FoundJob[]> {
    const { api, spare, parse } = KINDS[kind];
    const name = encodeURIComponent(slug);
    let data: unknown;
    try {
        data = await getJson(api(name), signal);
    } catch (err) {
        if (!spare || signal.aborted) {
            throw err;
        }
        data = await getJson(spare(name), signal);
    }
    return parse(data, slug);
}

export function boardSources(boards: string): Source[] {
    return readBoards(boards).map(({ id, kind, slug, url }) => ({
        id,
        label: `${slug} (${kind})`,
        url,
        complete: true,
        find: (_profile, signal) => readKind(kind, slug, signal)
    }));
}

export async function findBoards(
    text: string, signal: AbortSignal
): Promise<BoardFound[]> {
    const exact = readBoard(text) ?? boardOfLink(text);
    const found = await read(exact ? [exact.id] : namedLike(text), signal);
    return found.map(({ id, url, jobs }) => ({ id, url, jobs: jobs.length }));
}

const slugsOf = (name: string) => [
    name.replace(/[^\w.]+/g, '').replace(/_/g, ''),
    name.replace(/[^a-z0-9.]+/gi, '-').replace(/^-|-$/g, '')
].filter(Boolean);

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

async function read(
    ids: string[], signal: AbortSignal
): Promise<{ id: string; url: string; jobs: FoundJob[] }[]> {
    const found = await Promise.all(boardSources(ids.join('\n')).map(
        async ({ id, url, find }) => {
            try {
                return { id, url, jobs: await find({} as Profile, signal) };
            } catch {
                return { id, url, jobs: [] };
            }
        }
    ));
    return found.filter(({ jobs }) => jobs.length > 0)
        .sort((a, b) => b.jobs.length - a.jobs.length);
}

const plain = (title: string) => title.toLowerCase()
    .replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '');

function guessesFor(company: string): string[] {
    const guesses = namedLike(
        company.replace(/[,.]?\s+(?:inc|llc|ltd|corp)\.?$/i, '')
    );
    const usual = guesses.filter(id =>
        id.startsWith('workable:')).at(-1);
    return guesses.filter(id =>
        !id.startsWith('workable:') || id === usual);
}

export function sameTitle(jobs: FoundJob[], title: string): FoundJob | null {
    const whole = (text: string) =>
        text.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const alike = jobs.filter(job => plain(job.title) === plain(title));
    return alike.find(job => whole(job.title) === whole(title))
        ?? (alike.length === 1 ? alike[0] : null) ?? null;
}

export async function postingOf(
    names: string[], title: string, signal: AbortSignal
): Promise<FoundJob | null> {
    const guesses = [...new Set(names.flatMap(guessesFor))];
    for (const { jobs } of await read(guesses, signal)) {
        const job = sameTitle(jobs, title);
        if (job) {
            return job;
        }
    }
    return null;
}

export async function ownBoard(
    company: string, known: string, titles: string[], signal: AbortSignal
): Promise<string | null> {
    const exact = readBoard(known) ?? boardOfLink(known);
    if (exact) {
        return (await read([exact.id], signal))[0]?.id ?? null;
    }
    const wanted = new Set(titles.map(plain));
    const found = await read(guessesFor(company), signal);
    return found.find(({ jobs }) =>
        jobs.some(({ title }) => wanted.has(plain(title))))?.id ?? null;
}
