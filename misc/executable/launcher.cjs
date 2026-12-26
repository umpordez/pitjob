const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { getAsset } = require('node:sea');
const { zstdDecompressSync } = require('node:zlib');

const MONTH = 30 * 24 * 60 * 60 * 1000;
const { id, name, entry } = JSON.parse(getAsset('about.json', 'utf8'));

function cacheFolder() {
    if (process.platform === 'win32') {
        return process.env.LOCALAPPDATA
            || path.join(os.homedir(), 'AppData', 'Local');
    }
    return process.platform === 'darwin'
        ? path.join(os.homedir(), 'Library', 'Caches')
        : process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
}

function unpackInto(folder) {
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

function removeOld(home, current) {
    for (const other of fs.readdirSync(home)) {
        const folder = path.join(home, other);
        if (folder !== current
            && Date.now() - fs.statSync(folder).mtimeMs > MONTH) {
            fs.rmSync(folder, { recursive: true, force: true });
        }
    }
}

function unpack() {
    const home = path.join(cacheFolder(), `${name}-executable`);
    const folder = path.join(home, id);
    if (fs.existsSync(folder)) {
        return folder;
    }
    fs.mkdirSync(home, { recursive: true, mode: 0o700 });
    const partial = fs.mkdtempSync(path.join(home, 'partial-'));
    unpackInto(partial);
    try {
        fs.renameSync(partial, folder);
    } catch (err) {
        if (!fs.existsSync(folder)) {
            throw err;
        }
        fs.rmSync(partial, { recursive: true, force: true });
    }
    try {
        removeOld(home, folder);
    } catch (err) {
        console.error(`${name}: an old version was not removed.`, err);
    }
    return folder;
}

function isScript(given) {
    return given !== undefined && path.isAbsolute(given)
        && /\.[cm]?js$/.test(given) && fs.existsSync(given);
}

const folder = unpack();
const [first, ...rest] = process.argv.slice(2);
process.argv = isScript(first)
    ? [process.execPath, first, ...rest]
    : [process.execPath, path.join(folder, entry), ...process.argv.slice(2)];
createRequire(path.join(folder, 'start.cjs'))('./start.cjs');
