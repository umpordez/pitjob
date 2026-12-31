import type { Knex } from 'knex';
import { z } from 'zod';
import { countryCode } from '#core/parser/country.js';
import type { Region } from '#shared/facts.js';
import { areasIn, skillsIn, skillsNamed } from '#core/parser/facts.js';
import { linkTo } from '#shared/parser/links.js';
import type { Known } from '#shared/profile.js';
import {
    ASIA, BRAZIL, CANADA, EUROPE, LATIN_AMERICA, REMOTE, UNITED_STATES
} from '#core/parser/words/places.js';
import { PlainText, type Phrases } from '#shared/parser/phrases.js';
import type { Profile, ProfileInput } from '#shared/profile.js';
import { first } from '../util.js';

const LISTS = ['titles', 'skills', 'terms', 'cases'] as const;

type Stored = Omit<Profile, 'known'>;

const words = z.array(z.string().trim().min(1).max(80)).max(40)
    .transform(list => [...new Set(list)]);

export const profileInput = z.object({
    name: z.string().trim().max(200),
    headline: z.string().trim().max(200),
    location: z.string().trim().max(200),
    resume: z.string().max(60_000),
    wants: z.string().max(5000),
    avoid: z.string().max(5000),
    voice: z.string().max(5000),
    video: z.string().trim().max(500)
        .refine(url => !url || !!linkTo(url), 'Not a web address'),
    titles: words,
    skills: words,
    terms: words,
    cases: z.array(z.object({
        area: z.string().trim().max(60),
        title: z.string().trim().min(1).max(200),
        text: z.string().trim().max(3000)
    })).max(60)
});

const HOME: [Phrases, Region[]][] = [
    [BRAZIL, ['brazil', 'latam', 'americas']],
    [LATIN_AMERICA, ['latam', 'americas']],
    [UNITED_STATES, ['us', 'americas']],
    [CANADA, ['canada', 'americas']],
    [EUROPE, ['europe']],
    [ASIA, ['asia']]
];

function knownOf(profile: Stored): Known {
    const cases = profile.cases.map(one => `${one.title}\n${one.text}`);
    const skills = [...new Set([
        ...skillsNamed(profile.skills), ...skillsIn(cases.join('\n'))
    ])];
    const text = [profile.resume, ...cases].join('\n');
    const location = new PlainText(profile.location);
    const home = HOME.find(([places]) => places.areIn(location));
    return {
        skills,
        areas: [...new Set([
            ...profile.cases.map(one => one.area).filter(Boolean),
            ...areasIn(text)
        ])],
        titles: profile.titles,
        regions: [...home?.[1] ?? [], 'worldwide'],
        country: countryCode(profile.location),
        avoid: skillsIn(profile.avoid).filter(one => !skills.includes(one)),
        remote: REMOTE.areIn(new PlainText(profile.wants))
    };
}

export class ProfileModel {
    constructor(private readonly db: Knex) {}

    async find(): Promise<Stored | undefined> {
        return this.db<Stored>('profile')
            .orderBy(['utc_created_on', 'id']).first();
    }

    async get(): Promise<Profile> {
        const row = await this.find() ?? first(
            await this.db<Stored>('profile').insert({}).returning('*')
        );
        return { ...row, known: knownOf(row) };
    }

    async update(changes: Partial<ProfileInput>): Promise<Profile> {
        const { id } = await this.get();
        const lists = Object.fromEntries(LISTS
            .filter(key => changes[key])
            .map(key => [key, JSON.stringify(changes[key])]));
        const [row] = await this.db('profile').where({ id }).update({
            ...changes, ...lists, utc_updated_on: this.db.fn.now()
        }).returning('*');
        return { ...row, known: knownOf(row) };
    }
}

export function isFilled(profile: Stored): boolean {
    return !!(
        profile.resume.trim()
        || profile.titles.length
        || profile.skills.length
    );
}
