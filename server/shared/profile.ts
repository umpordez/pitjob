import type { AnswerInput } from './answers.js';
import type { Region } from './facts.js';

export interface ProfileInput {
    name: string;
    headline: string;
    location: string;
    resume: string;
    wants: string;
    avoid: string;
    voice: string;
    video: string;
    titles: string[];
    skills: string[];
    terms: string[];
    cases: Case[];
}

export interface Case {
    area: string;
    title: string;
    text: string;
}

export interface Profile extends ProfileInput {
    id: string;
    utc_created_on: string;
    utc_updated_on: string;
    known: Known;
}

export type ProfileGuess = Pick<
    ProfileInput,
    | 'name' | 'headline' | 'location' | 'titles' | 'skills' | 'terms'
    | 'wants' | 'avoid' | 'cases'
> & {
    answers: AnswerInput[];
};

export interface Known {
    skills: string[];
    areas: string[];
    titles: string[];
    regions: Region[];
    country: string;
    avoid: string[];
    remote: boolean;
}
