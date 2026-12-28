import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBlocks } from '../../ui/web/src/lib/markdown.js';

test('a text to paste is a block, with its title and only its words', () => {
    assert.deepEqual(parseBlocks([
        'Two for the form:',
        '```text Why do you want to work here?',
        'Hi,',
        '',
        '- I built a **planner**.',
        '```',
        '```text',
        'Second',
        '```',
        'Check the date.'
    ].join('\n')), [
        { type: 'paragraph', text: 'Two for the form:' },
        {
            type: 'code', title: 'Why do you want to work here?',
            text: 'Hi,\n\n- I built a **planner**.'
        },
        { type: 'code', title: '', text: 'Second' },
        { type: 'paragraph', text: 'Check the date.' }
    ]);
});

test('a text to paste inside a list loses only the margin of the list', () => {
    const [, block] = parseBlocks(
        '1. The first:\n   ```text Pitch\n   One\n     Two\n   ```'
    );
    assert.deepEqual(
        block, { type: 'code', title: 'Pitch', text: 'One\n  Two' }
    );
});

test('a text to paste that was left open or empty is no trouble', () => {
    assert.deepEqual(
        parseBlocks('```text Note\nHello'),
        [{ type: 'code', title: 'Note', text: 'Hello' }]
    );
    assert.deepEqual(parseBlocks('```text Note\n```'), []);
});
