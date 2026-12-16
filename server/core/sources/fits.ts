import type { Profile } from '../../../shared/profile.js';
import type { FoundJob } from './types.js';

const MAX_AGE_DAYS = 45;

// A title with one of these is worth a look when the job also names a
// skill of the profile.
const GENERIC = [
    'engineer', 'developer', 'programmer', 'desenvolvedor',
    'desenvolvedora', 'engenheiro', 'engenheira', 'dev'
];

// Too common in titles to tell jobs apart: "Senior Sales Executive"
// is not a match for "Senior Software Engineer".
const NOISE = new Set([
    'senior', 'sr', 'junior', 'jr', 'mid', 'staff', 'principal', 'lead',
    'head', 'remote', 'the', 'and', 'of', 'for', 'with', 'in', 'at', 'de',
    'pleno', 'sênior', 'júnior', 'i', 'ii', 'iii'
]);

/** Whole word, so "go" is not in "Django" and "c#" still works. */
function has(text: string, word: string): boolean {
    const escaped = word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9+#])${escaped}($|[^a-z0-9+#])`)
        .test(text.toLowerCase());
}

/** "Senior Software Engineer" → every word but "senior" is in the title. */
function hasTitle(title: string, wanted: string): boolean {
    const words = wanted.toLowerCase().split(/[^a-z0-9+#.à-ú]+/)
        .filter(word => word && !NOISE.has(word));
    return words.length > 0 && words.every(word => has(title, word));
}

/** Job sites keep old ads around; those are likely filled. */
export function isRecent(postedOn: string | null): boolean {
    if (!postedOn) {
        return true;
    }
    const age = Date.now() - new Date(postedOn).getTime();
    return age <= MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
}

// A wanted title in the title, a skill in the title, each other skill
// or search word in the text.
const TITLE_POINTS = 3;
const SKILL_IN_TITLE_POINTS = 2;
const ENOUGH = 2;

/**
 * How much a job looks like the profile, without an AI: it decides
 * what is kept and what the AI reads first.
 */
export function relevance(
    job: Pick<FoundJob, 'title' | 'description'>, profile: Profile
): number {
    const { title, description } = job;
    const words = [...profile.skills, ...profile.terms];
    const inTitle = words.filter(word => has(title, word));
    const inText = words.filter(word =>
        !inTitle.includes(word) && has(description, word));
    const wanted = profile.titles.some(one => hasTitle(title, one));
    return (wanted ? TITLE_POINTS : 0)
        + inTitle.length * SKILL_IN_TITLE_POINTS
        + inText.length;
}

/**
 * The cheap filter before the AI reads a job: recent, and the title
 * is one this person looks for, or names a skill of theirs, or is a job
 * of the trade whose text names two. One is not enough: every posting
 * for an engineer says "AWS" somewhere.
 */
export function fits(
    job: FoundJob, profile: Profile, anyAge = false
): boolean {
    if (!anyAge && !isRecent(job.posted_on)) {
        return false;
    }
    const { title } = job;
    if (
        profile.titles.some(wanted => hasTitle(title, wanted))
        || profile.skills.some(skill => has(title, skill))
    ) {
        return true;
    }
    return GENERIC.some(word => has(title, word))
        && relevance(job, profile) >= ENOUGH;
}

/**
 * What to type in the search box of a site: the titles first, then
 * the main skills.
 */
export function queries(profile: Profile, limit = 4): string[] {
    const all = [...profile.titles.slice(0, 2), ...profile.skills]
        .map(query => query.trim().toLowerCase())
        .filter(Boolean);
    return [...new Set(all)].slice(0, limit);
}
