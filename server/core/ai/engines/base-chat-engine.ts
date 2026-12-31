import { z } from 'zod';
import { HttpError } from '#core/errors.js';
import { first } from '#core/util.js';
import { Researcher } from '../web-search/researcher.js';
import type { WebSearch } from '../web-search/base-search-api.js';
import { Tavily } from '../web-search/tavily.js';
import { askForJson, readJson, type Question } from '../types.js';
import { AiEngine, tokenCount } from './base-engine.js';

const reply = z.object({
    model: z.string().nullish().catch(null),
    choices: z.array(z.object({
        message: z.object({ content: z.string() })
    })).min(1),
    usage: z.object({
        prompt_tokens: tokenCount, completion_tokens: tokenCount
    }).nullish().catch(null)
});

export const outputPart = z.object({
    type: z.string(),
    content: z.array(z.object({ text: z.string().nullish() })).nullish()
});

export const textOf = (
    parts: z.infer<typeof outputPart>[], wanted: string
): string => parts.filter(({ type }) => type === wanted)
    .flatMap(({ content }) => content ?? [])
    .map(({ text }) => text ?? '').join('');

const NOT_CHAT = new RegExp([
    'embed', 'whisper', 'tts', 'dall-e', 'image', 'audio', 'realtime',
    'moderation', 'transcribe', 'sora', 'veo', 'davinci', 'babbage'
].join('|'), 'i');

const modelList = z.object({ data: z.array(z.object({ id: z.string() })) });

export abstract class ChatEngine extends AiEngine {
    protected abstract readonly url: string;

    override get isReady(): boolean {
        return !!this.key;
    }

    get canSearch(): boolean {
        return !!this.webSearch;
    }

    protected get key(): string {
        return this.options.key ?? '';
    }

    protected get webSearch(): WebSearch | undefined {
        const { searchKey } = this.options;
        return searchKey ? new Tavily(searchKey) : undefined;
    }

    async answer<T>(question: Question<T>): Promise<T> {
        const { prompt, schema, signal } = question;
        if (!this.model) {
            throw new HttpError('noAi', 409, `${this.name} needs a model`);
        }
        return this.logged(question, async () => {
            const data = await this.call(`${this.url}/chat/completions`, {
                method: 'POST',
                signal,
                body: JSON.stringify({
                    model: this.model,
                    response_format: { type: 'json_object' },
                    messages: [{
                        role: 'user', content: askForJson(prompt, schema)
                    }]
                })
            });
            const { choices, usage, model } = reply.parse(data);
            const { content } = first(choices, 'choice').message;
            return {
                said: content,
                model,
                input: usage?.prompt_tokens ?? 0,
                output: usage?.completion_tokens ?? 0,
                read: () => readJson(content, schema)
            };
        });
    }

    async search<T>(question: Question<T>): Promise<T> {
        return this.webSearch
            ? new Researcher(this, this.webSearch, question).run()
            : this.answer(question);
    }

    async models(): Promise<string[]> {
        const data = await this.call(`${this.url}/models`, {
            signal: AbortSignal.timeout(15_000)
        });
        return modelList.parse(data).data
            .map(({ id }) => id.replace(/^models\//, ''))
            .filter(id => !NOT_CHAT.test(id)).sort();
    }

    protected async call(
        url: string, init: RequestInit,
        headers: Record<string, string> = this.key
            ? { Authorization: `Bearer ${this.key}` }
            : {}
    ): Promise<unknown> {
        let response: Response;
        try {
            response = await fetch(url, {
                ...init,
                headers: { 'Content-Type': 'application/json', ...headers }
            });
        } catch (err) {
            if (init.signal?.aborted) {
                throw err;
            }
            console.error('[ai]', url, err);
            throw new HttpError(
                'aiFailed', 502, `${this.name} did not answer at ${url}`
            );
        }
        if (!response.ok) {
            const why = `${this.name}: ${response.status} `
                + this.clean(await response.text()).slice(0, 300);
            console.error('[ai]', why);
            throw new HttpError('aiFailed', 502, why);
        }
        return response.json();
    }
}
