import type { Knex } from 'knex';
import type { Profile, ProfileInput } from '../../shared/profile.js';

const LISTS = ['titles', 'skills', 'terms'] as const;

/** The one row of `profile`. */
export class ProfileModel {
    constructor(private readonly db: Knex) {}

    async get(): Promise<Profile> {
        const row = await this.db<Profile>('profile').first();
        if (row) {
            return row;
        }
        const [created] = await this.db<Profile>('profile')
            .insert({}).returning('*');
        return created;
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
        return row;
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
