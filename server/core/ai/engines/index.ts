import type { Keyed, Provider } from '../../../shared/settings.js';
import { ChatGpt } from './chatgpt.js';
import { ClaudeApi } from './claude-api.js';
import { ClaudeCode } from './claude-code.js';
import { CustomAi } from './custom.js';
import { DeepSeek } from './deepseek.js';
import type { AiEngine, EngineOptions } from './engine.js';
import { Gemini } from './gemini.js';
import { NoAi } from './none.js';

type Engine = new (options?: EngineOptions) => AiEngine;

export const KEYED_ENGINES: Record<Keyed, Engine & { envKey: string }> = {
    anthropic: ClaudeApi,
    openai: ChatGpt,
    gemini: Gemini,
    deepseek: DeepSeek,
    custom: CustomAi
};

export const ENGINES: Record<Provider, Engine> = {
    none: NoAi,
    claudeCode: ClaudeCode,
    ...KEYED_ENGINES
};
