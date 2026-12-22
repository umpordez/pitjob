import fs from 'node:fs';
import path from 'node:path';
import { ROOT, VERSION } from './root.js';

function newest(folder: string): number {
    return Math.max(0, ...fs.readdirSync(folder, { withFileTypes: true })
        .map(entry => {
            const file = path.join(folder, entry.name);
            return entry.isDirectory()
                ? newest(file)
                : fs.statSync(file).mtimeMs;
        }));
}

export function currentBuild(): string {
    const server = path.join(import.meta.dirname, '..');
    const shared = path.join(server, '../shared');
    const at = Math.max(
        newest(server), newest(shared), newest(path.join(ROOT, 'migrations'))
    );
    return `${VERSION}-${Math.round(at)}`;
}
