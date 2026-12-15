import readline from 'node:readline/promises';
import { styleText } from 'node:util';
import type { Knex } from 'knex';
import type { Provider, SettingsChanges } from '../shared/settings.js';
import { hasClaudeCode } from './ai/claude-code.js';
import { SettingsModel } from './models/settings.js';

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
        { provider: 'openai', label: 'ChatGPT, with an API key (no web search)' },
        { provider: 'gemini', label: 'Gemini, with an API key (no web search)' },
        {
            provider: 'deepseek',
            label: 'DeepSeek, with an API key (cheaper, no web search)'
        },
        {
            provider: 'custom',
            label: 'Another one, by its address (OpenRouter, Ollama...)'
        },
        { provider: 'none', label: 'None for now' }
    ];

    const terminal = readline.createInterface({
        input: process.stdin, output: process.stdout
    });
    try {
        console.log('');
        console.log(styleText('bold', 'Which AI reads and searches jobs?'));
        options.forEach(({ label }, at) => {
            console.log(`  ${at + 1}) ${label}`);
        });
        const picked = Number(await terminal.question('> [1] ') || 1);
        const { provider } = options[picked - 1] ?? options[0];
        const changes: SettingsChanges = { provider };

        if (provider === 'custom') {
            changes.custom_url = (await terminal.question(
                'Address of its API, like http://localhost:11434/v1: '
            )).trim();
            changes.model = (await terminal.question('Model: ')).trim();
        }
        if (provider !== 'none' && provider !== 'claudeCode') {
            changes[`${provider}_key`] = (await terminal.question(
                'API key (empty uses the one in the environment): '
            )).trim();
        }
        if (provider === 'claudeCode') {
            changes.model = (await terminal.question(
                'Model: opus, sonnet, haiku (empty uses its default): '
            )).trim();
        }
        if (provider === 'claudeCode' || provider === 'anthropic') {
            const key = (await terminal.question(
                'DeepSeek API key, to score jobs for less (optional): '
            )).trim();
            if (key) {
                changes.deepseek_key = key;
                changes.deepseek_scores = true;
            }
        }
        await settings.update(changes);
        console.log(styleText(
            'dim', 'Saved. Change it any time in Settings, or: pitjob setup'
        ));
    } finally {
        terminal.close();
    }
}
