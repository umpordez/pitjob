import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Bundle } from './executable/bundle.mjs';
import { NodeRelease } from './executable/node-release.mjs';
import { targetsFor } from './executable/targets.mjs';

const root = path.join(import.meta.dirname, '../..');
const out = path.join(root, 'executables');

async function getNode(target, release, work) {
    const folder = path.join(work, target.name);
    fs.mkdirSync(folder);
    return { target, folder, node: await target.getNode(release, folder) };
}

async function buildAll(targets, work) {
    const release = await NodeRelease.open();
    const bundle = new Bundle(root, work);
    const { name } = bundle.about;
    const assets = bundle.make();
    const ready = await Promise.all(
        targets.map(target => getNode(target, release, work))
    );
    fs.mkdirSync(out, { recursive: true });
    for (const { target, folder, node } of ready) {
        console.log(target.build({ name, node, assets, folder, out }));
        fs.rmSync(folder, { recursive: true });
    }
}

const targets = targetsFor(process.argv.slice(2));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'executable-'));
try {
    await buildAll(targets, work);
} finally {
    fs.rmSync(work, { recursive: true });
}
