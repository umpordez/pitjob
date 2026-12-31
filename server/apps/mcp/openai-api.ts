import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { VERSION } from '#core/system/root.js';
import type { Answer, Command } from './openai-commands.js';

const OPENAI = 'https://api.openai.com';
export const MAX_COMMANDS = 25;
const POLL_WAIT = 15_000;
const POLL_LIMIT = 60_000;
const SHARD_HEADER = 'X-Tunnel-Shard-Token';
const REFUSED_STATUSES = [401, 403, 404];

const pollAnswer = z.object({ commands: z.array(z.unknown()) });
const tunnelInfo = z.object({ name: z.string() });

export interface OpenAiTunnel {
    tunnel: string;
    key: string;
    base?: string;
}

export class TunnelRefused extends Error {}

export class PollFailed extends Error {
    constructor(readonly response: Response) {
        super(`OpenAI answered ${response.status}`);
    }
}

export class OpenAiApi {
    private readonly address: string;
    private readonly headers: Record<string, string>;
    private shardHeader: Record<string, string> = {};

    constructor({ tunnel, key, base = OPENAI }: OpenAiTunnel) {
        this.address = `${base}/v1/tunnels/${tunnel}`;
        this.headers = {
            Authorization: `Bearer ${key}`,
            'X-Tunnel-Client-Name': 'pitjob',
            'X-Tunnel-Client-Version': VERSION,
            'X-Tunnel-Client-Instance-Id': randomUUID(),
            'X-Tunnel-Client-Wire-Protocol-Version': '2026-08-25',
            'X-Tunnel-MCP-Server-Info':
                '{"version":1,"channels":[{"name":"main"}]}'
        };
    }

    async name(stop: AbortSignal): Promise<string> {
        const response = await this.readTunnel('', stop, POLL_WAIT);
        if (!response.ok) {
            throw new Error(`OpenAI answered ${response.status}. Try again in `
                + 'a minute');
        }
        return tunnelInfo.parse(await response.json()).name;
    }

    async poll(stop: AbortSignal): Promise<unknown[]> {
        const response = await this.readTunnel(
            `/poll?limit=${MAX_COMMANDS}&timeout_ms=${POLL_WAIT}`, stop, POLL_LIMIT
        );
        if (![200, 204].includes(response.status)) {
            await response.body?.cancel();
            throw new PollFailed(response);
        }
        const { commands } = response.status === 200
            ? pollAnswer.parse(await response.json())
            : { commands: [] };
        const hint = response.headers.get(SHARD_HEADER);
        this.shardHeader = hint ? { [SHARD_HEADER]: hint } : this.shardHeader;
        return commands;
    }

    forgetShard(): void {
        this.shardHeader = {};
    }

    async send(
        { request_id, channel, shard_token }: Command, given: Answer,
        signal: AbortSignal
    ): Promise<Response> {
        const response = await fetch(`${this.address}/response`, {
            method: 'POST', redirect: 'error', signal,
            headers: {
                ...this.headers,
                'Content-Type': 'application/json', [SHARD_HEADER]: shard_token
            },
            body: JSON.stringify({
                request_id, ...channel ? { channel } : {}, ...given
            })
        });
        await response.body?.cancel();
        return response;
    }

    private async readTunnel(
        path: string, stop: AbortSignal, limit: number
    ): Promise<Response> {
        const response = await fetch(`${this.address}${path}`, {
            redirect: 'error',
            signal: AbortSignal.any([stop, AbortSignal.timeout(limit)]),
            headers: { ...this.headers, ...this.shardHeader }
        });
        if (REFUSED_STATUSES.includes(response.status)) {
            throw new TunnelRefused(response.status === 404
                ? 'OpenAI does not know this tunnel. Look at its id'
                : 'OpenAI refused the key. It needs Tunnels Read and Use, '
                    + 'in the organization of the tunnel');
        }
        return response;
    }
}
