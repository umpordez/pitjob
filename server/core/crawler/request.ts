import { AsyncLocalStorage } from 'node:async_hooks';
import { isUtf8 } from 'node:buffer';
import type { RequestEvent } from '#shared/audit.js';
import { track } from '../audit.js';

const MAX_BYTES = 30_000_000;
const TIMEOUT = 20_000;

interface Asked {
    source: string;
    event: RequestEvent;
    clean?: (text: string) => string;
}

interface Answer {
    ok: boolean;
    status: number;
    headers: Headers;
    body: Buffer;
}

const PAGE: Asked = { source: 'web', event: 'PageRequest' };

const asking = new AsyncLocalStorage<Asked>();

export const askingAs = <T>(asked: Asked, work: () => T): T =>
    asking.run(asked, work);

export function withTimeout(signal?: AbortSignal): AbortSignal {
    const timeout = AbortSignal.timeout(TIMEOUT);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

const asHttpText = (start: string, headers: Headers, body: string): string => [
    start,
    ...[...headers].map(([name, value]) => `${name}: ${value}`),
    '',
    body
].join('\n');

const bodyText = (body: Buffer): string => isUtf8(body)
    ? body.toString().replaceAll('\0', '')
    : `[${body.length} bytes]`;

async function bodyOf(url: string, response: Response): Promise<Buffer> {
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of response.body ?? []) {
        size += part.length;
        if (size > MAX_BYTES) {
            throw new Error(`${new URL(url).host} sent too much`);
        }
        parts.push(part);
    }
    return Buffer.concat(parts);
}

export function request(
    url: string, init: RequestInit = {}, usual = PAGE
): Promise<Answer> {
    const { method = 'GET', headers, body } = init;
    const what = `${method} ${url}`;
    return track({
        kind: 'request',
        ...asking.getStore() ?? usual,
        what,
        request: asHttpText(what, new Headers(headers), String(body ?? ''))
    }, async seen => {
        const response = await fetch(url, init);
        const { ok, status, statusText, headers } = response;
        const body = await bodyOf(url, response);
        seen.outcome = `http=${status}`;
        seen.hasFailed = status >= 400;
        seen.response = asHttpText(
            `${status} ${statusText}`, headers, bodyText(body)
        );
        return { ok, status, headers, body };
    });
}
