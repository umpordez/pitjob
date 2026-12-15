/** Runs `work` on every item, at most `limit` at a time. */
export async function inParallel<T>(
    items: T[], limit: number, work: (item: T) => Promise<void>
): Promise<void> {
    const queue = [...items];
    const runners = Array.from({ length: limit }, async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
            await work(item);
        }
    });
    await Promise.all(runners);
}

export function chunks<T>(items: T[], size: number): T[][] {
    const groups: T[][] = [];
    for (let at = 0; at < items.length; at += size) {
        groups.push(items.slice(at, at + size));
    }
    return groups;
}

/** "2026-12-31" out of whatever date text came, or null. */
export function toDay(text: string | null | undefined): string | null {
    const time = text ? Date.parse(text) : NaN;
    return Number.isNaN(time)
        ? null
        : new Date(time).toISOString().slice(0, 10);
}

export function errorText(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}
