import { setTimeout as wait } from 'node:timers/promises';
import { z } from 'zod';
import { decodeEntities } from '../web/text.js';

const MAX_DESCRIPTION_CHARS = 12_000;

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

export function validIn<T>(
    schema: z.ZodType<T>, data: unknown, key: string
): T[] {
    const found = z.object({ [key]: z.unknown() }).parse(data);
    return valid(schema, found[key]);
}

export function countIn(data: unknown, key: string): number {
    const found = z.object({ [key]: z.array(z.unknown()) }).safeParse(data);
    return found.data?.[key]?.length ?? 0;
}

export function uniqueBy<T>(items: T[], keyOf: (item: T) => string): T[] {
    const seen = new Set<string>();
    return items.filter(item => {
        const key = keyOf(item);
        const isNew = !seen.has(key);
        seen.add(key);
        return isNew;
    });
}

export const unique = <T extends { external_id: string }>(
    jobs: T[], limit = 300
): T[] => uniqueBy(jobs, job => job.external_id).slice(0, limit);

type Part = string | false | null | undefined;

export const joinPlaces = (places: Part[]): string =>
    [...new Set(places)].filter(Boolean).join(', ');

export const joinParagraphs = (parts: Part[]): string =>
    parts.filter(Boolean).join('\n\n').slice(0, MAX_DESCRIPTION_CHARS);

export function toDate(value: string | number | null | undefined):
    string | null {
    const isSeconds = typeof value === 'number' && value < 1e11;
    const date = new Date(isSeconds ? value * 1000 : value ?? '');
    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString().slice(0, 10);
}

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

interface WrittenPay {
    min?: string | number | null | undefined;
    max?: string | number | null | undefined;
    currency?: string | null | undefined;
    period?: string | null | undefined;
}

export function payAsWritten(
    { min, max, currency, period }: WrittenPay
): string {
    return min || max
        ? [currency, min, max && `- ${max}`, period].filter(Boolean).join(' ')
        : '';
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
