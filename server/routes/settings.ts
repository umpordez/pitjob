import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { PROVIDERS } from '../../shared/settings.js';
import { aiFor, modelsFor } from '../ai/index.js';
import { SettingsModel } from '../models/settings.js';

const key = z.string().trim().max(300);

const changes = z.object({
    provider: z.enum(PROVIDERS),
    model: z.string().trim().max(100),
    deepseek_scores: z.boolean(),
    sources: z.array(z.string().max(60)).max(100),
    boards: z.string().max(10_000),
    auto_hours: z.number().int().min(0).max(168),
    custom_url: z.union([z.literal(''), z.url({ protocol: /^https?$/ })]),
    anthropic_key: key,
    openai_key: key,
    gemini_key: key,
    deepseek_key: key,
    custom_key: key
}).partial();

const modelsQuery = z.object({ provider: z.enum(PROVIDERS) });

const hello = z.object({ answer: z.string() });

/** Mounted on /api/settings. */
export function settingsRoutes(db: Knex): Router {
    const router = Router();
    const settings = new SettingsModel(db);

    router.get('/', async (_req, res) => {
        const stored = await settings.get();
        res.json({ ok: true, settings: await settings.show(stored) });
    });

    router.patch('/', async (req, res) => {
        const stored = await settings.update(changes.parse(req.body));
        res.json({ ok: true, settings: await settings.show(stored) });
    });

    // The models the saved key can use, to pick from in Settings.
    router.get('/models', async (req, res) => {
        const { provider } = modelsQuery.parse(req.query);
        const models = await modelsFor(await settings.get(), provider);
        res.json({ ok: true, models });
    });

    // One small question, to see the key and the model work.
    router.post('/test', async (_req, res) => {
        const ai = aiFor(await settings.get());
        const { answer } = await ai.ask({
            prompt: 'Say hello in five words or fewer.', schema: hello
        });
        res.json({ ok: true, answer: `${ai.name}: ${answer}` });
    });

    return router;
}
