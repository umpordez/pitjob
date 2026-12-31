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

export class Launcher {
    private readonly running = new Set<ChildProcess>();
    private readonly over = new AbortController();

    constructor(private readonly env: NodeJS.ProcessEnv) {}

    async launch(main: string[], others: App[]): Promise<number> {
        this.stopOnSignals();
        const kept = others.map(app => this.keepUp(app));
        const code = await this.run(main);
        const wasAsked = this.isOver;
        this.stop();
        await Promise.all(kept);
        return wasAsked ? 0 : code;
    }

    private get isOver(): boolean {
        return this.over.signal.aborted;
    }

    private run(args: string[]): Promise<number> {
        const child = spawn(process.execPath, nodeArgs(args), {
            stdio: ['ignore', 'inherit', 'inherit'],
            windowsHide: true,
            env: { ...process.env, ...this.env }
        });
        this.running.add(child);
        return new Promise<number>(resolve => {
            child.once('exit', code => resolve(code ?? 1));
            child.once('error', err => {
                console.error(`[${args[0]}] could not start`, err);
                resolve(1);
            });
        }).finally(() => this.running.delete(child));
    }

    private async keepUp({ name, args, blocked }: App): Promise<void> {
        let said = '';
        while (!this.isOver) {
            const why = await blocked().catch((err: Error) => err.message);
            if (this.isOver) {
                return;
            }
            if (why && why !== said) {
                console.log(`[${name}] ${why}`);
            }
            if (!why) {
                await this.run(args);
                if (this.isOver) {
                    return;
                }
                console.error(`[${name}] it ended. Starting it again`);
            }
            said = why;
            await this.pause();
        }
    }

    private async pause(): Promise<void> {
        const { signal } = this.over;
        await wait(RESTART_AFTER, undefined, { signal }).catch(err => {
            if (!signal.aborted) {
                throw err;
            }
        });
    }

    private stop(): void {
        this.over.abort();
        for (const child of this.running) {
            child.kill('SIGTERM');
        }
    }

    private stopOnSignals(): void {
        process.on('SIGTERM', () => this.stop());
        process.on('SIGHUP', () => this.stop());
        process.on('SIGINT', () => {
            if (process.stdin.isTTY) {
                this.over.abort();
            } else {
                this.stop();
            }
        });
    }
}
