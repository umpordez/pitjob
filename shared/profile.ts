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
}

export interface Profile extends ProfileInput {
    id: string;
    utc_created_on: string;
    utc_updated_on: string;
}

/** What the AI gets out of a resume. */
export type ProfileGuess = Pick<
    ProfileInput,
    | 'name' | 'headline' | 'location' | 'titles' | 'skills' | 'terms'
    | 'wants' | 'avoid'
>;
