const HEADERS = { 'User-Agent': 'pitjob/0.1', Accept: '*/*' };
const TIMEOUT = 20_000;
const MAX_BYTES = 30_000_000;

export async function getText(
    url: string, signal: AbortSignal
): Promise<string> {
    const response = await fetch(url, {
        headers: HEADERS,
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)])
    });
    if (!response.ok) {
        throw new Error(`${new URL(url).host} answered ${response.status}`);
    }
    const body = await bodyOf(response, MAX_BYTES);
    if (!body) {
        throw new Error(`${new URL(url).host} sent too much`);
    }
    return body.toString();
}

export async function getJson(
    url: string, signal: AbortSignal
): Promise<unknown> {
    return JSON.parse(await getText(url, signal));
}

export async function bodyOf(
    response: Response, most: number
): Promise<Buffer | null> {
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of response.body ?? []) {
        size += part.length;
        if (size > most) {
            return null;
        }
        parts.push(part);
    }
    return Buffer.concat(parts);
}
