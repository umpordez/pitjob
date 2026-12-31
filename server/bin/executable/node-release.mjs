import { createHash } from 'node:crypto';

const VERSION = process.version;
const SITE = `https://nodejs.org/dist/${VERSION}`;

async function get(file) {
    const response = await fetch(`${SITE}/${file}`);
    if (!response.ok) {
        throw new Error(`${SITE}/${file}: ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
}

export class NodeRelease {
    static async open() {
        const sums = await get('SHASUMS256.txt');
        return new NodeRelease(sums.toString().split('\n'));
    }

    constructor(sums) {
        this.sums = sums;
    }

    nameFor(system) {
        return `node-${VERSION}-${system}`;
    }

    async download(file) {
        const data = await get(file);
        const sum = createHash('sha256').update(data).digest('hex');
        if (!this.sums.includes(`${sum}  ${file}`)) {
            throw new Error(`${file} is not the one Node.js published`);
        }
        return data;
    }
}
