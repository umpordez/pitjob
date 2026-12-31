import type { z } from 'zod';
import type { Answer } from '../../shared/answers.js';
import type { About, Interview } from '../../shared/company.js';
import type { Job } from '../../shared/jobs.js';
import { LANGUAGES, type Locale } from '../../shared/locales.js';
import type { Profile } from '../../shared/profile.js';
import type { Question } from '../ai/index.js';
import type { Values } from './fill.js';

export type Asks<S extends z.ZodType> = Question<z.infer<S>>;

export const today = (): string => new Date().toISOString().slice(0, 10);

export const languageOf = (locale: Locale): string =>
    LANGUAGES[locale].inEnglish;

export const nameOf = ({ title, company }: Job): string =>
    company ? `${title}, ${company}` : title;

export function sealed(text: string): string {
    return text.replace(/<(?=\/?[a-z_]+[\s>])/gi, '‹');
}

export const listOf = (items: string[]): string =>
    items.map(one => `- ${one}`).join('\n');

export const factsOf = (facts: [name: string, value: string][]): string =>
    facts.filter(([, value]) => value)
        .map(([name, value]) => `${name}: ${value}`).join('\n');

export function profileValues(profile: Profile, forDraft = false): Values {
    return {
        facts: factsOf([
            ['Name', profile.name],
            ['Headline', profile.headline],
            ['Lives in', profile.location],
            ['Looking for', profile.titles.join(', ')],
            ['Skills', profile.skills.join(', ')],
            ...forDraft ? [
                ['Video introducing themselves', profile.video]
            ] satisfies [string, string][] : [
                ['What a good job looks like', profile.wants],
                ['What rules a job out', profile.avoid]
            ] satisfies [string, string][]
        ]),
        resume: profile.resume,
        cases: listOf(profile.cases.map(one =>
            `[${one.area || 'General'}] ${one.title}: ${one.text}`))
    };
}

export function postingText(job: Job, maxChars: number): string {
    return sealed([
        `Title: ${job.title}`,
        `Posted by: ${job.company || 'not stated'}`,
        ...job.client ? [`The work is for: ${job.client.name}`] : [],
        `Location: ${job.location || 'not stated'}`,
        `Salary: ${job.salary || 'not stated'}`,
        `Found on: ${job.source}`,
        `Link: ${job.url}`,
        '',
        job.description.slice(0, maxChars)
    ].join('\n'));
}

export function companyText(about: About | null): string {
    if (!about) {
        return '';
    }
    const { what, size, money, base, hiring } = about;
    return factsOf(Object.entries({ what, size, money, base, hiring }));
}

export const answersText = (answers: Answer[]): string =>
    answers.map(({ question, answer }) => `Q: ${question}\nA: ${answer}`)
        .join('\n\n');

export function asksValues(job: Job): Values {
    return {
        areas: job.areas.join(', '),
        have: listOf(job.requirements.filter(one => one.has !== 'no')
            .map(one => one.text)),
        how_to_apply: job.how_to_apply
    };
}

export function interviewValues(
    profile: Profile, job: Job, answers: Answer[], about: About | null,
    interview: Interview | null, locale: Locale
): Values {
    return {
        ...profileValues(profile, true),
        ...asksValues(job),
        answers: answersText(answers),
        posting: postingText(job, 10_000),
        company: companyText(about),
        gaps: listOf([
            ...job.requirements.filter(one => one.has !== 'yes')
                .map(one => `${one.text} (${one.has})`),
            ...job.blockers
        ]),
        interview: interview ? sealed(interview.steps) : '',
        language: languageOf(locale)
    };
}
