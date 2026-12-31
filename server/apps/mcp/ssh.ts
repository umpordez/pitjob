import { spawn, type ChildProcess } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { stripVTControlCharacters } from 'node:util';
import { z } from 'zod';
import { errorText } from '#core/util.js';

const FIRST_WAIT = 2000;
const LONGEST_WAIT = 60_000;
const MAX_TRIES = 5;
const PAUSE_BETWEEN_TRIES = 3000;
const CHECK_TIMEOUT = 15_000;
const MAX_OUTPUT_CHARS = 64_000;

interface Relay {
    to: string;
    port: number;
    listen: number;
    address: RegExp;
}

export const RELAYS: Record<string, Relay> = {
    'localhost.run': {
        to: 'nokey@localhost.run', port: 22, listen: 80,
        address: /https:\/\/[a-z0-9.-]+\.lhr\.(?:life|rocks)\b/g
    },
    pinggy: {
        to: 'pitjob@a.pinggy.io', port: 443, listen: 0,
        address: /https:\/\/[a-z0-9.-]+\.pinggy-free\.link\b/g
    }
};

const metadata = z.object({ resource: z.string() });

const COMMON_OPTIONS = [
    'BatchMode=yes', 'ExitOnForwardFailure=yes', 'ConnectTimeout=15',
    'ServerAliveInterval=30', 'ServerAliveCountMax=3', 'ControlMaster=no',
    'ControlPath=none', 'LogLevel=ERROR'
];

const asOptions = (options: string[]) =>
    options.flatMap(option => ['-o', option]);

export function serverArgs(to: string, port: number): string[] {
    return [
        '-N', '-T', '-a', '-x', ...asOptions(COMMON_OPTIONS),
        '-R', `127.0.0.1:${port}:127.0.0.1:${port}`, '--', to
    ];
}

export function relayArgs(
    { to, port: door, listen }: Relay, port: number, knownHosts: string
): string[] {
    return [
        '-F', 'none', '-T', '-a', '-x', '-p', `${door}`,
        ...asOptions([
            ...COMMON_OPTIONS, 'PubkeyAuthentication=no',
            'StrictHostKeyChecking=accept-new',
            `UserKnownHostsFile="${knownHosts}"`
        ]),
        '-R', `${listen}:127.0.0.1:${port}`, '--', to
    ];
}

export function addressIn(
    text: string, { address }: Relay
): string | undefined {
    return stripVTControlCharacters(text).match(address)?.at(-1);
}

export function keepSsh(args: string[], hear?: (text: string) => void): void {
    let child: ChildProcess | undefined;
    let wait = FIRST_WAIT;

    const start = () => {
        const since = Date.now();
        let heard = '';
        child = spawn('ssh', args, {
            stdio: ['ignore', hear ? 'pipe' : 'ignore', 'inherit']
        });
        child.stdout?.on('data', chunk => {
            heard = `${heard}${chunk}`.slice(-MAX_OUTPUT_CHARS);
            hear?.(heard);
        });
        child.on('error', err => console.error('[tunnel] ssh', err.message));
        child.on('close', () => {
            wait = Date.now() - since > LONGEST_WAIT
                ? FIRST_WAIT
                : Math.min(wait * 2, LONGEST_WAIT);
            console.error('[tunnel] ssh closed, trying again in '
                + `${wait / 1000} seconds`);
            setTimeout(start, wait);
        });
    };

    process.on('exit', () => child?.kill());
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
        process.on(signal, () => process.exit());
    }
    start();
}

export async function arrives(address: string): Promise<string | undefined> {
    let why = '';
    for (let tries = 0; tries < MAX_TRIES; tries++) {
        await sleep(PAUSE_BETWEEN_TRIES);
        try {
            const response = await fetch(
                `${address}/.well-known/oauth-protected-resource`,
                { redirect: 'error', signal: AbortSignal.timeout(CHECK_TIMEOUT) }
            );
            const { resource } = metadata.parse(await response.json());
            if (resource === `${address}/mcp`) {
                return undefined;
            }
            why = 'another server answered';
        } catch (err) {
            why = errorText(err);
        }
    }
    return why;
}
