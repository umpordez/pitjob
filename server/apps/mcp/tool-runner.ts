import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { Tool } from '#core/tools.js';
import { FILE_KEY, WORKING_KEY } from './card.js';

const PATIENCE = 40_000;
const KEEP = 60 * 60_000;
export const WAIT = 'wait_for';

interface Kept {
    asked: string;
    work: Promise<CallToolResult>;
    done: boolean;
}

const says = (text: string, isError = false): CallToolResult =>
    ({ content: [{ type: 'text', text }], isError });

const stillWorking = (id: string): CallToolResult => ({
    ...says(JSON.stringify({
        status: 'working',
        id,
        next: `Not ready yet, and still being made. Call ${WAIT} with this `
            + 'id now, in this same answer, and again until the result '
            + 'comes. Do not start it over, and do not ask the person to '
            + 'come back later'
    })),
    _meta: { [WORKING_KEY]: id }
});

const named = z.looseObject({ file: z.string() });

function given({ gives }: Tool, result: unknown): CallToolResult {
    const said = says(JSON.stringify(result ?? null));
    if (!gives) {
        return said;
    }
    const { file: name, [gives]: content } = named.parse(result);
    return {
        ...said,
        _meta: { [FILE_KEY]: { name, text: JSON.stringify(content) } }
    };
}

async function within<T>(
    work: Promise<T>, time: number, signal?: AbortSignal
): Promise<T | undefined> {
    const over = new AbortController();
    const signals = signal ? [over.signal, signal] : [over.signal];
    const pause = sleep(time, undefined, { signal: AbortSignal.any(signals) })
        .catch(() => undefined);
    try {
        return await Promise.race([work, pause]);
    } finally {
        over.abort();
    }
}

export class ToolRunner {
    private readonly kept = new Map<string, Kept>();
    private readonly running = new Set<Promise<unknown>>();
    private lastChange: Promise<unknown> = Promise.resolve();

    constructor(
        private readonly explain: (err: unknown) => string,
        private readonly patience = PATIENCE
    ) {}

    async use(
        tool: Tool, input: unknown, signal: AbortSignal
    ): Promise<CallToolResult> {
        const asked = `${tool.name} ${JSON.stringify(input)}`;
        const same = [...this.kept].find(([, one]) =>
            !one.done && one.asked === asked);
        if (same) {
            return this.waitFor(same[0], signal);
        }
        const stop = new AbortController();
        const cancel = () => stop.abort(signal.reason);
        signal.addEventListener('abort', cancel, { once: true });
        if (signal.aborted) {
            cancel();
        }
        const work = this.begin(tool, input, stop.signal);
        const result = await within(work, this.patience);
        signal.removeEventListener('abort', cancel);
        return result ?? stillWorking(this.keep(asked, work));
    }

    async waitFor(id: string, signal: AbortSignal): Promise<CallToolResult> {
        const one = this.kept.get(id);
        if (!one) {
            return says('notFound: nothing is being made with this id. Call '
                + 'the tool you wanted again', true);
        }
        return await within(one.work, this.patience, signal)
            ?? stillWorking(id);
    }

    async settled(): Promise<void> {
        await Promise.all(this.running);
    }

    private begin(
        tool: Tool, input: unknown, signal: AbortSignal
    ): Promise<CallToolResult> {
        const work = tool.changes
            ? this.lastChange.then(() => this.run(tool, input, signal))
            : this.run(tool, input, signal);
        const ended = work.finally(() => this.running.delete(ended));
        this.running.add(ended);
        if (tool.changes) {
            this.lastChange = ended;
        }
        return work;
    }

    private async run(
        tool: Tool, input: unknown, signal: AbortSignal
    ): Promise<CallToolResult> {
        try {
            signal.throwIfAborted();
            return given(tool, await tool.run(input, signal));
        } catch (err) {
            const text = this.explain(err);
            console.error(`[mcp] ${tool.name}: ${text}`);
            return says(text, true);
        }
    }

    private keep(asked: string, work: Promise<CallToolResult>): string {
        const id = randomUUID();
        const one: Kept = { asked, work, done: false };
        this.kept.set(id, one);
        void work.then(() => {
            one.done = true;
            setTimeout(() => this.kept.delete(id), KEEP).unref();
        });
        return id;
    }
}
