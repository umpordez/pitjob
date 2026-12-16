import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import type { ChatEvent } from '../../../../shared/chat.js';
import { converse } from '../agent/agent.js';
import { makeTools } from '../agent/tools.js';
import { aiFor } from '../../../core/ai/index.js';
import { HttpError } from '../../../core/errors.js';
import type { Jobhunter } from '../../../core/jobhunter.js';
import { ChatModel } from '../../../core/models/chats.js';
import { JobModel } from '../../../core/models/jobs.js';
import { ProfileModel } from '../../../core/models/profile.js';
import { SettingsModel } from '../../../core/models/settings.js';
import { errorText } from '../../../core/util.js';

const params = z.object({ id: z.uuid() });

const chatInput = z.object({
    text: z.string().trim().min(1).max(20_000),
    job_id: z.uuid().optional()
});

/** Mounted on /api/chats: the assistant that knows the saved jobs. */
export function chatRoutes(db: Knex, jobhunter: Jobhunter): Router {
    const router = Router();
    const chats = new ChatModel(db);
    const jobs = new JobModel(db);
    const profiles = new ProfileModel(db);
    const settings = new SettingsModel(db);
    const tools = makeTools(db, jobhunter);

    router.get('/', async (_req, res) => {
        res.json({ ok: true, rows: await chats.list(50) });
    });

    router.post('/', async (_req, res) => {
        res.status(201).json({ ok: true, chat: await chats.create() });
    });

    router.get('/:id', async (req, res) => {
        const { id } = params.parse(req.params);
        res.json({
            ok: true,
            chat: await chats.get(id),
            messages: await chats.messages(id)
        });
    });

    router.delete('/:id', async (req, res) => {
        await chats.remove(params.parse(req.params).id);
        res.json({ ok: true });
    });

    // An answer takes from seconds to minutes, so it comes as one JSON
    // per line, a ChatEvent, while it happens. Closing the connection
    // stops it.
    router.post('/:id/messages', async (req, res) => {
        const { id } = params.parse(req.params);
        const { text, job_id } = chatInput.parse(req.body);
        // What can be refused is refused before the stream starts.
        const ai = aiFor(await settings.get());
        await chats.get(id);
        const history = await chats.messages(id);
        const conversation = {
            profile: await profiles.get(),
            history,
            text,
            job: job_id ? await jobs.get(job_id) : undefined,
            counts: await jobs.counts()
        };
        await chats.add(id, 'user', text);

        const abort = new AbortController();
        res.on('close', () => abort.abort());
        res.type('application/x-ndjson');
        const send = (event: ChatEvent) => {
            if (!res.writableEnded && !abort.signal.aborted) {
                res.write(`${JSON.stringify(event)}\n`);
            }
        };
        try {
            const answer = await converse(
                ai, tools, conversation, abort.signal, {
                    doing: (tool, detail) =>
                        send({ type: 'doing', tool, detail }),
                    step: step => send({ type: 'step', step })
                }
            );
            send({
                type: 'message',
                message: await chats.add(
                    id, 'assistant', answer.text, answer.steps
                )
            });
        } catch (err) {
            if (!abort.signal.aborted) {
                console.error('[chat] failed', err);
                send({
                    type: 'error',
                    code: err instanceof HttpError ? err.code : 'internal',
                    detail: errorText(err)
                });
            }
        }
        res.end();
    });

    return router;
}
