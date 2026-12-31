import { setTimeout } from 'node:timers/promises';
import { z } from 'zod';
import { HttpError } from '#core/errors.js';
import { askForJson, readJson, type Question } from '../types.js';
import { ChatEngine } from './base-chat-engine.js';
import { tokenCount } from './base-engine.js';

const MAX_SEARCHES = 50;
const POLL_INTERVAL = 3000;

const searched = z.object({
    model: z.string().nullish().catch(null),
    id: z.string(),
    status: z.string(),
    error: z.object({ message: z.string() }).nullish(),
    output: z.array(z.object({
        type: z.string(),
        content: z.array(z.object({ text: z.string().nullish() })).nullish()
    })).default([]),
    usage: z.object({
        input_tokens: tokenCount, output_tokens: tokenCount
    }).nullish().catch(null)
});

type Searched = z.infer<typeof searched>;

export class ChatGpt extends ChatEngine {
    static readonly envKey = 'OPENAI_API_KEY';

    readonly name = 'ChatGPT';
    readonly defaultModel = 'gpt-6.3-astra';
    protected readonly url = 'https://api.openai.com/v1';

    override get canSearch(): boolean {
        return true;
    }

    override async search<T>(question: Question<T>): Promise<T> {
        return this.logged(question, async () => {
            const { model, usage, status, error, output } =
                await this.searchInBackground(question);
            const text = output.filter(({ type }) => type === 'message')
                .flatMap(({ content }) => content ?? [])
                .map(one => one.text ?? '').join('');
            return {
                model,
                said: text,
                input: usage?.input_tokens ?? 0,
                output: usage?.output_tokens ?? 0,
                read: () => {
                    if (status !== 'completed') {
                        throw new HttpError('aiFailed', 502,
                            `${this.name}: ${error?.message ?? status}`);
                    }
                    return readJson(text, question.schema);
                }
            };
        });
    }

    private async searchInBackground(
        { prompt, schema, effort, signal }: Question<unknown>
    ): Promise<Searched> {
        const at = `${this.url}/responses`;
        let answer = searched.parse(await this.call(at, {
            method: 'POST',
            signal,
            body: JSON.stringify({
                model: this.model,
                input: askForJson(prompt, schema),
                tools: [{ type: 'web_search' }],
                max_tool_calls: MAX_SEARCHES,
                background: true,
                ...effort && { reasoning: { effort } }
            })
        }));
        try {
            while (['queued', 'in_progress'].includes(answer.status)) {
                await setTimeout(POLL_INTERVAL, undefined, { signal });
                answer = searched.parse(
                    await this.call(`${at}/${answer.id}`, { signal })
                );
            }
        } catch (err) {
            if (signal?.aborted) {
                await this.call(`${at}/${answer.id}/cancel`, {
                    method: 'POST'
                }).catch(error => console.warn('[ai] cancel failed', error));
            }
            throw err;
        }
        return answer;
    }
}
