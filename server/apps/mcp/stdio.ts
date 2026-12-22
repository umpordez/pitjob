import readline from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { parseError, type Mcp, type Reply } from './server.js';

/**
 * MCP as the AI apps start it: they run the command and talk to it
 * through its input and output, one JSON message per line. Nothing else
 * can be written to `output`. Ends when the input does, and what was
 * asked until then is answered.
 */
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
        // Not awaited: a slow tool does not hold the next message,
        // which may be the one that cancels it.
        const answer = mcp.receive(message).then(reply => {
            if (reply) {
                send(reply);
            }
        }).finally(() => answering.delete(answer));
        answering.add(answer);
    }
    // What was asked is finished first: a change is not left halfway.
    await Promise.all(answering);
}
