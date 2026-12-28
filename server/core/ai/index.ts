import Anthropic from '@anthropic-ai/sdk';
import { KEYED, type Keyed, type Provider } from '../../../shared/settings.js';
import { HttpError } from '../errors.js';
import type { StoredSettings } from '../models/settings.js';
import { anthropic, DEFAULT_MODEL, fail } from './engines/anthropic.js';
import { chat, CHATS, chatModels } from './engines/chat.js';
import { claudeCode } from './engines/claude-code.js';
import type { Ai } from './types.js';

export { hasClaudeCode } from './engines/claude-code.js';
export { schemaOf, type Ai, type Question } from './types.js';

const ENV: Record<Keyed, string> = {
    anthropic: 'ANTHROPIC_API_KEY',
    openai: 'OPENAI_API_KEY',
    gemini: 'GEMINI_API_KEY',
    deepseek: 'DEEPSEEK_API_KEY',
    custom: 'PITJOB_AI_KEY'
};

export function keyOf(settings: StoredSettings, provider: Keyed): string {
    return settings[`${provider}_key`] || process.env[ENV[provider]] || '';
}

export function searchKeyOf(settings: StoredSettings): string {
    return settings.search_key || process.env.TAVILY_API_KEY || '';
}

const isKeyed = (provider: Provider): provider is Keyed =>
    (KEYED as readonly string[]).includes(provider);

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
        return anthropic(settings.anthropic_key, model);
    }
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

export function canSearch(settings: StoredSettings): boolean {
    try {
        return aiFor(settings).canSearch;
    } catch (err) {
        if (err instanceof HttpError) {
            return false;
        }
        throw err;
    }
}

const CLAUDE_CODE_MODELS = ['fable', 'opus', 'sonnet', 'haiku'];

export function defaultModel(provider: Provider): string {
    if (provider === 'anthropic') {
        return DEFAULT_MODEL;
    }
    return isKeyed(provider) ? CHATS[provider].model : '';
}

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
