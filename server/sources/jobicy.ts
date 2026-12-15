import { z } from 'zod';
import { getJson, pause, unique, valid } from './http.js';
import { toDate, toSalary, toText } from './text.js';
import type { FoundJob, Source } from './types.js';

const API = 'https://jobicy.com/api/v2/remote-jobs?count=100&industry=dev';

const job = z.object({
    id: z.number(),
    url: z.string(),
    jobTitle: z.string(),
    companyName: z.string(),
    jobGeo: z.string().nullish(),
    jobDescription: z.string().nullish(),
    pubDate: z.string().nullish(),
    salaryMin: z.number().nullish(),
    salaryMax: z.number().nullish(),
    salaryCurrency: z.string().nullish(),
    salaryPeriod: z.string().nullish()
});

export function parse(data: unknown): FoundJob[] {
    const { jobs } = z.object({ jobs: z.unknown() }).parse(data);
    return valid(job, jobs).map(found => ({
        external_id: String(found.id),
        url: found.url,
        title: toText(found.jobTitle),
        company: toText(found.companyName),
        location: (found.jobGeo ?? '').replace(/,\s+/g, ', '),
        salary: toSalary(
            found.salaryMin, found.salaryMax,
            found.salaryCurrency, found.salaryPeriod
        ),
        description: toText(found.jobDescription ?? ''),
        posted_on: toDate(found.pubDate)
    }));
}

export const jobicy: Source = {
    id: 'jobicy',
    label: 'Jobicy',
    url: 'https://jobicy.com',
    // The newest developer jobs anywhere, then the ones for Latin
    // America, which the first list rarely reaches.
    async find(_profile, signal) {
        const all = parse(await getJson(API, signal));
        await pause(signal);
        const latam = parse(await getJson(`${API}&geo=latam`, signal));
        return unique([...latam, ...all]);
    }
};
