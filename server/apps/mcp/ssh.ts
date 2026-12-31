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

export interface Relay {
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

export class SshKeeper {
    private child: ChildProcess | undefined;
    private pauseBeforeRetry = FIRST_WAIT;

    constructor(
        private readonly args: string[],
        private readonly hear?: (text: string) => void
    ) {}

    keepOpen(): void {
        process.on('exit', () => this.child?.kill());
        for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
            process.on(signal, () => process.exit());
        }
        this.open();
    }

    private open(): void {
        const openedAt = Date.now();
        let heard = '';
        this.child = spawn('ssh', this.args, {
            stdio: ['ignore', this.hear ? 'pipe' : 'ignore', 'inherit']
        });
        this.child.stdout?.on('data', chunk => {
            heard = `${heard}${chunk}`.slice(-MAX_OUTPUT_CHARS);
            this.hear?.(heard);
        });
        this.child.on('error', err =>
            console.error('[tunnel] ssh', err.message));
        this.child.on('close', () => this.openAgain(Date.now() - openedAt));
    }

    private openAgain(stayedOpenFor: number): void {
        this.pauseBeforeRetry = stayedOpenFor > LONGEST_WAIT
            ? FIRST_WAIT
            : Math.min(this.pauseBeforeRetry * 2, LONGEST_WAIT);
        console.error('[tunnel] ssh closed, trying again in '
            + `${this.pauseBeforeRetry / 1000} seconds`);
        setTimeout(() => this.open(), this.pauseBeforeRetry);
    }
}

export async function findProblemAt(address: string): Promise<string> {
    let problem = '';
    for (let tries = 0; tries < MAX_TRIES; tries++) {
        await sleep(PAUSE_BETWEEN_TRIES);
        try {
            const response = await fetch(
                `${address}/.well-known/oauth-protected-resource`,
                { redirect: 'error', signal: AbortSignal.timeout(CHECK_TIMEOUT) }
            );
            const { resource } = metadata.parse(await response.json());
            if (resource === `${address}/mcp`) {
                return '';
            }
            problem = 'another server answered';
        } catch (err) {
            problem = errorText(err);
        }
    }
    return problem;
}
