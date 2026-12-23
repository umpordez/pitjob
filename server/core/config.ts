import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';

const config = z.object({
    db: z.string().optional(),
    tunnel: z.object({
        via: z.string().optional(),
        url: z.string().optional(),
        openai: z.object({
            tunnel: z.string(), key: z.string(), write: z.boolean()
        }).optional()
    }).optional()
});

export type Config = z.infer<typeof config>;

export function fileFor(name: string): string {
    const home = process.env.XDG_CONFIG_HOME
        || (process.platform === 'win32' && process.env.APPDATA)
        || path.join(os.homedir(), '.config');
    const folder = path.join(home, 'pitjob');
    fs.mkdirSync(folder, { recursive: true });
    return path.join(folder, name);
}

const file = () => fileFor('config.json');

export function readConfig(): Config {
    if (!fs.existsSync(file())) {
        return {};
    }
    try {
        return config.parse(JSON.parse(fs.readFileSync(file(), 'utf8')));
    } catch (err) {
        throw new Error(`${file()} cannot be read. Fix it or delete it.`, {
            cause: err
        });
    }
}

export function saveConfig(changes: Config): string {
    const next = { ...readConfig(), ...changes };
    fs.writeFileSync(file(), `${JSON.stringify(next, null, 4)}\n`, {
        mode: 0o600
    });
    fs.chmodSync(file(), 0o600);
    return file();
}
