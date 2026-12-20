import type { Knex } from 'knex';
import {
    areasIn,
    skillsIn,
    type Known,
    type Region
} from '../../../shared/facts.js';
import type { Profile, ProfileInput } from '../../../shared/profile.js';

const LISTS = ['titles', 'skills', 'terms', 'cases'] as const;

type Stored = Omit<Profile, 'known'>;

// Where someone can be hired from, by what the profile says of where
// they live. A job open to the world is open to anyone.
const HOME: [RegExp, Region[]][] = [
    [/bra[sz]il/i, ['brazil', 'latam', 'americas']],
    [new RegExp('argentina|chile|colombia|m[eé]xico|per[uú]|uruguay'
        + '|paraguay|bolivia|ecuador|venezuela|costa rica|panam[aá]'
        + '|guatemala|latam|latin america', 'i'), ['latam', 'americas']],
    [/[Uu]nited [Ss]tates|\bUSA?\b/, ['us', 'americas']],
    [/canada/i, ['canada', 'americas']],
    [new RegExp('portugal|spain|espa[ñn]a|germany|france|italy|netherlands'
        + '|belgium|ireland|united kingdom|england|poland|romania|ukraine'
        + '|sweden|norway|denmark|finland|austria|switzerland|czech|greece'
        + '|hungary|europe|\\bUK\\b', 'i'), ['europe']],
    [new RegExp('india|pakistan|bangladesh|philippines|indonesia|vietnam'
        + '|malaysia|singapore|thailand|japan|korea|\\basia\\b', 'i'),
    ['asia']]
];

/** What the profile knows, in the words the facts of a job use. */
export function knownOf(profile: Stored): Known {
    const cases = profile.cases.map(one => `${one.title}\n${one.text}`);
    // The skills they listed, not every word of the resume: it also
    // names what they only touched.
    const skills = skillsIn([...profile.skills, ...cases].join('\n'));
    const text = [profile.resume, ...cases].join('\n');
    const home = HOME.find(([pattern]) => pattern.test(profile.location));
    return {
        skills,
        areas: [...new Set([
            ...profile.cases.map(one => one.area).filter(Boolean),
            ...areasIn(text)
        ])],
        titles: profile.titles,
        regions: [...home?.[1] ?? [], 'worldwide'],
        avoid: skillsIn(profile.avoid).filter(one => !skills.includes(one)),
        remote: /remot/i.test(profile.wants)
    };
}

/** The one row of `profile`. */
export class ProfileModel {
    constructor(private readonly db: Knex) {}

    async get(): Promise<Profile> {
        // The oldest: two first requests at once can each create one.
        const row = await this.db<Stored>('profile')
            .orderBy(['utc_created_on', 'id']).first()
            ?? (await this.db<Stored>('profile').insert({}).returning('*'))[0];
        return { ...row, known: knownOf(row) };
    }

    async update(changes: Partial<ProfileInput>): Promise<Profile> {
        const { id } = await this.get();
        // pg would send an array as a PostgreSQL array, not as JSON.
        const lists = Object.fromEntries(LISTS
            .filter(key => changes[key])
            .map(key => [key, JSON.stringify(changes[key])]));
        const [row] = await this.db('profile').where({ id }).update({
            ...changes, ...lists, utc_updated_on: this.db.fn.now()
        }).returning('*');
        return { ...row, known: knownOf(row) };
    }
}

/** Enough is known to tell a good job from a bad one. */
export function isFilled(profile: Profile): boolean {
    return !!(
        profile.resume.trim()
        || profile.titles.length
        || profile.skills.length
    );
}
