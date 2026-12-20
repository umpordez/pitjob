import Anthropic from '@anthropic-ai/sdk';
import { KEYED, type Keyed, type Provider } from '../../../shared/settings.js';
import { HttpError } from '../errors.js';
import type { StoredSettings } from '../models/settings.js';
import { anthropic, DEFAULT_MODEL, fail } from './anthropic.js';
import { chat, CHATS, chatModels } from './chat.js';
import { claudeCode } from './claude-code.js';
import type { Ai } from './types.js';

export type { Ai } from './types.js';

const ENV: Record<Keyed, string> = {
    anthropic: 'ANTHROPIC_API_KEY',
    openai: 'OPENAI_API_KEY',
    gemini: 'GEMINI_API_KEY',
    deepseek: 'DEEPSEEK_API_KEY',
    custom: 'PITJOB_AI_KEY'
};

/** The key from Settings, or from the environment. */
export function keyOf(settings: StoredSettings, provider: Keyed): string {
    return settings[`${provider}_key`] || process.env[ENV[provider]] || '';
}

/** The key of Tavily, from Settings or from the environment. */
export function searchKeyOf(settings: StoredSettings): string {
    return settings.search_key || process.env.TAVILY_API_KEY || '';
}

const isKeyed = (provider: Provider): provider is Keyed =>
    (KEYED as readonly string[]).includes(provider);

/**
 * The AI picked in Settings. Scoring reads many jobs, so it can go to
 * DeepSeek while Claude does what needs the web.
 */
export function aiFor(
    settings: StoredSettings, task: 'main' | 'score' = 'main'
): Ai {
    const { provider, model } = settings;
    const deepseekKey = keyOf(settings, 'deepseek');

    if (task === 'score' && settings.deepseek_scores && deepseekKey) {
        return chat('deepseek', { key: deepseekKey, model: '' });
    }
    if (provider === 'claudeCode') {
        return claudeCode(model);
    }
    if (provider === 'anthropic') {
        // The SDK reads ANTHROPIC_API_KEY on its own.
        return anthropic(settings.anthropic_key, model);
    }
    // A custom server, like one on this computer, may take no key.
    if (
        isKeyed(provider)
        && (keyOf(settings, provider) || provider === 'custom')
    ) {
        return chat(provider, {
            key: keyOf(settings, provider),
            model,
            url: settings.custom_url,
            searchKey: searchKeyOf(settings)
        });
    }
    throw new HttpError('noAi', 409, 'No AI is set up');
}

/** The AI in use can search the web. */
export function canSearch(settings: StoredSettings): boolean {
    try {
        return aiFor(settings).canSearch;
    } catch (err) {
        // None is set up, which is also an answer.
        if (err instanceof HttpError) {
            return false;
        }
        throw err;
    }
}

// Short names the `claude` command takes; empty is its own default.
const CLAUDE_CODE_MODELS = ['fable', 'opus', 'sonnet', 'haiku'];

/** The model used when none is picked; empty when it is not ours to say. */
export function defaultModel(provider: Provider): string {
    if (provider === 'anthropic') {
        return DEFAULT_MODEL;
    }
    return isKeyed(provider) ? CHATS[provider].model : '';
}

/** What can go in "model" for a provider, asked to the provider. */
export async function modelsFor(
    settings: StoredSettings, provider: Provider
): Promise<string[]> {
    if (provider === 'claudeCode') {
        return CLAUDE_CODE_MODELS;
    }
    if (provider === 'anthropic') {
        try {
            const client = new Anthropic({
                apiKey: settings.anthropic_key || undefined
            });
            const ids: string[] = [];
            for await (const model of client.models.list()) {
                ids.push(model.id);
            }
            return ids;
        } catch (err) {
            return fail(err);
        }
    }
    if (isKeyed(provider)) {
        return chatModels(
            provider, keyOf(settings, provider), settings.custom_url
        );
    }
    return [];
}
