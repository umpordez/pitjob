import { styleText } from 'node:util';
import type { Knex } from 'knex';
import type { Provider, SettingsChanges } from '../../../shared/settings.js';
import { hasClaudeCode } from '../../core/ai/claude-code.js';
import { SettingsModel } from '../../core/models/settings.js';
import { ask, choose } from './terminal.js';

/** Asks in the terminal which AI to use, and saves the answer. */
export async function askForAi(db: Knex): Promise<void> {
    const settings = new SettingsModel(db);
    const hasClaude = await hasClaudeCode();
    const options: { provider: Provider; label: string }[] = [
        ...hasClaude ? [{
            provider: 'claudeCode' as const,
            label: 'Claude Code on this computer (no key needed)'
        }] : [],
        { provider: 'anthropic', label: 'Claude, with an API key' },
        { provider: 'openai', label: 'ChatGPT, with an API key' },
        { provider: 'gemini', label: 'Gemini, with an API key' },
        {
            provider: 'deepseek',
            label: 'DeepSeek, with an API key (cheaper)'
        },
        {
            provider: 'custom',
            label: 'Another one, by its address (OpenRouter, Ollama...)'
        },
        { provider: 'none', label: 'None for now' }
    ];

    const { provider } = await choose(
        'Which AI reads and searches jobs?', options
    );
    const changes: SettingsChanges = { provider };

    if (provider === 'custom') {
        changes.custom_url = await ask(
            'Address of its API, like http://localhost:11434/v1: '
        );
        changes.model = await ask('Model: ');
    }
    if (provider !== 'none' && provider !== 'claudeCode') {
        changes[`${provider}_key`] = await ask(
            'API key (empty uses the one in the environment): '
        );
    }
    if (provider === 'custom') {
        const key = await ask('Tavily key, to search the web '
            + '(optional, free at https://app.tavily.com): ');
        if (key) {
            changes.search_key = key;
        }
    }
    if (provider === 'claudeCode') {
        changes.model = await ask(
            'Model: opus, sonnet, haiku (empty uses its default): '
        );
    }
    if (provider === 'claudeCode' || provider === 'anthropic') {
        const key = await ask(
            'DeepSeek API key, to score jobs for less (optional): '
        );
        if (key) {
            changes.deepseek_key = key;
            changes.deepseek_scores = true;
        }
    }
    await settings.update(changes);
    console.log(styleText(
        'dim', 'Saved. Change it any time in Settings, or: pitjob setup'
    ));
}
