import readline from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { parseError, type Mcp, type Reply } from './server.js';

export async function serveStdio(
    mcp: Mcp, input: Readable, output: Writable
): Promise<void> {
    const send = (reply: Reply) => output.write(`${JSON.stringify(reply)}\n`);
    const answering = new Set<Promise<void>>();

    for await (const line of readline.createInterface({ input })) {
        if (!line.trim()) {
            continue;
        }
        let message: unknown;
        try {
            message = JSON.parse(line);
        } catch (err) {
            console.error('[mcp] a line that is not JSON', err);
            send(parseError());
            continue;
        }
        const answer = mcp.receive(message).then(reply => {
            if (reply) {
                send(reply);
            }
        }).finally(() => answering.delete(answer));
        answering.add(answer);
    }
    await Promise.all(answering);
}
