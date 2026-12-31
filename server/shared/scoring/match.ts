import { wordsOf } from '../parser/clean.js';
import { PlainText } from '../parser/phrases.js';
import { countriesIn } from '../parser/country.js';
import { skillsIn, type Facts, type Region } from '../parser/facts.js';
import { ON_SITE, OPEN_PLACE, REMOTE } from '../parser/words/places.js';
import { WORDS_WITHOUT_ROLE } from '../parser/words/roles.js';

export interface Known {
    skills: string[];
    areas: string[];
    titles: string[];
    regions: Region[];
    country: string;
    avoid: string[];
    remote: boolean;
}

export type Matchable =
    Pick<Facts, 'skills' | 'areas' | 'regions' | 'seniority'>
    & { title: string; location: string };

export const MATCH_POINTS = {
    stack: 45, title: 20, reach: 20, area: 10, level: 5
};

export type MatchPart = keyof typeof MATCH_POINTS;

export const MATCH_PENALTIES = { avoidedStack: 35, onSite: 35 };

export type MatchPenalty = keyof typeof MATCH_PENALTIES;

const ENOUGH_SKILLS = 3;
const UNSAID_STACK = 0.4;

export function stackShare(asked: string[], known: string[]): number {
    const had = asked.filter(skill => known.includes(skill)).length;
    if (asked.length >= ENOUGH_SKILLS) {
        return had / asked.length * Math.min(1, had / ENOUGH_SKILLS);
    }
    const unsaid = ENOUGH_SKILLS - asked.length;
    return (had + unsaid * UNSAID_STACK) / ENOUGH_SKILLS;
}

const roleWords = (title: string): string[] => wordsOf(
    title.toLowerCase().replaceAll('fullstack', 'full stack')
        .replaceAll('full-stack', 'full stack')
        .replaceAll('node js', 'node.js').replaceAll('nodejs', 'node.js')
).filter(word => word.length > 2 && !WORDS_WITHOUT_ROLE.has(word));

function sharedWords(wanted: string[], title: string[]): number {
    const shared = wanted.filter(word => title.includes(word)).length;
    return wanted.length ? shared / wanted.length : 0;
}

export function titleShare(title: string, wanted: string[]): number {
    const words = roleWords(title);
    return Math.max(
        0, ...wanted.map(one => sharedWords(roleWords(one), words))
    );
}

const REACH = {
    theirs: 1, unsaid: 0.5, neighbor: 0.25, otherRegion: 0, elsewhere: -0.5
};

const NEIGHBORS: Partial<Record<Region, string[]>> = {
    latam: [
        'AR', 'BO', 'BR', 'CL', 'CO', 'CR', 'CU', 'DO', 'EC', 'GT', 'HN',
        'MX', 'NI', 'PA', 'PE', 'PY', 'SV', 'UY', 'VE'
    ],
    europe: [
        'AT', 'BE', 'BG', 'CH', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI',
        'FR', 'GB', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT',
        'NL', 'NO', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK', 'UA'
    ]
};

const isNeighbor = (country: string, regions: Region[]): boolean =>
    regions.some(region => NEIGHBORS[region]?.includes(country));

export function reachShare(
    { regions, location }: Pick<Matchable, 'regions' | 'location'>,
    { regions: theirs, country }: Pick<Known, 'regions' | 'country'>
): number {
    if (regions.some(region => theirs.includes(region))) {
        return REACH.theirs;
    }
    const isOpen = !country || OPEN_PLACE.areIn(new PlainText(location));
    const countries = isOpen ? [] : countriesIn(location);
    if (!countries.length) {
        return regions.length ? REACH.otherRegion : REACH.unsaid;
    }
    if (countries.includes(country)) {
        return REACH.theirs;
    }
    return countries.some(one => isNeighbor(one, theirs))
        ? REACH.neighbor
        : REACH.elsewhere;
}

export function areaShare(asked: string[], known: string[]): number {
    if (!asked.length) {
        return 0.5;
    }
    return asked.some(area => known.includes(area)) ? 1 : 0;
}

const LEVELS: Partial<Record<Facts['seniority'], number>> = {
    junior: 0, mid: 0.5
};

export const levelShare = (seniority: Facts['seniority']): number =>
    LEVELS[seniority] ?? 1;

const BACKENDS = [
    'Node.js', 'NestJS', 'Express', 'Python', 'Django', 'Ruby on Rails',
    'Go', 'Java', 'Kotlin', 'C#/.NET', 'PHP', 'Laravel', 'Rust', 'Elixir',
    'Scala', 'C++'
];

function isAvoided(
    skills: string[], { avoid, skills: known }: Known
): boolean {
    const isAlternative = (skill: string) =>
        BACKENDS.includes(skill) && known.includes(skill);
    return skills.some(skill => avoid.includes(skill))
        && !skills.some(isAlternative);
}

function isOnSite(location: string): boolean {
    const text = new PlainText(location);
    return ON_SITE.areIn(text) && !REMOTE.areIn(text);
}

export interface Match {
    shares: Record<MatchPart, number>;
    penalties: MatchPenalty[];
}

export function readMatch(job: Matchable, known: Known): Match {
    const penalties: Record<MatchPenalty, boolean> = {
        avoidedStack: isAvoided(skillsIn(job.title), known)
            || isAvoided(job.skills, known),
        onSite: known.remote && isOnSite(job.location)
    };
    return {
        shares: {
            stack: stackShare(job.skills, known.skills),
            title: titleShare(job.title, known.titles),
            reach: reachShare(job, known),
            area: areaShare(job.areas, known.areas),
            level: levelShare(job.seniority)
        },
        penalties: (Object.keys(penalties) as MatchPenalty[])
            .filter(name => penalties[name])
    };
}

const PARTS = Object.keys(MATCH_POINTS) as MatchPart[];

export function matchOf(job: Matchable, known: Known): number {
    const { shares, penalties } = readMatch(job, known);
    const earned = PARTS.reduce(
        (sum, part) => sum + shares[part] * MATCH_POINTS[part], 0
    );
    const lost = penalties.reduce(
        (sum, name) => sum + MATCH_PENALTIES[name], 0
    );
    return Math.max(0, Math.round(earned - lost));
}
