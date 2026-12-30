import { z } from 'zod';
import { toText } from '../../web/text.js';
import { toDate, valid } from '../items.js';
import type { Board, FoundJob } from '../types.js';

const smartJob = z.object({
    id: z.string(),
    name: z.string(),
    company: z.object({ name: z.string().nullish() }).nullish(),
    releasedDate: z.string().nullish(),
    location: z.object({
        remote: z.boolean().nullish(),
        hybrid: z.boolean().nullish(),
        fullLocation: z.string().nullish()
    }).nullish()
});

const section = z.object({ text: z.string().nullish() }).nullish();

const smartDetail = z.object({
    typeOfEmployment: z.object({ label: z.string().nullish() }).nullish(),
    jobAd: z.object({
        sections: z.object({
            jobDescription: section,
            qualifications: section,
            additionalInformation: section,
            companyDescription: section
        })
    })
});

export function parseSmart(data: unknown, slug: string): FoundJob[] {
    const { content } = z.object({ content: z.unknown() }).parse(data);
    return valid(smartJob, content).map(found => ({
        external_id: found.id,
        url: `https://jobs.smartrecruiters.com/${slug}/${found.id}`,
        title: found.name.trim(),
        company: found.company?.name?.trim() || slug,
        location: [
            found.location?.remote && 'Remote',
            found.location?.hybrid && 'Hybrid',
            found.location?.fullLocation
        ].filter(Boolean).join(', '),
        salary: '',
        description: '',
        posted_on: toDate(found.releasedDate)
    }));
}

export function fillSmart(data: unknown, job: FoundJob): FoundJob {
    const { typeOfEmployment, jobAd } = smartDetail.parse(data);
    const {
        jobDescription, qualifications, additionalInformation,
        companyDescription
    } = jobAd.sections;
    return {
        ...job,
        description: [
            typeOfEmployment?.label
                && `Employment: ${typeOfEmployment.label}`,
            ...[jobDescription, qualifications, additionalInformation,
                companyDescription].map(one => toText(one?.text ?? ''))
        ].filter(Boolean).join('\n\n').slice(0, 12_000)
    };
}

const api = (slug: string) =>
    `https://api.smartrecruiters.com/v1/companies/${slug}/postings`;

export const smartrecruiters: Board = {
    api: slug => `${api(slug)}?limit=100`,
    parse: parseSmart,
    detail: (slug, id) => `${api(slug)}/${id}`,
    fill: fillSmart
};
