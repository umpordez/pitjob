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
    const folders = import.meta.filename.endsWith('.ts')
        ? ['apps', 'core', '../shared', 'migrations']
        : ['migrations'];
    const at = Math.max(
        fs.statSync(import.meta.filename).mtimeMs,
        ...folders.map(name => newest(path.join(ROOT, name)))
    );
    return `${VERSION}-${Math.round(at)}`;
}
