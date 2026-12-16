import fs from 'node:fs';
import path from 'node:path';
import { ROOT, VERSION } from './root.js';

/** When the newest file of a folder changed. */
function newest(folder: string): number {
    return Math.max(0, ...fs.readdirSync(folder, { withFileTypes: true })
        .map(entry => {
            const file = path.join(folder, entry.name);
            return entry.isDirectory()
                ? newest(file)
                : fs.statSync(file).mtimeMs;
        }));
}

/**
 * Which code this is: two processes with the same one were started from
 * the same files. The version alone does not change while coding.
 */
export function currentBuild(): string {
    // server/ as written, or dist/server once compiled.
    const server = path.join(import.meta.dirname, '..');
    const shared = path.join(server, '../shared');
    const at = Math.max(
        newest(server), newest(shared), newest(path.join(ROOT, 'migrations'))
    );
    return `${VERSION}-${Math.round(at)}`;
}
