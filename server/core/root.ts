import fs from 'node:fs';
import path from 'node:path';

let root = import.meta.dirname;
while (!fs.existsSync(path.join(root, 'package.json'))) {
    root = path.dirname(root);
}

export const ROOT = root;

export const VERSION: string = JSON.parse(
    fs.readFileSync(path.join(root, 'package.json'), 'utf8')
).version;
