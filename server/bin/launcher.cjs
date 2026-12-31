const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { getAsset } = require('node:sea');
const { zstdDecompressSync } = require('node:zlib');

const MONTH = 30 * 24 * 60 * 60 * 1000;

const inHome = (...parts) => path.join(os.homedir(), ...parts);

const CACHES = {
    win32: () => process.env.LOCALAPPDATA || inHome('AppData', 'Local'),
    darwin: () => inHome('Library', 'Caches'),
    linux: () => process.env.XDG_CACHE_HOME || inHome('.cache')
};

const isScript = given => path.isAbsolute(given)
    && /\.[cm]?js$/.test(given) && fs.existsSync(given);

class Installation {
    constructor({ id, name, entry }) {
        const cache = CACHES[process.platform] ?? CACHES.linux;
        this.name = name;
        this.home = path.join(cache(), `${name}-executable`);
        this.folder = path.join(this.home, id);
        this.entry = path.join(this.folder, entry);
    }

    ensure() {
        if (!fs.existsSync(this.folder)) {
            this.install();
            this.removeOld();
        }
    }

    start([first = '', ...rest]) {
        const args = isScript(first)
            ? [first, ...rest]
            : [this.entry, ...process.argv.slice(2)];
        process.argv = [process.execPath, ...args];
        createRequire(path.join(this.folder, 'start.cjs'))('./start.cjs');
    }

    install() {
        fs.mkdirSync(this.home, { recursive: true, mode: 0o700 });
        const partial = fs.mkdtempSync(path.join(this.home, 'partial-'));
        this.unpackInto(partial);
        try {
            fs.renameSync(partial, this.folder);
        } catch (err) {
            if (!fs.existsSync(this.folder)) {
                throw err;
            }
            fs.rmSync(partial, { recursive: true, force: true });
        }
    }

    unpackInto(folder) {
        const all = zstdDecompressSync(Buffer.from(getAsset('files')));
        const start = 4 + all.readUInt32LE(0);
        let at = start;
        for (const [rel, size, mode] of JSON.parse(all.subarray(4, start))) {
            const file = path.join(folder, rel);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, all.subarray(at, at + size), { mode });
            at += size;
        }
    }

    removeOld() {
        try {
            fs.readdirSync(this.home)
                .map(other => path.join(this.home, other))
                .filter(folder => folder !== this.folder
                    && Date.now() - fs.statSync(folder).mtimeMs > MONTH)
                .forEach(folder =>
                    fs.rmSync(folder, { recursive: true, force: true }));
        } catch (err) {
            console.error(
                `${this.name}: an old version was not removed.`, err
            );
        }
    }
}

const installation = new Installation(
    JSON.parse(getAsset('about.json', 'utf8'))
);
installation.ensure();
installation.start(process.argv.slice(2));
