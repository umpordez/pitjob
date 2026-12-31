export async function inParallel<T>(
    items: T[], limit: number, work: (item: T) => Promise<void>
): Promise<void> {
    const queue = [...items];
    const runners = Array.from({ length: limit }, async () => {
        while (queue.length) {
            await work(queue.shift() as T);
        }
    });
    await Promise.all(runners);
}

export function first<T>(items: readonly T[], what = 'row'): T {
    const [item] = items;
    if (item === undefined) {
        throw new Error(`There is no ${what}`);
    }
    return item;
}

export function chunks<T>(items: T[], size: number): T[][] {
    const groups: T[][] = [];
    for (let at = 0; at < items.length; at += size) {
        groups.push(items.slice(at, at + size));
    }
    return groups;
}

export function toDay(text: string | null | undefined): string | null {
    const time = text ? Date.parse(text) : NaN;
    return Number.isNaN(time)
        ? null
        : new Date(time).toISOString().slice(0, 10);
}

export const writtenDay = (date: string | null | undefined): string | null =>
    /^\d{4}-\d\d-\d\d/.exec(date ?? '')?.[0] ?? null;

export function errorText(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

export function withoutKey(text: string, key: string): string {
    return key ? text.replaceAll(key, '[key]') : text;
}
