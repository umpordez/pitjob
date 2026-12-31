import { z } from 'zod';

export interface Command {
    name: string;
    about: string;
    input: z.ZodType;
    detail(input: unknown): string;
    changes: boolean;
    adds?: boolean;
    goesOut?: boolean;
    gives?: string;
    run(input: unknown, signal: AbortSignal): Promise<unknown>;
}

export function command<T>(
    one: Omit<Command, 'input' | 'detail' | 'run' | 'changes'> & {
        input: z.ZodType<T>;
        detail?: (input: T) => string;
        changes?: boolean;
        run: (input: T, signal: AbortSignal) => Promise<unknown>;
    }
): Command {
    return {
        ...one,
        changes: !!one.changes,
        detail: input => {
            const parsed = one.input.parse(input);
            return one.detail?.(parsed) ?? '';
        },
        run: (input, signal) => one.run(one.input.parse(input), signal)
    };
}

export const id = z.uuid().describe('of a job, as find_jobs gives it');
