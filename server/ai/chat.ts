import { z } from 'zod';
import type { Keyed } from '../../shared/settings.js';
import { HttpError } from '../errors.js';
import { askForJson, readJson, type Ai, type Question } from './types.js';

// ChatGPT, Gemini, DeepSeek and most others answer to the same chat
// API, each at its own address. None of them searches the web here.

type Chat = Exclude<Keyed, 'anthropic'>;

export const CHATS: Record<Chat, {
    name: string; url: string; model: string;
}> = {
    openai: {
        name: 'ChatGPT', url: 'https://api.openai.com/v1', model: 'gpt-5'
    },
    gemini: {
        name: 'Gemini',
        url: 'https://generativelanguage.googleapis.com/v1beta/openai',
        model: 'gemini-2.5-flash'
    },
    deepseek: {
        name: 'DeepSeek', url: 'https://api.deepseek.com',
        model: 'deepseek-chat'
    },
    // The address and the model come from Settings.
    custom: { name: 'Custom AI', url: '', model: '' }
};

const reply = z.object({
    choices: z.array(z.object({
        message: z.object({ content: z.string() })
    })).min(1)
});

// Some providers list everything they host: images, voice, vectors.
const NOT_CHAT = new RegExp([
    'embed', 'whisper', 'tts', 'dall-e', 'image', 'audio', 'realtime',
    'moderation', 'transcribe', 'sora', 'veo', 'davinci', 'babbage'
].join('|'), 'i');

const modelList = z.object({ data: z.array(z.object({ id: z.string() })) });

async function call(
    name: string, url: string, key: string, init: RequestInit
): Promise<unknown> {
    let response: Response;
    try {
        response = await fetch(url, {
            ...init,
            headers: {
                'Content-Type': 'application/json',
                // A server on this computer takes no key.
                ...key && { Authorization: `Bearer ${key}` }
            }
        });
    } catch (err) {
        if (init.signal?.aborted) {
            throw err;
        }
        console.error('[ai]', url, err);
        throw new HttpError('aiFailed', 502, `${name} did not answer at ${url}`);
    }
    if (!response.ok) {
        const why = `${name}: ${response.status} `
            + (await response.text()).slice(0, 300);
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

export function chat(
    kind: Chat, key: string, model: string, url = ''
): Ai {
    const { name } = CHATS[kind];
    return {
        name,
        canSearch: false,
        async ask<T>({ prompt, schema, signal }: Question<T>) {
            if (!(model || CHATS[kind].model)) {
                throw new HttpError('noAi', 409, `${name} needs a model`);
            }
            const data = await call(
                name, `${base(kind, url)}/chat/completions`, key, {
                    method: 'POST',
                    signal,
                    body: JSON.stringify({
                        model: model || CHATS[kind].model,
                        response_format: { type: 'json_object' },
                        messages: [{
                            role: 'user',
                            content: askForJson(prompt, schema)
                        }]
                    })
                }
            );
            const { choices } = reply.parse(data);
            return readJson(choices[0].message.content, schema);
        }
    };
}

/** The chat models this key can use, as the provider names them. */
export async function chatModels(
    kind: Chat, key: string, url = ''
): Promise<string[]> {
    const data = await call(
        CHATS[kind].name, `${base(kind, url)}/models`, key,
        { signal: AbortSignal.timeout(15_000) }
    );
    return modelList.parse(data).data
        // Gemini lists them as "models/gemini-...".
        .map(({ id }) => id.replace(/^models\//, ''))
        .filter(id => !NOT_CHAT.test(id)).sort();
}
