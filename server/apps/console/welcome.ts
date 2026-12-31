import type { Knex } from 'knex';
import type { JobhunterClient } from '#core/jobhunter-client.js';
import { HuntModel } from '#core/models/hunts.js';
import { ProfileModel } from '#core/models/profile.js';
import { SettingsModel } from '#core/models/settings.js';
import { VERSION } from '#core/root.js';
import {
    aiCheck, checkLines, profileCheck, searchCheck, whereIs, type Check
} from './checks.js';
import { readStatus, statusLines } from './status.js';
import { bold, dim, paint } from './terminal.js';

export async function welcomeLines(
    db: Knex, jobhunter: JobhunterClient, address: string, url?: string
): Promise<string[]> {
    const profile = await new ProfileModel(db).get();
    const title = `  ${bold('pitjob')} ${dim(VERSION)}`;
    const link = paint('cyan', address);
    const [last] = await new HuntModel(db).list(1);

    if (profileCheck(profile).state === 'ok' && last) {
        return [
            '', `${title}  ${link}`, '',
            ...statusLines(await readStatus(db, jobhunter))
        ];
    }
    const steps: Check[] = [
        { name: 'Database', state: 'ok', text: whereIs(url) },
        await aiCheck(await new SettingsModel(db).get()),
        profileCheck(profile),
        last
            ? { ...searchCheck(last), name: 'First search' }
            : {
                name: 'First search', state: 'off',
                text: 'after the resume, about ten minutes'
            }
    ];
    return [
        '', title, '  Reads the job sites for you. Runs on this computer.',
        '', `  ${bold('Getting ready')}`,
        ...checkLines(steps.map(({ name, state, text }, at) => ({
            name: `${at + 1}  ${name}`, state, text
        }))), '',
        '  The rest is in the browser:',
        `  ${link}`
    ];
}
