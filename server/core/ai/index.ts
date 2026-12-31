import { KEYED, type Keyed, type Provider } from '#shared/settings.js';
import { HttpError } from '../errors.js';
import type { StoredSettings } from '../models/settings.js';
import type { AiEngine } from './engines/base-engine.js';
import { ENGINES, KEYED_ENGINES } from './engines/index.js';
import type { Ai } from './types.js';

export { hasClaudeCode } from './engines/claude-code.js';
export { schemaOf, type Ai, type Question } from './types.js';

export function keyOf(settings: StoredSettings, provider: Keyed): string {
    return settings[`${provider}_key`]
        || process.env[KEYED_ENGINES[provider].envKey] || '';
}

export function searchKeyOf(settings: StoredSettings): string {
    return settings.search_key || process.env.TAVILY_API_KEY || '';
}

const isKeyed = (provider: Provider): provider is Keyed =>
    (KEYED as readonly string[]).includes(provider);

const engineFor = (
    settings: StoredSettings, provider: Provider, model = ''
): AiEngine => new ENGINES[provider]({
    key: isKeyed(provider) ? keyOf(settings, provider) : '',
    model,
    url: settings.custom_url,
    searchKey: searchKeyOf(settings)
});

const mainEngine = (settings: StoredSettings): AiEngine =>
    engineFor(settings, settings.provider, settings.model);

export function aiFor(
    settings: StoredSettings, task: 'main' | 'score' = 'main'
): Ai {
    const usesDeepSeek = task === 'score' && settings.deepseek_scores;
    const engine = [
        ...usesDeepSeek ? [engineFor(settings, 'deepseek')] : [],
        mainEngine(settings)
    ].find(({ isReady }) => isReady);
    if (!engine) {
        throw new HttpError('noAi', 409, 'No AI is set up');
    }
    return engine;
}

export function canSearch(settings: StoredSettings): boolean {
    const engine = mainEngine(settings);
    return engine.isReady && engine.canSearch;
}

export const defaultModel = (provider: Provider): string =>
    new ENGINES[provider]().defaultModel;

export const modelsFor = (
    settings: StoredSettings, provider: Provider
): Promise<string[]> => engineFor(settings, provider).models();
