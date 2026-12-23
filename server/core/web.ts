import dns from 'node:dns';
import net from 'node:net';

const INSIDE = new net.BlockList();

for (const [address, prefix] of [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
    ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
    ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]
] as const) {
    INSIDE.addSubnet(address, prefix, 'ipv4');
}
for (const [address, prefix] of [
    ['::', 127], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10],
    ['ff00::', 8]
] as const) {
    INSIDE.addSubnet(address, prefix, 'ipv6');
}

export function isInside(address: string): boolean {
    const family = net.isIP(address);
    return family === 0
        || INSIDE.check(address, family === 6 ? 'ipv6' : 'ipv4');
}

export async function isOutside(host: string): Promise<boolean> {
    const found = await dns.promises.lookup(host, { all: true });
    return found.length > 0
        && found.every(({ address }) => !isInside(address));
}

export async function hasNoAddress(host: string): Promise<boolean> {
    try {
        await dns.promises.resolve4(host);
        return false;
    } catch (err) {
        return err instanceof Error && 'code' in err
            && err.code === dns.NOTFOUND;
    }
}

export async function bodyOf(
    response: Response, most: number
): Promise<Buffer | null> {
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of response.body ?? []) {
        size += part.length;
        if (size > most) {
            return null;
        }
        parts.push(part);
    }
    return Buffer.concat(parts);
}
