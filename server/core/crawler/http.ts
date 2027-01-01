import { request, withTimeout } from './request.js';

export class BadAnswer extends Error {
    constructor(url: string, readonly status: number) {
        super(`${new URL(url).host} answered ${status}`);
    }
}

const HEADERS = { 'User-Agent': 'pitjob/0.1', Accept: '*/*' };

export async function getText(
    url: string, signal: AbortSignal
): Promise<string> {
    const { ok, status, body } = await request(url, {
        headers: HEADERS, signal: withTimeout(signal)
    });
    if (!ok) {
        throw new BadAnswer(url, status);
    }
    return body.toString();
}

export async function getJson(
    url: string, signal: AbortSignal
): Promise<unknown> {
    return JSON.parse(await getText(url, signal));
}
