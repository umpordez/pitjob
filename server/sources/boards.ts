import { z } from 'zod';
import { getJson, valid } from './http.js';
import { toDate, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

// The career pages of one company, on the four systems with an open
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
                found.additionalPlain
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
    const titles = new Set<string>();
    return valid(recruiteeJob, offers)
        // The same job is listed once per country.
        .filter(({ title }) => !titles.has(title) && titles.add(title))
        .map(found => ({
            external_id: String(found.id),
            url: found.careers_url,
            title: found.title.trim(),
            company: found.company_name?.trim() || slug,
            location: [found.remote && 'Remote', found.location]
                .filter(Boolean).join(', '),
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

const KINDS = {
    gem: {
        api: (slug: string) =>
            `https://api.gem.com/job_board/v0/${slug}/job_posts/`,
        page: (slug: string) => `https://jobs.gem.com/${slug}`,
        parse: parseGem
    },
    workable: {
        api: (slug: string) => 'https://apply.workable.com/api/v1/widget/'
            + `accounts/${slug}?details=true`,
        page: (slug: string) => `https://apply.workable.com/${slug}`,
        parse: parseWorkable
    },
    recruitee: {
        api: (slug: string) => `https://${slug}.recruitee.com/api/offers/`,
        page: (slug: string) => `https://${slug}.recruitee.com`,
        parse: parseRecruitee
    },
    greenhouse: {
        api: (slug: string) => 'https://boards-api.greenhouse.io/v1/boards/'
            + `${slug}/jobs?content=true`,
        page: (slug: string) => `https://job-boards.greenhouse.io/${slug}`,
        parse: parseGreenhouse
    },
    lever: {
        api: (slug: string) =>
            `https://api.lever.co/v0/postings/${slug}?mode=json`,
        page: (slug: string) => `https://jobs.lever.co/${slug}`,
        parse: parseLever
    },
    ashby: {
        api: (slug: string) => 'https://api.ashbyhq.com/posting-api/'
            + `job-board/${slug}?includeCompensation=true`,
        page: (slug: string) => `https://jobs.ashbyhq.com/${slug}`,
        parse: parseAshby
    }
};

/**
 * The text of Settings, one board per line: "greenhouse:acme",
 * "lever:acme", "ashby:acme", "recruitee:acme", "workable:acme" or
 * "gem:acme". Lines with # are notes.
 */
export function boardSources(boards: string): Source[] {
    const sources = new Map<string, Source>();
    for (const line of boards.split('\n')) {
        const [, name, slug] = /^\s*(\w+)\s*:\s*([\w.-]+)\s*$/.exec(line) ?? [];
        const kind = KINDS[name?.toLowerCase() as keyof typeof KINDS];
        if (!kind) {
            continue;
        }
        const id = `${name.toLowerCase()}:${slug}`;
        sources.set(id, {
            id,
            label: `${slug} (${name.toLowerCase()})`,
            url: kind.page(slug),
            complete: true,
            find: async (_profile, signal) => kind.parse(
                await getJson(kind.api(encodeURIComponent(slug)), signal),
                slug
            )
        });
    }
    return [...sources.values()];
}
