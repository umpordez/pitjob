import { Router } from 'express';
import type { Knex } from 'knex';
import type { Setup } from '../../../../shared/setup.js';
import { hasClaudeCode } from '../../../core/ai/claude-code.js';
import { HuntModel } from '../../../core/models/hunts.js';
import { JobModel } from '../../../core/models/jobs.js';
import { isFilled, ProfileModel } from '../../../core/models/profile.js';
import { SettingsModel } from '../../../core/models/settings.js';

/** Mounted on /api/setup: what the first-run wizard starts from. */
export function setupRoutes(db: Knex): Router {
    const router = Router();
    const profiles = new ProfileModel(db);
    const settings = new SettingsModel(db);
    const jobs = new JobModel(db);
    const hunts = new HuntModel(db);

    router.get('/', async (_req, res) => {
        const { provider } = await settings.get();
        const found = {
            claude_code: await hasClaudeCode(),
            anthropic_key: !!process.env.ANTHROPIC_API_KEY,
            openai_key: !!process.env.OPENAI_API_KEY,
            gemini_key: !!process.env.GEMINI_API_KEY,
            deepseek_key: !!process.env.DEEPSEEK_API_KEY
        };
        // Claude first: it is the one that can search the web.
        const suggested = found.claude_code
            ? 'claudeCode'
            : found.anthropic_key
                ? 'anthropic'
                : found.openai_key
                    ? 'openai'
                    : found.gemini_key
                        ? 'gemini'
                        : found.deepseek_key ? 'deepseek' : 'none';
        const setup: Setup = {
            has_ai: provider !== 'none',
            has_profile: isFilled(await profiles.get()),
            has_jobs: await jobs.any(),
            has_hunted: await hunts.any(),
            found,
            suggested
        };
        res.json({ ok: true, setup });
    });

    return router;
}
