import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { converse } from '../agent/agent.js';
import { Answers } from '../agent/answers.js';
import { aiFor } from '#core/ai/index.js';
import { HttpError } from '#core/errors.js';
import type { JobhunterClient } from '#core/jobhunter-client.js';
import { ChatModel } from '#core/models/chats.js';
import { JobModel } from '#core/models/jobs.js';
import { ProfileModel } from '#core/models/profile.js';
import { SettingsModel } from '#core/models/settings.js';
import { StatsModel } from '#core/models/stats.js';
import { makeCommands } from '#core/ai/commands/index.js';
import { errorText } from '#core/util.js';
import { idOf } from '#apps/shared/http-app.js';

const chatInput = z.object({
    text: z.string().trim().min(1).max(20_000),
    job_id: z.uuid().optional()
});

export function chatRoutes(db: Knex, jobhunter: JobhunterClient): Router {
    const router = Router();
    const chats = new ChatModel(db);
    const jobs = new JobModel(db);
    const profiles = new ProfileModel(db);
    const settings = new SettingsModel(db);
    const commands = makeCommands(db, jobhunter);
    const answers = new Answers();

    router.get('/', async (_req, res) => {
        const rows = await chats.list(200);
        res.json({
            ok: true,
            rows: rows.map(row => ({ ...row, working: answers.has(row.id) }))
        });
    });

    router.post('/', async (_req, res) => {
        res.status(201).json({ ok: true, chat: await chats.create() });
    });

    router.get('/:id', async (req, res) => {
        const id = idOf(req);
        res.json({
            ok: true,
            chat: await chats.get(id),
            messages: await chats.messages(id)
        });
    });

    router.delete('/:id', async (req, res) => {
        const id = idOf(req);
        answers.stop(id);
        await chats.remove(id);
        res.json({ ok: true });
    });

    router.post('/:id/messages', async (req, res) => {
        const id = idOf(req);
        const { text, job_id } = chatInput.parse(req.body);
        const ai = aiFor(await settings.get());
        await chats.get(id);
        const history = await chats.messages(id);
        const last = history.at(-1);
        const isAgain = last?.role === 'user' && last.text === text;
        const conversation = {
            profile: await profiles.get(),
            history: isAgain ? history.slice(0, -1) : history,
            text,
            job: job_id ? await jobs.get(job_id) : undefined,
            counts: await new StatsModel(db).countByStatus()
        };

        answers.start(id, async (send, signal) => {
            try {
                if (!isAgain) {
                    await chats.add(id, 'user', text);
                }
                const answer = await converse(
                    ai, commands, conversation, signal, {
                        doing: (tool, detail) =>
                            send({ type: 'doing', tool, detail }),
                        step: step => send({ type: 'step', step })
                    }
                );
                return {
                    type: 'message',
                    message: await chats.add(
                        id, 'assistant', answer.text, answer.steps
                    )
                };
            } catch (err) {
                if (signal.aborted) {
                    return { type: 'stopped' };
                }
                console.error('[chat] failed', err);
                return {
                    type: 'error',
                    code: err instanceof HttpError ? err.code : 'internal',
                    detail: errorText(err)
                };
            }
        });
        answers.follow(id, res);
    });

    router.get('/:id/messages', (req, res) => {
        answers.follow(idOf(req), res);
    });

    router.post('/:id/stop', (req, res) => {
        answers.stop(idOf(req));
        res.json({ ok: true });
    });

    return router;
}
