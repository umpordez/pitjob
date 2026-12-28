import { z } from 'zod';
import { bodyOf } from './http.js';

const API = 'https://api.inhire.app/job-posts/public/pages';
const MAX_BYTES = 1_000_000;

const missing = z.object({ message: z.literal('Job page not found') });

export function inhireJob(url: string): { tenant: string; id: string } | null {
    const { hostname, pathname } = new URL(url);
    const tenant = /^([a-z0-9-]+)\.inhire\.app$/.exec(hostname)?.[1];
    const id = /\/vagas\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\/|$)/i
        .exec(pathname)?.[1];
    return tenant && id ? { tenant, id } : null;
}

export function saysMissing(status: number, body: string): boolean {
    if (status !== 404) {
        return false;
    }
    try {
        return missing.safeParse(JSON.parse(body)).success;
    } catch (err) {
        console.error('[inhire] a 404 that is not JSON', err);
        return false;
    }
}

export async function isGoneFromInhire(
    url: string, signal?: AbortSignal
): Promise<boolean> {
    const job = inhireJob(url);
    if (!job) {
        return false;
    }
    const timeout = AbortSignal.timeout(20_000);
    try {
        const response = await fetch(`${API}/${job.id}`, {
            redirect: 'error',
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
            headers: { 'User-Agent': 'pitjob', 'X-Tenant': job.tenant }
        });
        const body = await bodyOf(response, MAX_BYTES);
        return !!body && saysMissing(response.status, body.toString());
    } catch (err) {
        signal?.throwIfAborted();
        console.error(`[inhire] ${url} was not checked`, err);
        return false;
    }
}
