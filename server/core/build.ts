import fs from 'node:fs';
import path from 'node:path';
import { ROOT, VERSION } from './root.js';

function newest(folder: string): number {
    return Math.max(0, ...fs.readdirSync(folder, { withFileTypes: true })
        .filter(entry => !entry.name.endsWith('.txt'))
        .map(entry => {
            const file = path.join(folder, entry.name);
            return entry.isDirectory()
                ? newest(file)
                : fs.statSync(file).mtimeMs;
        }));
}

export function currentBuild(): string {
    const code = path.join(import.meta.dirname, '..');
    const at = Math.max(
        ...['apps', 'core', 'shared'].map(name => newest(path.join(code, name))),
        newest(path.join(ROOT, 'migrations'))
    );
    return `${VERSION}-${Math.round(at)}`;
}
