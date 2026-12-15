import type { z } from 'zod';

// Sites ask API users to say who they are.
const HEADERS = { 'User-Agent': 'jobpit/0.1', Accept: '*/*' };
const TIMEOUT = 20_000;

/** GET that gives up after 20s and throws on anything but a 2xx. */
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
    return response.text();
}

export async function getJson(
    url: string, signal: AbortSignal
): Promise<unknown> {
    return JSON.parse(await getText(url, signal));
}

/** Between two requests to the same site. */
export function pause(signal: AbortSignal, ms = 400): Promise<void> {
    return new Promise((resolve, reject) => {
        signal.throwIfAborted();
        const timer = setTimeout(resolve, ms);
        signal.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(signal.reason);
        }, { once: true });
    });
}

/**
 * The items of a list that have the shape we read. One odd job is
 * skipped instead of losing the whole site.
 */
export function valid<T>(schema: z.ZodType<T>, items: unknown): T[] {
    if (!Array.isArray(items)) {
        return [];
    }
    return items.flatMap(item => {
        const parsed = schema.safeParse(item);
        return parsed.success ? [parsed.data] : [];
    });
}

/** The first of each external_id, at most `limit`. */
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
