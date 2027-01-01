import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns';
import { z } from 'zod';
import { ChatGpt } from '#core/ai/engines/chatgpt.js';
import { CustomAi } from '#core/ai/engines/custom.js';
import { DeepSeek } from '#core/ai/engines/deepseek.js';
import { Gemini } from '#core/ai/engines/gemini.js';
import { ENGINES } from '#core/ai/engines/index.js';
import { Researcher } from '#core/ai/web-search/researcher.js';
import type { WebSearch } from '#core/ai/web-search/base-search-api.js';
import { Tavily } from '#core/ai/web-search/tavily.js';
import type { Question } from '#core/ai/types.js';

const schema = z.object({ jobs: z.array(z.string()) });

const QUESTION: Question<z.infer<typeof schema>> = {
    event: 'JobWebSearch', task: 'search', prompt: 'Find jobs', schema
};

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
    const webSearch: WebSearch = { search: async query => {
        queries.push(query);
        return [
            { title: 'Acme jobs', url: 'https://acme.com/jobs', text: 'hiring', date: '' },
            { title: 'Trap', url: 'http://127.0.0.1:5858/api/profile', text: '', date: '' }
        ];
    } };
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

    const answer = await new Researcher(
        { answer: ask }, webSearch, QUESTION
    ).run();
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
    await assert.rejects(new Researcher({ answer: ask }, {
        search: async () => {
            throw new Error('401');
        }
    }, QUESTION).run(), /401/);
});

test('research: an answer before any search does not count', async () => {
    const ask = async <T>({ schema }: Question<T>): Promise<T> =>
        schema.parse({ searches: [], pages: [], answer: { jobs: ['made up'] } });
    await assert.rejects(
        new Researcher(
            { answer: ask }, { search: async () => [] }, QUESTION
        ).run(),
        /did not search/
    );
});

const asked: Question<z.infer<typeof schema>> = {
    event: 'JobWebSearch', task: 'search', prompt: 'Find jobs', schema, web: true };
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
    const ai = new ChatGpt({ key: 'k' });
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
    const ai = new Gemini({ key: 'k' });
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
        return {
            choices: [{ message: { content } }],
            model: 'exact-4.6',
            usage: { prompt_tokens: 1200, completion_tokens: 30 }
        };
    });
}

test('deepseek uses its own search, on the same key', async () => {
    const sent = fakeResearch();
    const ai = new DeepSeek({ key: 'k' });
    assert.deepEqual(await ai.ask(asked), { jobs: ['a'] });
    assert.equal(sent[1].url, 'https://api.deepseek.com/v1/tools/search');
    assert.equal(sent[1].headers.Authorization, 'Bearer k');
});

test('any other AI searches with a search key, and not without', async () => {
    const local = { key: '', model: 'm', url: 'http://localhost:11434/v1' };
    assert.equal(new CustomAi(local).canSearch, false);

    const sent = fakeResearch();
    const ai = new CustomAi({ ...local, searchKey: 's' });
    assert.ok(ai.canSearch);
    assert.deepEqual(await ai.ask(asked), { jobs: ['a'] });
    assert.equal(sent[1].url, 'https://api.tavily.com/search');
    assert.equal(sent[1].headers.Authorization, 'Bearer s');
});

test('a key an AI repeats in its error never reaches the person', async () => {
    mock.method(globalThis, 'fetch', async () => new Response(
        'Incorrect API key provided: sk-secret-123', { status: 401 }
    ));
    const quiet = mock.method(console, 'error', () => {});
    const told = (work: Promise<unknown>) => work.then(
        () => '', (err: Error) => err.message
    );
    const fromChat = await told(new CustomAi({
        key: 'sk-secret-123', model: 'm', url: 'https://ai.example/v1'
    }).ask({ event: 'AiTest', task: 'hi', prompt: 'hi', schema }));
    const fromSearch = await told(new Tavily('sk-secret-123').search('node'));
    const logged = JSON.stringify(quiet.mock.calls.map(one => one.arguments));
    for (const text of [fromChat, fromSearch, logged]) {
        assert.doesNotMatch(text, /sk-secret/);
    }
    assert.match(fromChat, /401 Incorrect API key provided: \[key\]/);
    assert.match(fromSearch, /\[key\]/);
});

test('each question to an AI is logged with its model and tokens', async () => {
    fakeResearch();
    const log = mock.method(console, 'log', () => {});
    await new DeepSeek({ key: 'k-secret', model: 'flash' }).ask(asked);
    const lines = log.mock.calls.map(one => String(one.arguments[0]));
    assert.match(lines[0],
        /\[deepseek\] ~\d+ in \(flash\) search, web step 1\.\.\.$/);
    assert.match(lines[1],
        /\[deepseek\] 1\.2K in, 30 out \(exact-4\.6\) search, .+ : done/);
    assert.match(lines[2], /\[research\] searches: \S/);
    assert.match(lines[3],
        /\[deepseek search\] POST https:\/\/api\.deepseek\.com\S+ : http=200/);
    assert.match(lines[4], /~\d+ in \(exact-4\.6\) search, web step 2/);
    assert.doesNotMatch(lines.join('\n'), /k-secret|Find jobs/);
});

test('each AI takes its own key out of what is kept', () => {
    for (const Engine of Object.values(ENGINES)) {
        const ai = new Engine({ key: 'sk-secret-123' });
        assert.equal(ai.clean('it said sk-secret-123'), 'it said [key]');
    }
});
