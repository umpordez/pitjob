import type { Response } from 'express';
import type { ChatEvent } from '../../../../shared/chat.js';
import { HttpError } from '../../../core/errors.js';

type Send = (event: ChatEvent) => void;

interface Running {
    abort: AbortController;
    /** So far, for who arrives in the middle. */
    events: ChatEvent[];
    readers: Set<Response>;
}

/**
 * The answers being prepared. They belong to the conversation and not to
 * the page that asked: closing or reloading it does not lose one, and
 * any page can follow it from the start.
 */
export class Answers {
    private readonly running = new Map<string, Running>();

    has(chatId: string): boolean {
        return this.running.has(chatId);
    }

    /**
     * `work` tells its steps, and resolves to how it ended. Throws when
     * the conversation already has an answer on its way.
     */
    start(
        chatId: string,
        work: (send: Send, signal: AbortSignal) => Promise<ChatEvent>
    ): void {
        if (this.has(chatId)) {
            throw new HttpError('busy', 409, 'It is still answering');
        }
        const one: Running = {
            abort: new AbortController(), events: [], readers: new Set()
        };
        this.running.set(chatId, one);
        const send: Send = event => {
            one.events.push(event);
            for (const reader of one.readers) {
                write(reader, event);
            }
        };
        void work(send, one.abort.signal).then(end => {
            // First, so that who reads the end can ask again.
            this.running.delete(chatId);
            send(end);
            for (const reader of one.readers) {
                reader.end();
            }
        });
    }

    /** One JSON per line, a ChatEvent, as they happen. */
    follow(chatId: string, res: Response): void {
        const one = this.running.get(chatId);
        if (!one) {
            throw new HttpError('notFound', 404);
        }
        res.type('application/x-ndjson');
        res.flushHeaders();
        one.events.forEach(event => write(res, event));
        one.readers.add(res);
        res.on('close', () => one.readers.delete(res));
    }

    stop(chatId: string): void {
        this.running.get(chatId)?.abort.abort();
    }
}

function write(res: Response, event: ChatEvent): void {
    if (!res.writableEnded && !res.destroyed) {
        res.write(`${JSON.stringify(event)}\n`);
    }
}
