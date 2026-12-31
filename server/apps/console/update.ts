import fs from 'node:fs';
import { z } from 'zod';
import { fileFor } from '#core/system/config.js';
import { env } from '#core/system/env.js';
import { HOW_TO_UPDATE, VERSION } from '#core/system/root.js';

const REGISTRY = 'https://registry.npmjs.org/pitjob/latest';
const CHECK_EVERY = 24 * 60 * 60 * 1000;

const cache = z.object({ latest: z.string(), checked: z.number() });
const answer = z.object({ version: z.string() });

export function isNewer(one: string, than: string): boolean {
    const [a = [], b = []] = [one, than].map(version => version.split('.').map(Number));
    if ([...a, ...b].some(Number.isNaN)) {
        return false;
    }
    for (let at = 0; at < 3; at++) {
        if ((a[at] ?? 0) !== (b[at] ?? 0)) {
            return (a[at] ?? 0) > (b[at] ?? 0);
        }
    }
    return false;
}

export async function latestVersion(): Promise<string | null> {
    try {
        const response = await fetch(REGISTRY, {
            signal: AbortSignal.timeout(3000)
        });
        return answer.parse(await response.json()).version;
    } catch (err) {
        if (env.debug) {
            console.error('[update] npm did not answer', err);
        }
        return null;
    }
}

export function updateNotice(): string | null {
    if (env.noUpdateCheck || !process.stdout.isTTY) {
        return null;
    }
    const file = fileFor('update.json');
    let known = { latest: VERSION, checked: 0 };
    try {
        if (fs.existsSync(file)) {
            known = cache.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
        }
    } catch (err) {
        if (env.debug) {
            console.error('[update] cache ignored', err);
        }
    }
    if (Date.now() - known.checked > CHECK_EVERY) {
        void latestVersion().then(latest => {
            fs.writeFileSync(file, JSON.stringify({
                latest: latest ?? known.latest, checked: Date.now()
            }));
        }).catch(err => console.error('[update] not saved', err));
    }
    return isNewer(known.latest, VERSION)
        ? `pitjob ${known.latest} is out, this is ${VERSION}. `
            + HOW_TO_UPDATE
        : null;
}
