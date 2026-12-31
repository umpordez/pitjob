import { z } from 'zod';
import { askForJson, readJson, type Question } from '../types.js';
import { ChatEngine } from './base-chat-engine.js';
import { tokenCount } from './base-engine.js';

const API = 'https://generativelanguage.googleapis.com/v1beta';

const searched = z.object({
    model: z.string().nullish().catch(null),
    steps: z.array(z.object({
        type: z.string(),
        content: z.array(z.object({ text: z.string().nullish() })).nullish()
    })),
    usage: z.object({
        total_input_tokens: tokenCount,
        total_tool_use_tokens: tokenCount,
        total_output_tokens: tokenCount,
        total_thought_tokens: tokenCount
    }).nullish().catch(null)
});

export class Gemini extends ChatEngine {
    static readonly envKey = 'GEMINI_API_KEY';

    readonly name = 'Gemini';
    readonly defaultModel = 'gemini-4-hydrogen';
    protected readonly url = `${API}/openai`;

    override get canSearch(): boolean {
        return true;
    }

    override async search<T>(question: Question<T>): Promise<T> {
        const { prompt, schema, signal } = question;
        return this.logged(question, async () => {
            const data = await this.call(`${API}/interactions`, {
                method: 'POST',
                signal,
                body: JSON.stringify({
                    model: this.model,
                    input: askForJson(prompt, schema),
                    tools: [{ type: 'google_search' }, { type: 'url_context' }]
                })
            }, { 'x-goog-api-key': this.key, 'Api-Revision': '2026-05-20' });
            const { steps, usage, model } = searched.parse(data);
            const text = steps.filter(({ type }) => type === 'model_output')
                .flatMap(({ content }) => content ?? [])
                .map(one => one.text ?? '').join('');
            return {
                model,
                said: text,
                input: (usage?.total_input_tokens ?? 0)
                    + (usage?.total_tool_use_tokens ?? 0),
                output: (usage?.total_output_tokens ?? 0)
                    + (usage?.total_thought_tokens ?? 0),
                read: () => readJson(text, schema)
            };
        });
    }
}
