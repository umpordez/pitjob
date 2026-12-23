import type { TestContext } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { env } from '../server/core/env.js';

const LINE = /^\d{4}-\d\d-\d\dT[\d:.]+Z (\[\w+\] .+ : \S+) \d+ms$/;

export function logged(t: TestContext) {
    const { debug } = env;
    env.debug = false;
    t.after(() => {
        env.debug = debug;
    });
    const all: string[] = [];
    const lines: string[] = [];
    for (const level of ['log', 'warn', 'error'] as const) {
        t.mock.method(console, level, (...given: unknown[]) => {
            const text = given.map(String).join(' ');
            all.push(text);
            const [, line] = LINE.exec(text) ?? [];
            if (line) {
                lines.push(`${level} ${line}`);
            }
        });
    }
    const wait = async (count: number): Promise<string[]> => {
        const until = Date.now() + 5000;
        while (lines.length < count && Date.now() < until) {
            await sleep(10);
        }
        return lines;
    };
    return { all, wait };
}
