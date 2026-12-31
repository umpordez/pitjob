import { request } from './request.js';

const HEADERS = { 'User-Agent': 'pitjob/0.1', Accept: '*/*' };
const TIMEOUT = 20_000;

export async function getText(
    url: string, signal: AbortSignal
): Promise<string> {
    const { ok, status, body } = await request(url, {
        headers: HEADERS,
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)])
    });
    if (!ok) {
        throw new Error(`${new URL(url).host} answered ${status}`);
    }
    return body.toString();
}

export async function getJson(
    url: string, signal: AbortSignal
): Promise<unknown> {
    return JSON.parse(await getText(url, signal));
}
