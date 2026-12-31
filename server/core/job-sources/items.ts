import { setTimeout as wait } from 'node:timers/promises';
import type { z } from 'zod';
import { decodeEntities } from '../web/text.js';

export async function pause(signal: AbortSignal, ms = 400): Promise<void> {
    await wait(ms, undefined, { signal });
}

export const range = (length: number): number[] =>
    Array.from({ length }, (_, at) => at);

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

export function toDate(value: string | number | null | undefined):
    string | null {
    if (value === null || value === undefined || value === '') {
        return null;
    }
    const date = typeof value === 'number'
        ? new Date(value < 1e11 ? value * 1000 : value)
        : new Date(value);
    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString().slice(0, 10);
}

export const writtenDay = (date: string | null | undefined): string | null =>
    /^\d{4}-\d\d-\d\d/.exec(date ?? '')?.[0] ?? null;

export function toSalary(
    min: number | null | undefined,
    max: number | null | undefined,
    currency?: string | null,
    period?: string | null
): string {
    const amounts = [min, max]
        .filter((n): n is number => !!n)
        .map(n => n.toLocaleString('en-US'));
    if (!amounts.length) {
        return '';
    }
    return [
        currency, [...new Set(amounts)].join(' - '), period && `/ ${period}`
    ].filter(Boolean).join(' ');
}

export function xmlItems(xml: string): Record<string, string>[] {
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item = '']) => {
        const fields: Record<string, string> = {};
        const tags = item.matchAll(/<([\w:]+)[^>]*>([\s\S]*?)<\/\1>/g);
        for (const [, name = '', value = ''] of tags) {
            const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(value);
            fields[name] = cdata?.[1]?.trim()
                ?? decodeEntities(value.trim());
        }
        return fields;
    });
}
