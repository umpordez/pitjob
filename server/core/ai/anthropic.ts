import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { HttpError } from '../errors.js';
import { askForJson, readJson, type Ai, type Question } from './types.js';

export const DEFAULT_MODEL = 'claude-opus-5-5';

// Long searches stop to be picked up again; this many times at most.
const MAX_RESUMES = 8;
// What one researcher may spend, so a search ends.
const MAX_SEARCHES = 30;
const MAX_PAGES = 20;

/**
 * When the model declines a request, the API runs it again on another
 * model in the same call. Only these models take the parameter.
 */
function fallback(model: string) {
    return /^claude-(opus-5|sonnet-5-5|fable-5-[12])/.test(model)
        ? {
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default' as const
        }
        : {};
}

export function fail(err: unknown): never {
    if (err instanceof HttpError) {
        throw err;
    }
    if (err instanceof Anthropic.AuthenticationError) {
        throw new HttpError('aiFailed', 502, 'Claude refused the API key');
    }
    if (err instanceof Anthropic.RateLimitError) {
        throw new HttpError('aiFailed', 502, 'Claude rate limit, try later');
    }
    // The API said no, or there is no key to ask it with.
    if (err instanceof Anthropic.AnthropicError) {
        throw new HttpError('aiFailed', 502, `Claude: ${err.message}`);
    }
    throw err;
}

/** The Claude API. Without a key, the SDK looks in the environment. */
export function anthropic(key: string, model: string): Ai {
    const client = key ? new Anthropic({ apiKey: key }) : new Anthropic();
    const name = model || DEFAULT_MODEL;

    async function search<T>(
        { prompt, schema, effort, signal }: Question<T>
    ): Promise<T> {
        const messages: Anthropic.Beta.BetaMessageParam[] = [
            { role: 'user', content: askForJson(prompt, schema) }
        ];
        let container: string | undefined;

        for (let turn = 0; turn < MAX_RESUMES; turn++) {
            const message = await client.beta.messages.create({
                model: name,
                // Thinking counts toward it, and a search thinks a lot.
                max_tokens: 32000,
                tools: [{
                    type: 'web_search_20260318',
                    name: 'web_search',
                    max_uses: MAX_SEARCHES
                }, {
                    type: 'web_fetch_20260318',
                    name: 'web_fetch',
                    max_uses: MAX_PAGES
                }],
                ...effort && { output_config: { effort } },
                container,
                messages,
                ...fallback(name)
            }, { signal });

            container = message.container?.id ?? container;
            if (message.stop_reason === 'pause_turn') {
                // Sent back as it came, the server picks up where it was.
                messages.push({ role: 'assistant', content: message.content });
                continue;
            }
            if (message.stop_reason === 'refusal') {
                throw new HttpError('aiFailed', 502, 'Claude declined');
            }
            const text = message.content
                .map(block => block.type === 'text' ? block.text : '')
                .join('');
            return readJson(text, schema);
        }
        throw new HttpError('aiFailed', 502, 'The search never finished');
    }

    async function answer<T>(
        { prompt, schema, effort, signal }: Question<T>
    ): Promise<T> {
        const message = await client.beta.messages.parse({
            model: name,
            max_tokens: 16000,
            output_config: {
                format: zodOutputFormat(schema), ...effort && { effort }
            },
            messages: [{ role: 'user', content: prompt }],
            ...fallback(name)
        }, { signal });

        if (message.stop_reason === 'refusal' || !message.parsed_output) {
            throw new HttpError(
                'aiFailed', 502, `Claude stopped: ${message.stop_reason}`
            );
        }
        return message.parsed_output;
    }

    return {
        name: `Claude API (${name})`,
        canSearch: true,
        async ask<T>(question: Question<T>) {
            try {
                return await (question.web
                    ? search(question)
                    : answer(question));
            } catch (err) {
                question.signal?.throwIfAborted();
                console.error('[ai] claude api failed', err);
                fail(err);
            }
        }
    };
}
