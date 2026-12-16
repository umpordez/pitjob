import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import type { ChatStep } from '../shared/chat.js';
import type { Job } from '../shared/jobs.js';
import type { Profile } from '../shared/profile.js';
import type { Ai } from '../server/core/ai/index.js';
import { converse } from '../server/apps/api/agent/agent.js';
import { isPrivate, type Tool } from '../server/apps/api/agent/tools.js';

const profile = {
    name: 'Ana Souza Lima', headline: '', location: 'Brazil', resume:
        'Ana Souza Lima\nana@example.com', wants: '', avoid: '', voice: '',
    titles: [], skills: [], terms: [], cases: []
} as unknown as Profile;

/** An AI that answers what it is told, in order. */
function scripted(turns: object[]): Ai & { prompts: string[] } {
    const prompts: string[] = [];
    return {
        name: 'test', canSearch: false, prompts,
        async ask({ prompt, schema }) {
            prompts.push(prompt);
            return schema.parse(turns.shift());
        }
    };
}

const double: Tool = {
    name: 'double', about: 'Doubles', changes: false,
    input: z.object({ n: z.number() }),
    detail: input => String((input as { n: number }).n),
    run: async input => (input as { n: number }).n * 2
};

const run = async (ai: Ai) => {
    const steps: ChatStep[] = [];
    const answer = await converse(
        ai, [double], { profile, history: [], text: 'hi', counts: {} },
        new AbortController().signal,
        { doing: () => {}, step: step => steps.push(step) }
    );
    return { ...answer, told: steps };
};

test('agent: a tool runs, and its result is in the next question', async () => {
    const ai = scripted([
        { calls: [{ tool: 'double', input: '{"n": 21}' }], reply: '' },
        { calls: [], reply: 'It is 42.' }
    ]);
    const { text, steps, told } = await run(ai);
    assert.equal(text, 'It is 42.');
    assert.deepEqual(steps, [
        { tool: 'double', detail: '21', ok: true, changed: false }
    ]);
    assert.deepEqual(told, steps);
    assert.match(ai.prompts[1], /<result>\n42\n<\/result>/);
});

test('agent: the job on screen is in the first question', async () => {
    const ai = scripted([{ calls: [], reply: 'ok' }]);
    const job = {
        id: '1', title: 'Engineer', company: 'Acme', external_id: 'x-1',
        description: 'Build the API'
    } as unknown as Job;
    await converse(
        ai, [double], { profile, history: [], text: 'hi', counts: {}, job },
        new AbortController().signal, { doing: () => {}, step: () => {} }
    );
    assert.match(ai.prompts[0], /Build the API/);
    assert.doesNotMatch(ai.prompts[0], /x-1/);
});

test('agent: a failed call goes back to the AI, not to the person', async () => {
    const ai = scripted([
        { calls: [{ tool: 'erase', input: '{}' }], reply: '' },
        { calls: [{ tool: 'double', input: 'not json' }], reply: '' },
        { calls: [], reply: 'I could not.' }
    ]);
    const { text, steps } = await run(ai);
    assert.equal(text, 'I could not.');
    assert.deepEqual(steps.map(step => step.ok), [false, false]);
    assert.match(ai.prompts[1], /There is no tool "erase"/);
});

test('research: a question with personal data does not go out', () => {
    assert.ok(isPrivate('Has Ana Lima worked at Acme?', profile));
    assert.ok(isPrivate('who is ana@example.com', profile));
    assert.ok(isPrivate('call +55 62 99999-1234', profile));
    assert.ok(!isPrivate('Does Acme hire contractors in Brazil?', profile));
    assert.ok(!isPrivate('Acme layoffs in 2025 and 2026', profile));
});
