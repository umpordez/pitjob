import { setTimeout } from 'node:timers/promises';
import { z } from 'zod';
import type { Keyed } from '../../../../shared/settings.js';
import { HttpError } from '../../errors.js';
import { first, withoutKey } from '../../util.js';
import { deepseekSearch, tavily, type WebSearch } from '../web-search/apis.js';
import { research } from '../web-search/researcher.js';
import { askForJson, readJson, type Ai, type Question } from '../types.js';

type Chat = Exclude<Keyed, 'anthropic'>;

export const CHATS: Record<Chat, {
    name: string; url: string; model: string;
}> = {
    openai: {
        name: 'ChatGPT', url: 'https://api.openai.com/v1',
        model: 'gpt-6.3-astra'
    },
    gemini: {
        name: 'Gemini',
        url: 'https://generativelanguage.googleapis.com/v1beta/openai',
        model: 'gemini-4-hydrogen'
    },
    deepseek: {
        name: 'DeepSeek', url: 'https://api.deepseek.com',
        model: 'deepseek-flash'
    },
    custom: { name: 'Custom AI', url: '', model: '' }
};

const reply = z.object({
    choices: z.array(z.object({
        message: z.object({ content: z.string() })
    })).min(1)
});

const NOT_CHAT = new RegExp([
    'embed', 'whisper', 'tts', 'dall-e', 'image', 'audio', 'realtime',
    'moderation', 'transcribe', 'sora', 'veo', 'davinci', 'babbage'
].join('|'), 'i');

const modelList = z.object({ data: z.array(z.object({ id: z.string() })) });

async function call(
    name: string, url: string, key: string, init: RequestInit,
    headers: Record<string, string> = {}
): Promise<unknown> {
    let response: Response;
    try {
        response = await fetch(url, {
            ...init,
            headers: {
                'Content-Type': 'application/json',
                ...key && { Authorization: `Bearer ${key}` },
                ...headers
            }
        });
    } catch (err) {
        if (init.signal?.aborted) {
            throw err;
        }
        console.error('[ai]', url, err);
        throw new HttpError(
            'aiFailed', 502, `${name} did not answer at ${url}`
        );
    }
    if (!response.ok) {
        const secret = key || headers['x-goog-api-key'] || '';
        const why = `${name}: ${response.status} `
            + withoutKey(await response.text(), secret).slice(0, 300);
        console.error('[ai]', why);
        throw new HttpError('aiFailed', 502, why);
    }
    return response.json();
}

function base(kind: Chat, url: string): string {
    const address = (CHATS[kind].url || url).replace(/\/+$/, '');
    if (!address) {
        throw new HttpError('noAi', 409, 'The custom AI has no address');
    }
    return address;
}

const openaiAnswer = z.object({
    id: z.string(),
    status: z.string(),
    error: z.object({ message: z.string() }).nullish(),
    output: z.array(z.object({
        type: z.string(),
        content: z.array(z.object({ text: z.string().nullish() })).nullish()
    })).default([])
});

const MAX_SEARCHES = 50;
const POLL = 3000;

async function askOpenai(
    key: string, model: string, prompt: string,
    effort: Question<unknown>['effort'], signal?: AbortSignal
): Promise<string> {
    const { name, url } = CHATS.openai;
    const at = `${url}/responses`;
    let answer = openaiAnswer.parse(await call(name, at, key, {
        method: 'POST',
        signal,
        body: JSON.stringify({
            model,
            input: prompt,
            tools: [{ type: 'web_search' }],
            max_tool_calls: MAX_SEARCHES,
            background: true,
            ...effort && { reasoning: { effort } }
        })
    }));
    try {
        while (['queued', 'in_progress'].includes(answer.status)) {
            await setTimeout(POLL, undefined, { signal });
            answer = openaiAnswer.parse(
                await call(name, `${at}/${answer.id}`, key, { signal })
            );
        }
    } catch (err) {
        if (signal?.aborted) {
            await call(name, `${at}/${answer.id}/cancel`, key, {
                method: 'POST'
            }).catch(error => console.warn('[ai] cancel failed', error));
        }
        throw err;
    }
    if (answer.status !== 'completed') {
        throw new HttpError('aiFailed', 502,
            `${name}: ${answer.error?.message ?? answer.status}`);
    }
    return answer.output.filter(({ type }) => type === 'message')
        .flatMap(({ content }) => content ?? [])
        .map(({ text }) => text ?? '').join('');
}

const geminiAnswer = z.object({
    steps: z.array(z.object({
        type: z.string(),
        content: z.array(z.object({ text: z.string().nullish() })).nullish()
    }))
});

async function askGemini(
    key: string, model: string, prompt: string, signal?: AbortSignal
): Promise<string> {
    const data = await call(
        CHATS.gemini.name,
        'https://generativelanguage.googleapis.com/v1beta/interactions', '', {
            method: 'POST',
            signal,
            body: JSON.stringify({
                model,
                input: prompt,
                tools: [{ type: 'google_search' }, { type: 'url_context' }]
            })
        }, { 'x-goog-api-key': key, 'Api-Revision': '2026-05-20' }
    );
    return geminiAnswer.parse(data).steps
        .filter(({ type }) => type === 'model_output')
        .flatMap(({ content }) => content ?? [])
        .map(({ text }) => text ?? '').join('');
}

function webSearchFor(
    kind: Chat, key: string, searchKey: string
): WebSearch | undefined {
    if (kind === 'deepseek') {
        return deepseekSearch(key);
    }
    return searchKey ? tavily(searchKey) : undefined;
}

export function chat(kind: Chat, {
    key, model: picked, url = '', searchKey = ''
}: {
    key: string;
    model: string;
    url?: string;
    searchKey?: string;
}): Ai {
    const { name } = CHATS[kind];
    const model = picked || CHATS[kind].model;
    const webSearch = webSearchFor(kind, key, searchKey);
    const onTheirSide = kind === 'openai' || kind === 'gemini';

    return {
        name,
        canSearch: onTheirSide || !!webSearch,
        async ask<T>(question: Question<T>): Promise<T> {
            const { prompt, schema, effort, signal, web } = question;
            if (!model) {
                throw new HttpError('noAi', 409, `${name} needs a model`);
            }
            if (web && onTheirSide) {
                const asked = askForJson(prompt, schema);
                return readJson(await (kind === 'openai'
                    ? askOpenai(key, model, asked, effort, signal)
                    : askGemini(key, model, asked, signal)), schema);
            }
            if (web && webSearch) {
                return research(
                    next => this.ask(next),
                    webSearch,
                    { ...question, web: false }
                );
            }
            const data = await call(
                name, `${base(kind, url)}/chat/completions`, key, {
                    method: 'POST',
                    signal,
                    body: JSON.stringify({
                        model,
                        response_format: { type: 'json_object' },
                        messages: [{
                            role: 'user',
                            content: askForJson(prompt, schema)
                        }]
                    })
                }
            );
            const { choices } = reply.parse(data);
            return readJson(
                first(choices, 'choice').message.content, schema
            );
        }
    };
}

export async function chatModels(
    kind: Chat, key: string, url = ''
): Promise<string[]> {
    const data = await call(
        CHATS[kind].name, `${base(kind, url)}/models`, key,
        { signal: AbortSignal.timeout(15_000) }
    );
    return modelList.parse(data).data
        .map(({ id }) => id.replace(/^models\//, ''))
        .filter(id => !NOT_CHAT.test(id)).sort();
}
