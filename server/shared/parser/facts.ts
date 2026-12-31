import { PlainText, type Phrases } from './phrases.js';
import { AREAS } from './words/areas.js';
import {
    AGENCY_WORDS, CONTRACTOR, EMPLOYEE, isAgencyName
} from './words/hiring.js';
import { REGION_WORDS } from './words/places.js';
import { SENIORITY_WORDS } from './words/roles.js';
import { SKILLS } from './words/skills.js';

export const SENIORITIES = [
    'junior', 'mid', 'senior', 'staff', 'lead'
] as const;

export type Seniority = typeof SENIORITIES[number];

export const CONTRACTS = ['contractor', 'employee'] as const;

export type Contract = typeof CONTRACTS[number];

export const HIRERS = ['company', 'agency'] as const;

export type Hirer = typeof HIRERS[number];

export const REGIONS = [
    'brazil', 'latam', 'americas', 'worldwide', 'us', 'canada', 'europe',
    'asia'
] as const;

export type Region = typeof REGIONS[number];

export interface Facts {
    skills: string[];
    areas: string[];
    regions: Region[];
    seniority: Seniority | '';
    contract: Contract | '';
    hirer: Hirer | '';
}

const MAX_SKILLS = 10;
const SQL_DATABASES = ['MySQL', 'SQL Server'];

const MAX_AREAS = 5;
const ABOUT_CHARS = 1500;

function labelsIn<T extends string>(
    text: PlainText, table: [T, Phrases][]
): T[] {
    return table.filter(([, words]) => words.areIn(text))
        .map(([label]) => label);
}

export const skillsIn = (text: string): string[] =>
    labelsIn(new PlainText(text), SKILLS);

export const skillsNamed = (names: string[]): string[] =>
    skillsIn(names.map(name => `${name},`).join(' '));

export const areasIn = (text: string): string[] =>
    labelsIn(new PlainText(text), AREAS);

export const AREA_NAMES = AREAS.map(([label]) => label);

const REGIONS_IN_TEXT: Region[] = ['brazil', 'latam'];

function contractOf(text: PlainText): Contract | '' {
    if (CONTRACTOR.areIn(text)) {
        return 'contractor';
    }
    return EMPLOYEE.areIn(text) ? 'employee' : '';
}

export interface Readable {
    title: string;
    company: string;
    location: string;
    description: string;
}

function regionsOf(place: PlainText, text: PlainText): Region[] {
    const inText = labelsIn(text, REGION_WORDS)
        .filter(region => REGIONS_IN_TEXT.includes(region));
    const inPlace = labelsIn(place, REGION_WORDS);
    return REGIONS.filter(region =>
        inPlace.includes(region) || inText.includes(region));
}

const withoutPlainSql = (skills: string[]): string[] =>
    skills.some(skill => SQL_DATABASES.includes(skill))
        ? skills.filter(skill => skill !== 'SQL')
        : skills;

export function readFacts(job: Readable): Facts {
    const whole = `${job.title}\n${job.description}`;
    const text = new PlainText(whole);
    const title = new PlainText(job.title);
    const place = new PlainText(`${job.title} ${job.location}`);
    const isAgency = isAgencyName(job.company)
        || AGENCY_WORDS.areIn(new PlainText(job.description));
    const skills = new Set([
        ...labelsIn(title, SKILLS), ...labelsIn(text, SKILLS)
    ]);
    return {
        skills: withoutPlainSql([...skills]).slice(0, MAX_SKILLS),
        areas: areasIn(whole.slice(0, ABOUT_CHARS)).slice(0, MAX_AREAS),
        regions: regionsOf(place, text),
        seniority: labelsIn(title, SENIORITY_WORDS)[0] ?? '',
        contract: contractOf(text),
        hirer: isAgency ? 'agency' : ''
    };
}
