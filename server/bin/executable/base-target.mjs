import fs from 'node:fs';
import path from 'node:path';
import { run } from './run.mjs';

const LAUNCHER = path.join(import.meta.dirname, '../launcher.cjs');

export class Target {
    constructor(name, system) {
        this.name = name;
        this.system = system;
    }

    programOf(name) {
        return name;
    }

    archiveOf(name) {
        return `${name}-${this.name}.tar.gz`;
    }

    async getNode(release, folder) {
        const name = release.nameFor(this.system);
        const saved = path.join(folder, 'node.tar.gz');
        fs.writeFileSync(saved, await release.download(`${name}.tar.gz`));
        run('tar', ['-xzf', saved, '-C', folder, `${name}/bin/node`]);
        return path.join(folder, name, 'bin/node');
    }

    sign() {}

    compress(archive, file) {
        run('tar', [
            '-czf', archive, '-C', path.dirname(file), path.basename(file)
        ]);
    }

    build({ name, node, assets, folder, out }) {
        const file = path.join(folder, this.programOf(name));
        const config = path.join(folder, 'sea.json');
        fs.writeFileSync(config, JSON.stringify({
            main: LAUNCHER,
            executable: node,
            output: file,
            disableExperimentalSEAWarning: true,
            assets
        }));
        run(process.execPath, ['--build-sea', config]);
        this.sign(file);
        fs.chmodSync(file, 0o755);
        const archive = path.join(out, this.archiveOf(name));
        this.compress(archive, file);
        return archive;
    }
}
