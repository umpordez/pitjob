import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    splitOn, splitParentheses, withoutEdges, withoutStart, wordsOf
} from '#shared/parser/clean.js';
import {
    AnyOf, everyMix, Near, Phrases, PlainText, type Matcher
} from '#shared/parser/phrases.js';
import { isHostOf, uuidIn } from '#shared/parser/links.js';

const has = (matcher: Matcher, text: string): boolean =>
    matcher.areIn(new PlainText(text));

test('phrases: only whole words', () => {
    const java = new Phrases(['java']);
    for (const text of ['Java', 'JAVA, Kotlin', '(java)', 'Go/Java', 'java']) {
        assert.ok(has(java, text), text);
    }
    for (const text of ['javascript', 'xjava', 'java2', '']) {
        assert.ok(!has(java, text), text);
    }
});

test('phrases: accents, hyphens, spaces and quotes do not matter', () => {
    assert.ok(has(new Phrases(['estágio']), 'Vaga de ESTAGIO'));
    assert.ok(has(new Phrases(['estagio']), 'Vaga de estágio'));
    assert.ok(has(new Phrases(['full-time employee']), 'full time\n employee'));
    assert.ok(has(new Phrases(['on site']), 'On-site'));
    assert.ok(has(new Phrases(['we\'re hiring']), 'We’re hiring'));
    assert.ok(!has(new Phrases(['express']), 'expressão de gênero'));
});

test('phrases: a star takes any ending', () => {
    const crypto = new Phrases(['crypto*']);
    assert.ok(has(crypto, 'cryptocurrency') && has(crypto, 'crypto'));
    assert.ok(!has(crypto, 'mycrypto'));
    assert.ok(has(new Phrases(['platform engineer*']), 'Platform Engineering'));
});

test('phrases: names with signs', () => {
    assert.ok(!has(new Phrases(['c']), 'C++ and C#'));
    assert.ok(has(new Phrases(['c']), 'C, C++ and C#'));
    assert.ok(has(new Phrases(['c#']), 'C# developer'));
    assert.ok(has(new Phrases(['.net']), 'a .NET team'));
    assert.ok(has(new Phrases(['node.js']), 'We use Node.js.'));
});

test('phrases: some are read as written, some are excepted', () => {
    const us = new Phrases([], { asWritten: ['US'] });
    assert.ok(has(us, 'US only') && !has(us, 'join us'));
    const react = new Phrases(['react'], { except: ['react native'] });
    assert.ok(!has(react, 'React Native'));
    assert.ok(has(react, 'React Native and React'));
});

test('phrases: where each one is', () => {
    const text = new PlainText('Olá: Node, then  node.');
    assert.deepEqual(new Phrases(['node']).findIn(text)
        .map(({ start, end }) => text.written.slice(start, end)),
    ['Node', 'node']);
    assert.deepEqual(new Phrases(['node', 'then']).findIn(text)
        .map(({ start }) => start), [5, 11, 16]);
});

test('phrases: two near each other, in order', () => {
    const near = new Near(['send'], ['passport'], {
        maxChars: 12, stopAt: '.'
    });
    assert.ok(has(near, 'Send us your passport'));
    assert.ok(!has(near, 'Passport: send it'));
    assert.ok(!has(near, 'Send a copy of the front of your passport'));
    assert.ok(!has(near, 'Send it. A passport'));
    assert.ok(has(new AnyOf(new Phrases(['visa']), near), 'a visa'));
});

test('phrases: every mix of the parts, an empty one is left out', () => {
    assert.deepEqual(everyMix(['a', 'b'], ['', 'x'], ['z']),
        ['a z', 'a x z', 'b z', 'b x z']);
});

test('clean: the small functions', () => {
    assert.deepEqual(wordsOf('Sr. Node.js / C++ Engenheiro, São Paulo.'),
        ['sr', 'node.js', 'c++', 'engenheiro', 'sao', 'paulo']);
    assert.deepEqual(splitOn('a, b or c', [', ', ' or ']), ['a', 'b', 'c']);
    assert.deepEqual(splitParentheses('Acme (Globex)'), ['Acme ', 'Globex']);
    assert.deepEqual(splitParentheses('Acme'), ['', '']);
    assert.equal(withoutEdges('..a.b!', '.!'), 'a.b');
    assert.equal(withoutStart('Remote in Brazil', ['remote in ']), 'Brazil');
});

test('links: a host is of a domain only whole', () => {
    assert.ok(isHostOf('jobs.gem.com', ['gem.com']));
    assert.ok(isHostOf('gem.com', ['gem.com']));
    assert.ok(!isHostOf('stratagem.com', ['gem.com']));
    assert.equal(
        uuidIn('/jobs/dev-1D613D92-a3db-4ad8-8812-3b0c6e2a9f10/apply'),
        '1d613d92-a3db-4ad8-8812-3b0c6e2a9f10'
    );
});
