import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { constants, zstdCompressSync } from 'node:zlib';

const START = `const { pathToFileURL } = require('node:url');
import(pathToFileURL(process.argv[1]).href).catch(err => {
    console.error(err);
    process.exit(1);
});
`;
const SYSTEMS = { darwin: 'macos', linux: 'linux', win32: 'windows' };
const isWindows = process.platform === 'win32';

const { values: { out }, positionals: [tarball] } = parseArgs({
    allowPositionals: true,
    options: { out: { type: 'string', default: 'executables' } }
});
if (!tarball) {
    console.error('Usage: node misc/executable/build.mjs <file of npm pack> '
        + '[--out <folder>]');
    process.exit(1);
}

function run(command, args, options) {
    execFileSync(command, args, { stdio: 'inherit', ...options });
}

function filesIn(folder) {
    return fs.readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => path.join(entry.parentPath, entry.name))
        .sort();
}

function pack(folder) {
    const files = filesIn(folder);
    const index = Buffer.from(JSON.stringify(files.map(file => {
        const { size, mode } = fs.statSync(file);
        const rel = path.relative(folder, file).split(path.sep).join('/');
        return [rel, size, mode & 0o777];
    })));
    const length = Buffer.alloc(4);
    length.writeUInt32LE(index.length);
    return zstdCompressSync(
        Buffer.concat([length, index, ...files.map(f => fs.readFileSync(f))]),
        { params: { [constants.ZSTD_c_compressionLevel]: 19 } }
    );
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'executable-'));
const app = path.join(work, 'app');
fs.mkdirSync(app);
fs.writeFileSync(path.join(app, 'package.json'), '{"private":true}');
run('npm', [
    'install', '--omit=dev', '--no-audit', '--no-fund', '--no-bin-links',
    path.resolve(tarball)
], { cwd: app, shell: isWindows });
const [name] = Object.keys(JSON.parse(
    fs.readFileSync(path.join(app, 'package.json'), 'utf8')
).dependencies);
const { version, bin } = JSON.parse(fs.readFileSync(
    path.join(app, 'node_modules', name, 'package.json'), 'utf8'
));
fs.writeFileSync(path.join(app, 'start.cjs'), START);

const files = pack(app);
const hash = createHash('sha256').update(files).digest('hex').slice(0, 8);
const at = file => path.join(work, file);
fs.writeFileSync(at('files'), files);
fs.writeFileSync(at('about.json'), JSON.stringify({
    name,
    id: `${version}-${hash}`,
    entry: path.posix.join('node_modules', name, bin[name])
}));
const program = isWindows ? `${name}.exe` : name;
fs.writeFileSync(at('sea.json'), JSON.stringify({
    main: path.join(import.meta.dirname, 'launcher.cjs'),
    output: at(program),
    disableExperimentalSEAWarning: true,
    assets: { files: at('files'), 'about.json': at('about.json') }
}));
run(process.execPath, ['--build-sea', at('sea.json')]);
if (process.platform === 'darwin') {
    run('codesign', ['--force', '--sign', '-', at(program)]);
}

fs.mkdirSync(out, { recursive: true });
const label = `${name}-${SYSTEMS[process.platform]}-${process.arch}`;
const archive = path.resolve(out, `${label}${isWindows ? '.zip' : '.tar.gz'}`);
const tar = isWindows
    ? path.join(process.env.SystemRoot, 'System32', 'tar.exe')
    : 'tar';
run(tar, [isWindows ? '-acf' : '-czf', archive, '-C', work, program]);
const sum = createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
fs.writeFileSync(`${archive}.sha256`, `${sum}  ${path.basename(archive)}\n`);
fs.rmSync(work, { recursive: true });
console.log(archive);
