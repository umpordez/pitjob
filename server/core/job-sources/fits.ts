import type { Profile } from '#shared/profile.js';
import type { FoundJob } from './types.js';

const MAX_AGE_DAYS = 45;

const GENERIC_TITLES = [
    'engineer', 'developer', 'programmer', 'desenvolvedor',
    'desenvolvedora', 'engenheiro', 'engenheira', 'dev', 'programador',
    'programadora', 'desarrollador', 'desarrolladora', 'ingeniero',
    'ingeniera', 'fullstack', 'full stack', 'full-stack', 'tech lead'
];

const IGNORED_WORDS = new Set([
    'senior', 'sr', 'junior', 'jr', 'mid', 'staff', 'principal', 'lead',
    'head', 'remote', 'the', 'and', 'of', 'for', 'with', 'in', 'at', 'de',
    'pleno', 'sênior', 'júnior', 'i', 'ii', 'iii'
]);

function has(text: string, word: string): boolean {
    const escaped = word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9+#])${escaped}($|[^a-z0-9+#])`)
        .test(text.toLowerCase());
}

function hasTitle(title: string, wanted: string): boolean {
    const words = wanted.toLowerCase().split(/[^a-z0-9+#.à-ú]+/)
        .filter(word => word && !IGNORED_WORDS.has(word));
    return words.length > 0 && words.every(word => has(title, word));
}

export function isRecent(postedOn: string | null): boolean {
    if (!postedOn) {
        return true;
    }
    const age = Date.now() - new Date(postedOn).getTime();
    return age <= MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
}

export function livesInBrazil(profile: Pick<Profile, 'location'>): boolean {
    return /bra[sz]il/i.test(profile.location);
}

const TITLE_POINTS = 3;
const SKILL_IN_TITLE_POINTS = 2;
const MIN_RELEVANCE = 2;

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

export function mayFit(title: string, profile: Profile): boolean {
    return profile.titles.some(wanted => hasTitle(title, wanted))
        || [...profile.skills, ...GENERIC_TITLES]
            .some(word => has(title, word));
}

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
    return GENERIC_TITLES.some(word => has(title, word))
        && relevance(job, profile) >= MIN_RELEVANCE;
}

export function queries(profile: Profile, limit = 4): string[] {
    const all = [...profile.titles.slice(0, 2), ...profile.skills]
        .map(query => query.trim().toLowerCase())
        .filter(Boolean);
    return [...new Set(all)].slice(0, limit);
}
