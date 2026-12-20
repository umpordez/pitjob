import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { LOCALES } from '../../../../shared/locales.js';
import { KEYED, PROVIDERS } from '../../../../shared/settings.js';
import { aiFor, defaultModel, modelsFor } from '../../../core/ai/index.js';
import { SettingsModel } from '../../../core/models/settings.js';
import { findBoards } from '../../../core/sources/index.js';

const key = z.string().trim().max(300);

const address = z.union([z.literal(''), z.url({ protocol: /^https?$/ })]);

const changes = z.object({
    provider: z.enum(PROVIDERS),
    model: z.string().trim().max(100),
    deepseek_scores: z.boolean(),
    sources: z.array(z.string().max(60)).max(100),
    // Every search adds the boards it came across: it gets long.
    boards: z.string().max(100_000),
    auto_hours: z.number().int().min(0).max(168),
    locale: z.enum(LOCALES),
    custom_url: address,
    anthropic_key: key,
    openai_key: key,
    gemini_key: key,
    deepseek_key: key,
    custom_key: key,
    search_key: key
}).partial();

const modelsQuery = z.object({ provider: z.enum(PROVIDERS) });

const connection = z.object({
    provider: z.enum(KEYED),
    key: key.default(''),
    custom_url: address.default(''),
    /** Make it the AI of the app, and not only keep its key. */
    use: z.boolean(),
    /** Keep it without asking: some servers list no models. */
    unchecked: z.boolean().default(false)
});

const boardQuery = z.object({ text: z.string().trim().min(2).max(300) });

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
        res.json({ ok: true, models, fallback: defaultModel(provider) });
    });

    // Keeps a key only after the provider took it, so a wrong one never
    // replaces the AI that works.
    router.post('/connect', async (req, res) => {
        const { provider, key, custom_url, use, unchecked } =
            connection.parse(req.body);
        const stored = await settings.get();
        const next = {
            ...key && { [`${provider}_key`]: key },
            ...provider === 'custom' && { custom_url }
        };
        if (!unchecked) {
            await modelsFor({ ...stored, ...next }, provider);
        }
        // A server of your own has no default model: picking one is
        // what puts it to use.
        const switches = use && provider !== 'custom'
            && provider !== stored.provider;
        const updated = await settings.update({
            ...next, ...switches && { provider, model: '' }
        });
        res.json({ ok: true, settings: await settings.show(updated) });
    });

    // What each site and company has brought, to see which are worth it.
    router.get('/sources', async (_req, res) => {
        res.json({ ok: true, sources: await settings.sourceStats() });
    });

    router.get('/boards', async (req, res) => {
        const { text } = boardQuery.parse(req.query);
        const boards = await findBoards(text, AbortSignal.timeout(15_000));
        res.json({ ok: true, boards });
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
