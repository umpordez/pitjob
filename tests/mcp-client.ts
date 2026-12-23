import {
    Client, StreamableHTTPClientTransport
} from '@modelcontextprotocol/client';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { Mcp } from '../server/apps/mcp/server.js';

export const askWith = (mode: 'auto' | 'legacy') => new Client(
    { name: 'test', version: '1' }, { versionNegotiation: { mode } }
);

export async function connected(
    mcp: Mcp, mode: 'auto' | 'legacy' = 'auto'
): Promise<Client> {
    const { fetch: serve } = createMcpHandler(() => mcp.server());
    const client = askWith(mode);
    await client.connect(new StreamableHTTPClientTransport(
        new URL('http://test.local/mcp'),
        { fetch: (url, init) => serve(new Request(url, init)) }
    ));
    return client;
}

export function told(result: object): { text: string; isError: boolean } {
    const { content: [first], isError = false } = z.object({
        content: z.array(z.object({ text: z.string() })),
        isError: z.boolean().optional()
    }).parse(result);
    return { text: first?.text ?? '', isError };
}
