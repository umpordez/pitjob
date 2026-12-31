import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { HttpError } from '#core/errors.js';
import { askForJson, readJson, type Question } from '../types.js';
import { AiEngine, type Reply } from './base-engine.js';

const MAX_TURNS = 8;
const MAX_SEARCHES = 30;
const MAX_PAGES = 20;

function fallback(model: string) {
    return /^claude-(opus-5|sonnet-5-5|fable-5-[12])/.test(model)
        ? {
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default' as const
        }
        : {};
}

type Message = Anthropic.Beta.BetaMessage;

const textOf = ({ content }: Message): string => content
    .map(block => block.type === 'text' ? block.text : '').join('');

const replyOf = <T>(turns: Message[], read: () => T): Reply<T> => ({
    model: turns.at(-1)?.model,
    input: turns.reduce((sum, { usage }) => sum + usage.input_tokens
        + (usage.cache_creation_input_tokens ?? 0)
        + (usage.cache_read_input_tokens ?? 0), 0),
    output: turns.reduce((sum, { usage }) => sum + usage.output_tokens, 0),
    said: turns.map(textOf).join('\n\n'),
    read
});

function fail(err: unknown): never {
    if (err instanceof HttpError) {
        throw err;
    }
    if (err instanceof Anthropic.AuthenticationError) {
        throw new HttpError('aiFailed', 502, 'Claude refused the API key');
    }
    if (err instanceof Anthropic.RateLimitError) {
        throw new HttpError('aiFailed', 502, 'Claude rate limit, try later');
    }
    if (err instanceof Anthropic.AnthropicError) {
        throw new HttpError('aiFailed', 502, `Claude: ${err.message}`);
    }
    throw err;
}

export class ClaudeApi extends AiEngine {
    static readonly envKey = 'ANTHROPIC_API_KEY';

    readonly name = 'Claude API';
    readonly defaultModel = 'claude-opus-5-5';
    readonly canSearch = true;

    private get client(): Anthropic {
        return new Anthropic({ apiKey: this.options.key || undefined });
    }

    override async ask<T>(question: Question<T>): Promise<T> {
        try {
            return await super.ask(question);
        } catch (err) {
            question.signal?.throwIfAborted();
            console.error('[ai] claude api failed', err);
            fail(err);
        }
    }

    async search<T>(question: Question<T>): Promise<T> {
        const { prompt, schema } = question;
        return this.logged(question, async () => {
            const messages: Anthropic.Beta.BetaMessageParam[] = [
                { role: 'user', content: askForJson(prompt, schema) }
            ];
            const turns: Message[] = [];
            let container: string | undefined;

            for (let turn = 0; turn < MAX_TURNS; turn++) {
                const message = await this.nextTurn(
                    question, messages, container
                );
                turns.push(message);
                if (message.stop_reason !== 'pause_turn') {
                    return replyOf(turns, () => {
                        if (message.stop_reason === 'refusal') {
                            throw new HttpError(
                                'aiFailed', 502, 'Claude declined'
                            );
                        }
                        return readJson(textOf(message), schema);
                    });
                }
                container = message.container?.id ?? container;
                messages.push({ role: 'assistant', content: message.content });
            }
            throw new HttpError('aiFailed', 502, 'The search never finished');
        });
    }

    async answer<T>(question: Question<T>): Promise<T> {
        const { prompt, schema, effort, signal } = question;
        return this.logged(question, async () => {
            const message = await this.client.beta.messages.parse({
                model: this.model,
                max_tokens: 16000,
                output_config: {
                    format: zodOutputFormat(schema), ...effort && { effort }
                },
                messages: [{ role: 'user', content: prompt }],
                ...fallback(this.model)
            }, { signal });

            return replyOf([message], () => {
                const { stop_reason: why, parsed_output: parsed } = message;
                if (why === 'refusal' || !parsed) {
                    throw new HttpError(
                        'aiFailed', 502, `Claude stopped: ${why}`
                    );
                }
                return parsed;
            });
        });
    }

    private nextTurn(
        { effort, signal }: Question<unknown>,
        messages: Anthropic.Beta.BetaMessageParam[],
        container: string | undefined
    ): Promise<Message> {
        return this.client.beta.messages.create({
            model: this.model,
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
            ...fallback(this.model)
        }, { signal });
    }

    async models(): Promise<string[]> {
        try {
            const ids: string[] = [];
            for await (const model of this.client.models.list()) {
                ids.push(model.id);
            }
            return ids;
        } catch (err) {
            return fail(err);
        }
    }
}
