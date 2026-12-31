import { setTimeout as sleep } from 'node:timers/promises';
import { errorText } from '#core/util.js';
import { logRequest } from '../shared/request-log.js';
import {
    MAX_COMMANDS, OpenAiApi, PollFailed, TunnelRefused, type OpenAiTunnel
} from './openai-api.js';
import {
    Answerer, command, failedAnswer, nameOf, type Answer, type Command
} from './openai-commands.js';
import type { Mcp } from './server.js';

export { TunnelRefused, type OpenAiTunnel };

const CALL_LIMIT = 120_000;
const FIRST_WAIT = 1000;
const LONGEST_WAIT = 60_000;
const RETRY_STATUSES = [408, 429, 502, 503, 504];
const UNITS: Record<string, number> = {
    ns: 1e-6, us: 1e-3, ms: 1, s: 1000, m: 60_000, h: 3_600_000
};

export function tunnelIn(text: string): string | undefined {
    return /\btunnel_(?:[a-z0-9]{4}_)?[a-z0-9]{32}\b/.exec(text)?.[0];
}

export function limitOf(timeout: string | null | undefined): number {
    const [, amount, unit = ''] =
        /^(\d+)(ns|us|ms|s|m|h)$/.exec(timeout ?? '') ?? [];
    return amount === undefined
        ? CALL_LIMIT
        : Math.min(Number(amount) * (UNITS[unit] ?? 1), CALL_LIMIT);
}

function waitFor(tries: number, response?: Response): number {
    const asked = Number(response?.headers.get('Retry-After')) * 1000 || 0;
    const wait = FIRST_WAIT * 2 ** Math.min(tries, 6);
    return Math.min(
        Math.max(asked, wait * (0.5 + Math.random() / 2)), LONGEST_WAIT
    );
}

class Tunnel {
    private readonly callsInProgress = new Set<Promise<void>>();
    private failedPolls = 0;

    constructor(
        private readonly api: OpenAiApi,
        private readonly answerer: Answerer,
        private readonly stop: AbortSignal
    ) {}

    async listen(): Promise<void> {
        while (!this.stop.aborted) {
            if (this.callsInProgress.size >= MAX_COMMANDS) {
                await Promise.race(this.callsInProgress);
            } else {
                await this.poll();
            }
        }
        await Promise.all(this.callsInProgress);
    }

    private async poll(): Promise<void> {
        try {
            const commands = await this.api.poll(this.stop);
            if (this.failedPolls) {
                console.log('[tunnel] connected again');
            }
            this.failedPolls = 0;
            commands.forEach(one => this.startCall(one));
        } catch (err) {
            if (!this.stop.aborted) {
                await this.recover(err);
            }
        }
    }

    private async recover(err: unknown): Promise<void> {
        if (err instanceof TunnelRefused) {
            throw err;
        }
        this.api.forgetShard();
        if (!this.failedPolls) {
            console.error('[tunnel] the tunnel dropped, trying again: '
                + errorText(err));
        }
        const response = err instanceof PollFailed ? err.response : undefined;
        await sleep(waitFor(this.failedPolls++, response), undefined, {
            signal: this.stop
        }).catch(() => {});
    }

    private startCall(data: unknown): void {
        const { success, data: one, error } = command.safeParse(data);
        if (!success) {
            console.error('[tunnel] a command came broken:', error.message);
            return;
        }
        const limit = limitOf(one.response_timeout);
        if (limit <= 0) {
            logRequest('tunnel', nameOf(one), {
                status: undefined, since: performance.now()
            });
            return;
        }
        const until = AbortSignal.any([
            this.stop, AbortSignal.timeout(Math.ceil(limit))
        ]);
        const ended = this.runCall(one, until)
            .catch(err => {
                if (!this.stop.aborted) {
                    console.error('[tunnel] a call was left without an '
                        + `answer: ${errorText(err)}`);
                }
            })
            .finally(() => this.callsInProgress.delete(ended));
        this.callsInProgress.add(ended);
    }

    private async runCall(one: Command, until: AbortSignal): Promise<void> {
        const since = performance.now();
        let status: number | undefined;
        try {
            const given = await this.answer(one, until);
            until.throwIfAborted();
            if (given && await this.deliver(one, given, until)) {
                status = given.resp_code;
            }
        } finally {
            logRequest('tunnel', nameOf(one), { status, since });
        }
    }

    private async answer(
        one: Command, until: AbortSignal
    ): Promise<Answer | undefined> {
        try {
            return await this.answerer.answer(one, until);
        } catch (err) {
            until.throwIfAborted();
            console.error('[tunnel] a call failed:', errorText(err));
            const asked = one.jsonrpc?.id;
            return asked === undefined ? undefined : failedAnswer(asked);
        }
    }

    private async deliver(
        one: Command, given: Answer, signal: AbortSignal
    ): Promise<boolean> {
        for (let tries = 0; ; tries++) {
            const response = await this.send(one, given, signal);
            if (response && !RETRY_STATUSES.includes(response.status)) {
                if (!response.ok) {
                    console.error('[tunnel] OpenAI refused an answer: '
                        + `${response.status}`);
                }
                return response.ok;
            }
            await sleep(waitFor(tries, response), undefined, { signal });
        }
    }

    private async send(
        one: Command, given: Answer, signal: AbortSignal
    ): Promise<Response | undefined> {
        try {
            return await this.api.send(one, given, signal);
        } catch (err) {
            signal.throwIfAborted();
            console.error('[tunnel] the answer did not go:', errorText(err));
            return undefined;
        }
    }
}

export async function openTunnel(
    mcp: Mcp, options: OpenAiTunnel, stop: AbortSignal
): Promise<{ name: string; ended: Promise<void> }> {
    const api = new OpenAiApi(options);
    const name = await api.name(stop);
    const tunnel = new Tunnel(api, new Answerer(mcp), stop);
    return { name, ended: tunnel.listen() };
}
