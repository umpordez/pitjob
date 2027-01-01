import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { About, Interview } from '#shared/company.js';
import { DRAFTS, type Job } from '#shared/jobs.js';
import { TRAINING_PARTS } from '#shared/sayk.js';
import type { Profile } from '#shared/profile.js';
import { REVIEWERS, REWRITES } from '#shared/review.js';
import * as prompts from '#core/prompts/index.js';
import { fillText } from '#core/prompts/fill.js';
import { ROOT } from '#core/root.js';

const profile = {
    name: 'Ana', headline: 'Developer', location: 'Curitiba, Brazil',
    titles: ['Backend Engineer'], skills: ['Node.js'], terms: [],
    wants: 'remote', avoid: 'on site', video: '', voice: '',
    resume: 'Ten years of Node.js',
    cases: [{ area: '', title: 'A gateway', text: 'I built it.' }]
} as unknown as Profile;

const full = {
    title: 'Engineer', company: 'Acme', location: 'Remote', salary: '',
    source: 'x', url: 'https://acme.com/1', description: 'Build {{it}}',
    client: { name: 'Big', how: 'found' }, hirer: 'agency',
    company_site: '', how_to_apply: 'By email', angles: ['One'],
    areas: ['Payments'], blockers: ['US only'],
    requirements: [{ text: 'Go', has: 'no' }]
} as unknown as Job;

const bare = {
    ...full, client: null, hirer: 'company', how_to_apply: '', angles: [],
    areas: [], blockers: [], requirements: []
} as Job;

const about = {
    what: 'Pays people', size: '', money: '', base: '', hiring: ''
} as unknown as About;
const interview = { steps: 'A call' } as unknown as Interview;

function everyText(job: Job, isFull: boolean): string[] {
    const answers = isFull ? [{ question: 'Q', answer: 'A' }] : [];
    const known = [
        answers as never, isFull ? about : null, isFull ? interview : null,
        'en'
    ] as const;
    const set = [
        profile, answers as never, isFull ? job : null,
        { want: '', text: isFull ? 'x' : '', parts: [...TRAINING_PARTS] }, 'en'
    ] as const;
    const tells = [{ quote: 'robust', line: 'a robust one' }] as never;
    return [
        prompts.tldrPrompt(job, 'en'),
        prompts.aboutPrompt(job, isFull ? 'Brazil' : '', 'en'),
        prompts.scorePrompt(profile, [job], {
            liked: isFull ? ['One'] : [], dismissed: []
        }, 'en'),
        prompts.anglesPrompt(profile, job, about, 'en'),
        prompts.planPrompt(profile, 3, ['Goal: x']),
        prompts.searchPrompt(profile, 'x', []),
        prompts.searchSitesPrompt(profile, ['acme.com'], ['node remote']),
        prompts.originalsPrompt([job]),
        prompts.pagePrompt('https://acme.com', isFull ? 'x' : ''),
        prompts.replyPrompt(profile, 'x', 'en'),
        prompts.guessPrompt('x'),
        prompts.sitePrompt('https://acme.com'),
        prompts.trainingPrompt(...set),
        { prompt: prompts.practiceRequest(...set) },
        ...DRAFTS.map(kind => prompts.draftPrompt(
            profile, job, { kind, question: isFull ? 'x' : '' }, ...known
        )),
        ...Object.values(prompts.practicePrompts(profile, job, ...known)),
        ...REVIEWERS.map(one =>
            prompts.reviewPrompt(one, profile, 'x', isFull ? tells : [])),
        ...REWRITES.map(mode => prompts.rewritePrompt(mode, 'x'))
    ].map(({ prompt }) => prompt).concat(
        prompts.mcpGuide(),
        prompts.STARTERS.map(({ text }) => text({ id: '1' }))
    );
}

test('prompts: every text gets the values it asks for', () => {
    for (const text of [...everyText(full, true), ...everyText(bare, false)]) {
        assert.ok(text.length > 20);
        assert.doesNotMatch(
            text.replaceAll('{{it}}', ''), /\{\{|\}\}|undefined|\[object/
        );
    }
});

test('prompts: no text is left without a use', () => {
    const texts = path.join(ROOT, 'core/prompts/texts');
    const files = fs.readdirSync(texts, { recursive: true, encoding: 'utf8' })
        .filter(file => file.endsWith('.txt'))
        .map(file => file.slice(0, -4).split(path.sep).join('/'));
    const read: string[] = [];
    const { readFileSync } = fs;
    fs.readFileSync = ((file: string, ...rest: [BufferEncoding]) => {
        read.push(path.relative(texts, file).split(path.sep).join('/')
            .replace(/\.txt$/, ''));
        return readFileSync(file, ...rest);
    }) as typeof fs.readFileSync;
    try {
        everyText(full, true);
    } finally {
        fs.readFileSync = readFileSync;
    }
    const elsewhere = [
        'assistant', 'look-up', 'web-search/step', 'web-search/end'
    ];
    assert.deepEqual(
        files.filter(file => !read.includes(file)).sort(), elsewhere.sort()
    );
});

test('prompts: a value is never read as part of the text', () => {
    assert.equal(
        fillText('{{a}} {{b}}', { a: '{{b}} $& {{#b}}', b: 'x' }),
        '{{b}} $& {{#b}} x'
    );
    assert.equal(
        fillText('{{#a}}yes{{/a}}{{^a}}no{{/a}}', { a: '' }), 'no'
    );
    assert.throws(() => fillText('{{c}}', {}), /no value for \{\{c\}\}/);
    assert.throws(() => fillText('{{#c}}x{{/c}}', {}), /no value/);
});
