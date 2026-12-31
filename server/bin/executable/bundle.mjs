import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { constants, zstdCompressSync } from 'node:zlib';
import { run } from './run.mjs';

const START = `const { pathToFileURL } = require('node:url');
import(pathToFileURL(process.argv[1]).href).catch(err => {
    console.error(err);
    process.exit(1);
});
`;

function filesIn(folder) {
    return fs.readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => path.join(entry.parentPath, entry.name))
        .sort();
}

function describe(folder, file) {
    const { size, mode } = fs.statSync(file);
    const rel = path.relative(folder, file).split(path.sep).join('/');
    return [rel, size, mode & 0o777];
}

function compress(folder) {
    const files = filesIn(folder);
    const index = Buffer.from(
        JSON.stringify(files.map(file => describe(folder, file)))
    );
    const length = Buffer.alloc(4);
    length.writeUInt32LE(index.length);
    return zstdCompressSync(
        Buffer.concat([
            length, index, ...files.map(file => fs.readFileSync(file))
        ]),
        { params: { [constants.ZSTD_c_compressionLevel]: 19 } }
    );
}

export class Bundle {
    constructor(root, work) {
        this.root = root;
        this.work = work;
        this.about = JSON.parse(
            fs.readFileSync(path.join(root, 'package.json'), 'utf8')
        );
    }

    make() {
        const { name, version, bin } = this.about;
        const files = compress(this.install());
        const hash = createHash('sha256').update(files).digest('hex');
        return {
            files: this.save('files', files),
            'about.json': this.save('about.json', JSON.stringify({
                name,
                id: `${version}-${hash.slice(0, 8)}`,
                entry: path.posix.join('node_modules', name, bin[name])
            }))
        };
    }

    install() {
        const { name, version } = this.about;
        const app = path.join(this.work, 'app');
        fs.mkdirSync(app);
        fs.writeFileSync(path.join(app, 'package.json'), '{"private":true}');
        run('npm', ['pack', '--pack-destination', this.work], {
            cwd: this.root
        });
        run('npm', [
            'install', '--omit=dev', '--no-audit', '--no-fund',
            '--no-bin-links', path.join(this.work, `${name}-${version}.tgz`)
        ], { cwd: app });
        fs.writeFileSync(path.join(app, 'start.cjs'), START);
        return app;
    }

    save(name, content) {
        const file = path.join(this.work, name);
        fs.writeFileSync(file, content);
        return file;
    }
}
