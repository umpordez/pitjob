import { z } from 'zod';

const health = z.object({ database: z.string() });

const TIMEOUT = 1500;

export function mcpCommand(
    database?: string
): { command: string; args: string[] } {
    return {
        command: process.execPath,
        args: [
            ...process.execArgv, ...process.argv.slice(1, 2), 'mcp',
            ...database ? ['--db', database] : []
        ]
    };
}

export async function isMcpUp(
    port: number, database: string
): Promise<boolean> {
    const answer = await fetch(`http://127.0.0.1:${port}/health`, {
        signal: AbortSignal.timeout(TIMEOUT)
    }).then(response => response.json()).catch(() => null);
    return health.safeParse(answer).data?.database === database;
}
