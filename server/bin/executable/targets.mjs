import fs from 'node:fs';
import path from 'node:path';
import { Target } from './base-target.mjs';
import { run } from './run.mjs';

class MacTarget extends Target {
    sign(file) {
        const [command, ...args] = process.platform === 'darwin'
            ? ['codesign', '--force', '--sign', '-']
            : ['rcodesign', 'sign'];
        run(command, [...args, file]);
    }
}

class WindowsTarget extends Target {
    programOf(name) {
        return `${name}.exe`;
    }

    archiveOf(name) {
        return `${name}-${this.name}.zip`;
    }

    async getNode(release, folder) {
        const saved = path.join(folder, 'node.exe');
        fs.writeFileSync(
            saved, await release.download(`${this.system}/node.exe`)
        );
        return saved;
    }

    compress(archive, file) {
        fs.rmSync(archive, { force: true });
        run('zip', ['-qj', archive, file]);
    }
}

const TARGETS = [
    new MacTarget('macos-arm64', 'darwin-arm64'),
    new MacTarget('macos-x64', 'darwin-x64'),
    new Target('linux-x64', 'linux-x64'),
    new Target('linux-arm64', 'linux-arm64'),
    new WindowsTarget('windows-x64', 'win-x64')
];

const NAMES = TARGETS.map(({ name }) => name);

export function targetsFor(asked) {
    const unknown = asked.filter(name => !NAMES.includes(name));
    if (unknown.length) {
        throw new Error(`No target ${unknown.join()}. There are ${NAMES.join()}`);
    }
    return TARGETS.filter(({ name }) => !asked.length || asked.includes(name));
}
