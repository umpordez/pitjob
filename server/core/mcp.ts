import { z } from 'zod';

const health = z.object({ database: z.string() });

// It is on this computer: one that takes longer is not answering.
const TIMEOUT = 1500;

/**
 * Whether `pitjob mcp --http` answers on the port, for the database
 * with this id of `settings`. Nobody there is an answer too, not an
 * error: it is started only by who wants it.
 */
export async function isMcpUp(
    port: number, database: string
): Promise<boolean> {
    const answer = await fetch(`http://127.0.0.1:${port}/health`, {
        signal: AbortSignal.timeout(TIMEOUT)
    }).then(response => response.json()).catch(() => null);
    return health.safeParse(answer).data?.database === database;
}
