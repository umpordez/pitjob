import { z } from 'zod';
import { pathOf, uuidIn } from '#shared/parser/links.js';
import { request } from './request.js';

const API = 'https://api.inhire.app/job-posts/public/pages';

const missing = z.object({ message: z.literal('Job page not found') });

export function inhireJob(url: string): { tenant: string; id: string } | null {
    const [tenant = '', ...domain] = new URL(url).hostname.split('.');
    const path = pathOf(url);
    const id = uuidIn(path[path.indexOf('vagas') + 1] ?? '');
    return domain.join('.') === 'inhire.app' && path.includes('vagas') && id
        ? { tenant, id }
        : null;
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
        const { status, body } = await request(`${API}/${job.id}`, {
            redirect: 'error',
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
            headers: { 'User-Agent': 'pitjob', 'X-Tenant': job.tenant }
        }, { source: 'inhire', event: 'PostingCheckRequest' });
        return saysMissing(status, body.toString());
    } catch (err) {
        signal?.throwIfAborted();
        console.error(`[inhire] ${url} was not checked`, err);
        return false;
    }
}
