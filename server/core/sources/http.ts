import { setTimeout as wait } from 'node:timers/promises';
import type { z } from 'zod';
import { bodyOf } from '../web.js';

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

export async function pause(signal: AbortSignal, ms = 400): Promise<void> {
    await wait(ms, undefined, { signal });
}

export function valid<T>(schema: z.ZodType<T>, items: unknown): T[] {
    if (!Array.isArray(items)) {
        return [];
    }
    return items.flatMap(item => {
        const parsed = schema.safeParse(item);
        return parsed.success ? [parsed.data] : [];
    });
}

export function unique<T extends { external_id: string }>(
    jobs: T[], limit = 300
): T[] {
    const seen = new Set<string>();
    return jobs.filter(job => {
        if (seen.has(job.external_id)) {
            return false;
        }
        seen.add(job.external_id);
        return true;
    }).slice(0, limit);
}
