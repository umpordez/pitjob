import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns';
import { z } from 'zod';
import { chat } from '../server/core/ai/engines/chat.js';
import type { WebSearch } from '../server/core/ai/web-search/apis.js';
import { research } from '../server/core/ai/web-search/researcher.js';
import type { Question } from '../server/core/ai/types.js';

const schema = z.object({ jobs: z.array(z.string()) });

interface Sent {
    url: string;
    headers: Record<string, string>;
    body: Record<string, unknown>;
}

function fakeWeb(reply: (sent: Sent, at: number) => object | string): Sent[] {
    const sent: Sent[] = [];
    mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
        const one: Sent = {
            url: String(url),
            headers: init?.headers as Record<string, string>,
            body: init?.body ? JSON.parse(String(init.body)) : {}
        };
        sent.push(one);
        const data = reply(one, sent.length - 1);
        return typeof data === 'string'
            ? new Response(data, { headers: { 'content-type': 'text/html' } })
            : Response.json(data);
    });
    return sent;
}

beforeEach(() => {
    mock.method(dns.promises, 'lookup', async () => [
        { address: '93.184.216.34', family: 4 }
    ]);
});

afterEach(() => mock.restoreAll());

test('research: searches, opens what it found, then answers', async () => {
    const queries: string[] = [];
    const webSearch: WebSearch = async query => {
        queries.push(query);
        return [
            { title: 'Acme jobs', url: 'https://acme.com/jobs', text: 'hiring', date: '' },
            { title: 'Trap', url: 'http://127.0.0.1:5858/api/profile', text: '', date: '' }
        ];
    };
    const sent = fakeWeb(() => '<p>Node role</p>'
        + '<a href="/jobs/1">Senior Node</a>');
    const prompts: string[] = [];
    const steps = [
        { searches: ['node remote', 'node remote'], pages: [], answer: null },
        {
            searches: [],
            pages: [
                'https://acme.com/jobs', 'http://127.0.0.1:5858/api/profile',
                'https://made-up.com/?data=secret'
            ],
            answer: null
        },
        { searches: [], pages: ['https://acme.com/jobs/1'], answer: null },
        { searches: [], pages: [], answer: { jobs: ['https://acme.com/jobs/1'] } }
    ];
    const ask = async <T>({ prompt, schema }: Question<T>): Promise<T> => {
        prompts.push(prompt);
        return schema.parse(steps.shift());
    };

    const answer = await research(ask, webSearch, { prompt: 'Find jobs', schema });
    assert.deepEqual(answer, { jobs: ['https://acme.com/jobs/1'] });
    assert.deepEqual(queries, ['node remote']);
    assert.deepEqual(sent.map(({ url }) => url), [
        'https://acme.com/jobs', 'https://acme.com/jobs/1'
    ]);
    assert.ok(!prompts[1].includes('127.0.0.1'));
    assert.match(prompts[2], /Senior Node: https:\/\/acme\.com\/jobs\/1/);
});

test('research: a key that is refused is an error, not an empty list', async () => {
    const ask = async <T>({ schema }: Question<T>): Promise<T> =>
        schema.parse({ searches: ['x'], pages: [], answer: null });
    await assert.rejects(research(ask, async () => {
        throw new Error('401');
    }, { prompt: 'Find jobs', schema }), /401/);
});

test('research: an answer before any search does not count', async () => {
    const ask = async <T>({ schema }: Question<T>): Promise<T> =>
        schema.parse({ searches: [], pages: [], answer: { jobs: ['made up'] } });
    await assert.rejects(
        research(ask, async () => [], { prompt: 'Find jobs', schema }),
        /did not search/
    );
});

const asked = { prompt: 'Find jobs', schema, web: true };
const ANSWER = '```json\n{"jobs":["a"]}\n```';

test('chatgpt searches on its side, in the background', async () => {
    const sent = fakeWeb((_sent, at) => at === 0
        ? { id: 'r1', status: 'in_progress', output: [] }
        : {
            id: 'r1', status: 'completed', output: [
                { type: 'web_search_call' },
                { type: 'message', content: [{ type: 'output_text', text: ANSWER }] }
            ]
        });
    const ai = chat('openai', { key: 'k', model: '' });
    assert.ok(ai.canSearch);
    assert.deepEqual(await ai.ask(asked), { jobs: ['a'] });
    assert.equal(sent[0].url, 'https://api.openai.com/v1/responses');
    assert.deepEqual(sent[0].body.tools, [{ type: 'web_search' }]);
    assert.equal(sent[1].url, 'https://api.openai.com/v1/responses/r1');
});

test('gemini searches on its side', async () => {
    const sent = fakeWeb(() => ({
        steps: [
            { type: 'google_search_call' },
            { type: 'model_output', content: [{ type: 'text', text: ANSWER }] }
        ]
    }));
    const ai = chat('gemini', { key: 'k', model: '' });
    assert.deepEqual(await ai.ask(asked), { jobs: ['a'] });
    assert.equal(sent[0].headers['x-goog-api-key'], 'k');
    assert.equal(sent[0].headers.Authorization, undefined);
});

function fakeResearch(): Sent[] {
    let turn = 0;
    return fakeWeb(({ url }) => {
        if (!url.endsWith('/chat/completions')) {
            return { results: [{ title: 'A', url: 'https://a.com', date: null }] };
        }
        const content = JSON.stringify(turn++
            ? { searches: [], pages: [], answer: { jobs: ['a'] } }
            : { searches: ['node'], pages: [], answer: null });
        return { choices: [{ message: { content } }] };
    });
}

test('deepseek uses its own search, on the same key', async () => {
    const sent = fakeResearch();
    const ai = chat('deepseek', { key: 'k', model: '' });
    assert.deepEqual(await ai.ask(asked), { jobs: ['a'] });
    assert.equal(sent[1].url, 'https://api.deepseek.com/v1/tools/search');
    assert.equal(sent[1].headers.Authorization, 'Bearer k');
});

test('any other AI searches with a search key, and not without', async () => {
    const local = { key: '', model: 'm', url: 'http://localhost:11434/v1' };
    assert.equal(chat('custom', local).canSearch, false);

    const sent = fakeResearch();
    const ai = chat('custom', { ...local, searchKey: 's' });
    assert.ok(ai.canSearch);
    assert.deepEqual(await ai.ask(asked), { jobs: ['a'] });
    assert.equal(sent[1].url, 'https://api.tavily.com/search');
    assert.equal(sent[1].headers.Authorization, 'Bearer s');
});

test('a key an AI repeats in its error never reaches the person', async () => {
    const { tavily } = await import('../server/core/ai/web-search/apis.js');
    mock.method(globalThis, 'fetch', async () => new Response(
        'Incorrect API key provided: sk-secret-123', { status: 401 }
    ));
    const quiet = mock.method(console, 'error', () => {});
    const told = (work: Promise<unknown>) => work.then(
        () => '', (err: Error) => err.message
    );
    const fromChat = await told(chat('custom', {
        key: 'sk-secret-123', model: 'm', url: 'https://ai.example/v1'
    }).ask({ prompt: 'hi', schema }));
    const fromSearch = await told(tavily('sk-secret-123')('node'));
    const logged = JSON.stringify(quiet.mock.calls.map(one => one.arguments));
    for (const text of [fromChat, fromSearch, logged]) {
        assert.doesNotMatch(text, /sk-secret/);
    }
    assert.match(fromChat, /401 Incorrect API key provided: \[key\]/);
    assert.match(fromSearch, /\[key\]/);
});
