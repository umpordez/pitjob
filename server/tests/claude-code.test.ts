import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webStepsOf } from '#core/ai/engines/claude-code.js';

const said = (...content: object[]): object =>
    ({ type: 'assistant', message: { content } });

test('claude code: says what it searches and opens', () => {
    assert.deepEqual(webStepsOf(said(
        { type: 'text', text: 'Looking' },
        { type: 'tool_use', name: 'WebSearch', input: { query: 'node brazil' } },
        { type: 'tool_use', name: 'WebFetch', input: { url: 'https://acme.com' } },
        { type: 'tool_use', name: 'StructuredOutput', input: { jobs: [] } }
    )), ['searches: node brazil', 'opens: https://acme.com']);
});

test('claude code: the other events have nothing to say', () => {
    for (const event of [
        null, { type: 'result', result: 'x' },
        { type: 'user', message: { content: 'plain text' } }
    ]) {
        assert.deepEqual(webStepsOf(event), []);
    }
});
