import fs from 'node:fs';
import path from 'node:path';
import { isSea } from 'node:sea';

let root = import.meta.dirname;
while (!fs.existsSync(path.join(root, 'package.json'))) {
    root = path.dirname(root);
}

export const ROOT = path.join(root, 'server');

export const SCRIPT = isSea() ? [] : process.argv.slice(1, 2);

export const HOW_TO_UPDATE = isSea()
    ? 'Download it at https://github.com/umpordez/pitjob/releases/latest'
    : 'Update: npx pitjob@latest, or npm install -g pitjob';

export const VERSION: string = JSON.parse(
    fs.readFileSync(path.join(root, 'package.json'), 'utf8')
).version;
