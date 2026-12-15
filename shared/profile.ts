import type { AnswerInput } from './answers.js';
import type { Known } from './facts.js';

/** Who is looking and for what. The AI reads all of it. */
export interface ProfileInput {
    name: string;
    /** "Senior Software Engineer" */
    headline: string;
    /** "Brazil, UTC-3" */
    location: string;
    /** The resume as text. */
    resume: string;
    /** What a good job looks like: pay, contract, remote, stack. */
    wants: string;
    /** What rules a job out. */
    avoid: string;
    /** How this person writes, for cover letters and answers. */
    voice: string;
    /** Job titles to look for. */
    titles: string[];
    skills: string[];
    /** Extra words for the searches: "latam", "contractor"… */
    terms: string[];
    /** Things they have done, for the letters to pick from. */
    cases: Case[];
}

/**
 * One thing done, told the way it would be in an interview: what it
 * was, with what, and what came of it.
 */
export interface Case {
    /** "Payments", "Mobile": the areas of shared/facts.ts, or any other. */
    area: string;
    /** "Card payments for car dealerships" */
    title: string;
    text: string;
}

export interface Profile extends ProfileInput {
    id: string;
    utc_created_on: string;
    utc_updated_on: string;
    /** Skills and areas found in all of the above, as jobs name them. */
    known: Known;
}

/** What the AI gets out of a resume. */
export type ProfileGuess = Pick<
    ProfileInput,
    | 'name' | 'headline' | 'location' | 'titles' | 'skills' | 'terms'
    | 'wants' | 'avoid' | 'cases'
> & {
    /** What forms ask and the resume already answers. */
    answers: AnswerInput[];
};
