import { spawn, type ChildProcess } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { SCRIPT } from '#core/system/root.js';

const RESTART_AFTER = 5000;

export interface App {
    name: string;
    args: string[];
    blocked(): Promise<string>;
}

export const nodeArgs = (args: string[]): string[] =>
    [...process.execArgv, ...SCRIPT, ...args];

export async function launch(
    main: string[], others: App[], env: NodeJS.ProcessEnv
): Promise<number> {
    const running = new Set<ChildProcess>();
    const over = new AbortController();
    const { signal } = over;

    const run = (args: string[]) => new Promise<number>(resolve => {
        const child = spawn(process.execPath, nodeArgs(args), {
            stdio: ['ignore', 'inherit', 'inherit'],
            windowsHide: true,
            env: { ...process.env, ...env }
        });
        const end = (code: number) => {
            running.delete(child);
            resolve(code);
        };
        running.add(child);
        child.once('exit', code => end(code ?? 1));
        child.once('error', err => {
            console.error(`[${args[0]}] could not start`, err);
            end(1);
        });
    });

    const keepUp = async ({ name, args, blocked }: App) => {
        let said = '';
        while (!signal.aborted) {
            const why = await blocked().catch((err: Error) => err.message);
            if (signal.aborted) {
                return;
            }
            if (why) {
                if (why !== said) {
                    console.log(`[${name}] ${why}`);
                }
            } else {
                await run(args);
                if (signal.aborted) {
                    return;
                }
                console.error(`[${name}] it ended. Starting it again`);
            }
            said = why;
            await wait(RESTART_AFTER, undefined, { signal }).catch(err => {
                if (!signal.aborted) {
                    throw err;
                }
            });
        }
    };

    const stop = () => {
        over.abort();
        for (const child of running) {
            child.kill('SIGTERM');
        }
    };
    process.on('SIGTERM', stop);
    process.on('SIGHUP', stop);
    process.on('SIGINT', () => {
        if (process.stdin.isTTY) {
            over.abort();
        } else {
            stop();
        }
    });

    const kept = others.map(keepUp);
    const code = await run(main);
    const wasAsked = signal.aborted;
    stop();
    await Promise.all(kept);
    return wasAsked ? 0 : code;
}
