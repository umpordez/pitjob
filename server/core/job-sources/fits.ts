import type { Profile } from '#shared/profile.js';
import { BRAZIL } from '#shared/parser/words/places.js';
import { ROLE_WORDS, WORDS_WITHOUT_ROLE } from '#shared/parser/words/roles.js';
import { wordsOf } from '#shared/parser/clean.js';
import { Phrases, PlainText } from '#shared/parser/phrases.js';
import type { FoundJob } from './types.js';

const MAX_AGE_DAYS = 45;

const saysAny = (text: PlainText, words: string[]): boolean =>
    new Phrases(words).areIn(text);

function hasTitle(title: PlainText, wanted: string): boolean {
    const words = wordsOf(wanted)
        .filter(word => !WORDS_WITHOUT_ROLE.has(word));
    return words.length > 0 && words.every(word => saysAny(title, [word]));
}

const hasAnyTitle = (title: PlainText, { titles }: Profile): boolean =>
    titles.some(wanted => hasTitle(title, wanted));

export function isRecent(postedOn: string | null): boolean {
    if (!postedOn) {
        return true;
    }
    const age = Date.now() - new Date(postedOn).getTime();
    return age <= MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
}

export function livesInBrazil(profile: Pick<Profile, 'location'>): boolean {
    return BRAZIL.areIn(new PlainText(profile.location));
}

export const firstPlaceOf = ({ location }: Pick<Profile, 'location'>): string =>
    (location.split(',')[0] ?? '').trim();

const TITLE_POINTS = 3;
const SKILL_IN_TITLE_POINTS = 2;
const MIN_RELEVANCE = 2;

export function relevance(
    job: Pick<FoundJob, 'title' | 'description'>, profile: Profile
): number {
    const title = new PlainText(job.title);
    const description = new PlainText(job.description);
    const words = [...profile.skills, ...profile.terms];
    const inTitle = words.filter(word => saysAny(title, [word]));
    const inText = words.filter(word =>
        !inTitle.includes(word) && saysAny(description, [word]));
    return (hasAnyTitle(title, profile) ? TITLE_POINTS : 0)
        + inTitle.length * SKILL_IN_TITLE_POINTS
        + inText.length;
}

export function mayFit(title: string, profile: Profile): boolean {
    const text = new PlainText(title);
    return hasAnyTitle(text, profile)
        || saysAny(text, [...profile.skills, ...ROLE_WORDS]);
}

export function fits(
    job: FoundJob, profile: Profile, anyAge = false
): boolean {
    if (!anyAge && !isRecent(job.posted_on)) {
        return false;
    }
    const title = new PlainText(job.title);
    if (hasAnyTitle(title, profile) || saysAny(title, profile.skills)) {
        return true;
    }
    return saysAny(title, ROLE_WORDS)
        && relevance(job, profile) >= MIN_RELEVANCE;
}

export function queries(profile: Profile, limit = 4): string[] {
    const all = [...profile.titles.slice(0, 2), ...profile.skills]
        .map(query => query.trim().toLowerCase())
        .filter(Boolean);
    return [...new Set(all)].slice(0, limit);
}
