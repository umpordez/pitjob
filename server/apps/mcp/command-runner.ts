import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { Command } from '#core/ai/commands/index.js';
import { FILE_KEY, WORKING_KEY } from './card.js';

const FIRST_WAIT = 40_000;
const KEEP_RESULT_FOR = 60 * 60_000;
export const WAIT_TOOL = 'wait_for';

interface SlowCall {
    asked: string;
    work: Promise<CallToolResult>;
    done: boolean;
}

const textResult = (text: string, isError = false): CallToolResult =>
    ({ content: [{ type: 'text', text }], isError });

const stillWorking = (id: string): CallToolResult => ({
    ...textResult(JSON.stringify({
        status: 'working',
        id,
        next: `Not ready yet, and still being made. Call ${WAIT_TOOL} with this `
            + 'id now, in this same answer, and again until the result '
            + 'comes. Do not start it over, and do not ask the person to '
            + 'come back later'
    })),
    _meta: { [WORKING_KEY]: id }
});

const named = z.looseObject({ file: z.string() });

function toolResult({ gives }: Command, result: unknown): CallToolResult {
    const said = textResult(JSON.stringify(result ?? null));
    if (!gives) {
        return said;
    }
    const { file: name, [gives]: content } = named.parse(result);
    return {
        ...said,
        _meta: { [FILE_KEY]: { name, text: JSON.stringify(content) } }
    };
}

async function waitAtMost<T>(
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

export class CommandRunner {
    private readonly slowCalls = new Map<string, SlowCall>();
    private readonly callsInProgress = new Set<Promise<unknown>>();
    private lastChange: Promise<unknown> = Promise.resolve();

    constructor(
        private readonly explain: (err: unknown) => string,
        private readonly patience = FIRST_WAIT
    ) {}

    async use(
        command: Command, input: unknown, signal: AbortSignal
    ): Promise<CallToolResult> {
        const asked = `${command.name} ${JSON.stringify(input)}`;
        const same = [...this.slowCalls].find(([, one]) =>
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
        const work = this.start(command, input, stop.signal);
        const result = await waitAtMost(work, this.patience);
        signal.removeEventListener('abort', cancel);
        return result ?? stillWorking(this.keepSlowCall(asked, work));
    }

    async waitFor(id: string, signal: AbortSignal): Promise<CallToolResult> {
        const one = this.slowCalls.get(id);
        if (!one) {
            return textResult('notFound: nothing is being made with this id. Call '
                + 'the tool you wanted again', true);
        }
        return await waitAtMost(one.work, this.patience, signal)
            ?? stillWorking(id);
    }

    async settled(): Promise<void> {
        await Promise.all(this.callsInProgress);
    }

    private start(
        command: Command, input: unknown, signal: AbortSignal
    ): Promise<CallToolResult> {
        const work = command.changes
            ? this.lastChange.then(() => this.run(command, input, signal))
            : this.run(command, input, signal);
        const ended = work.finally(() => this.callsInProgress.delete(ended));
        this.callsInProgress.add(ended);
        if (command.changes) {
            this.lastChange = ended;
        }
        return work;
    }

    private async run(
        command: Command, input: unknown, signal: AbortSignal
    ): Promise<CallToolResult> {
        try {
            signal.throwIfAborted();
            return toolResult(command, await command.run(input, signal));
        } catch (err) {
            const text = this.explain(err);
            console.error(`[mcp] ${command.name}: ${text}`);
            return textResult(text, true);
        }
    }

    private keepSlowCall(asked: string, work: Promise<CallToolResult>): string {
        const id = randomUUID();
        const one: SlowCall = { asked, work, done: false };
        this.slowCalls.set(id, one);
        void work.then(() => {
            one.done = true;
            setTimeout(
                () => this.slowCalls.delete(id), KEEP_RESULT_FOR
            ).unref();
        });
        return id;
    }
}
