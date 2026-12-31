import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heatOf } from '#shared/scoring/heat.js';
import { readFacts, skillsIn, skillsNamed } from '#shared/parser/facts.js';

const read = (changes: Partial<Parameters<typeof readFacts>[0]>) => readFacts({
    title: 'Engineer', company: 'Northwind', location: '', description: '',
    ...changes
});

test('facts: the skills of a text', () => {
    for (const [text, skills] of [
        ['NodeJS and node.js', ['Node.js']],
        ['React.js, ReactJS', ['React']],
        ['React Native', ['React Native']],
        ['Golang', ['Go']],
        ['Go, Rust', ['Go', 'Rust']],
        ['Go Engineer', ['Go']],
        ['Go to our site and go, now', []],
        ['Express.js', ['Express']],
        ['express your interest', []],
        ['identidade e expressão de gênero', []],
        ['JavaScript', ['JavaScript']],
        ['C#, C++ and .NET', ['C#/.NET', 'C++']],
        ['SQL Server', ['SQL Server']],
        ['iOS app', ['iOS']],
        ['Postgres on k8s', ['PostgreSQL', 'Kubernetes']]
    ] as [string, string[]][]) {
        assert.deepEqual(skillsIn(text), skills, text);
    }
    assert.deepEqual(skillsNamed(['Go', 'Rust']), ['Go', 'Rust']);
});

test('facts: the skills of the title come first, and SQL is not repeated',
    () => {
        assert.deepEqual(read({
            title: 'Rust Engineer', description: 'Node.js, MySQL, SQL, Rust'
        }).skills, ['Rust', 'Node.js', 'MySQL']);
    });

test('facts: the regions of a place, in any case', () => {
    for (const [location, regions] of [
        ['Europe', ['europe']],
        ['Remote, United States', ['us']],
        ['US or Canada', ['us', 'canada']],
        ['Americas', ['americas']],
        ['América Latina', ['latam']],
        ['São Paulo', ['brazil']],
        ['Anywhere', ['worldwide']],
        ['EMEA, APAC', ['europe', 'asia']],
        ['Contact us', []]
    ] as [string, string[]][]) {
        assert.deepEqual(read({ location }).regions, regions, location);
    }
    assert.deepEqual(
        read({ description: 'For Brazil. Clients in Europe.' }).regions,
        ['brazil'], 'the text tells only the region of the search'
    );
});

test('facts: the level, the contract and who hires', () => {
    for (const [title, level] of [
        ['Staff Senior Engineer', 'staff'], ['Tech Lead', 'lead'],
        ['Sr. Engineer', 'senior'], ['Engineer III', 'senior'],
        ['Desenvolvedor Pleno', 'mid'], ['Engineer II', 'mid'],
        ['Estágio em TI', 'junior'], ['Engineer', '']
    ]) {
        assert.equal(read({ title }).seniority, level, title);
    }
    for (const [description, contract] of [
        ['As a contractor', 'contractor'], ['Contrato PJ', 'contractor'],
        ['Contract-to-hire', 'contractor'], ['Regime CLT', 'employee'],
        ['A permanent job', 'employee'], ['We sign a contract', '']
    ]) {
        assert.equal(read({ description }).contract, contract, description);
    }
    assert.equal(read({ company: 'Toptal' }).hirer, 'agency');
    assert.equal(read({ company: 'Arctic' }).hirer, '');
    assert.equal(read({ description: 'Our client is a bank' }).hirer, 'agency');
});

test('heat: each sign, in the words of a posting', () => {
    const codes = (description: string) => heatOf({
        title: 'Engineer', description, source: 'lever:northwind',
        hirer: 'company', first_posted_on: '2026-12-14',
        posted_on: '2026-12-14', utc_created_on: '2026-12-15T10:00:00Z',
        reposts: 0, pool: false
    }, 0, new Date('2026-12-15T12:00:00Z')).why.map(({ code }) => code);
    for (const [text, code] of [
        ['Join our talent pool.', 'talent_pool'],
        ['Para futuras vagas.', 'talent_pool'],
        ['Start ASAP.', 'starts_right_away'],
        ['Início imediato.', 'starts_right_away'],
        ['This role is a backfill.', 'replaces_someone'],
        ['Vaga de substituição.', 'replaces_someone'],
        ['Be our first backend engineer.', 'first_hire'],
        ['Reports directly to our CTO.', 'first_hire'],
        ['We have 3 open vacancies.', 'several_openings'],
        ['This is for an existing vacancy.', 'vacancy_exists'],
        ['Pay the training fee.', 'scam_asks_you_to_pay'],
        ['Cobramos uma taxa.', 'scam_asks_you_to_pay']
    ] as const) {
        assert.ok(codes(text).includes(code), `${text} ${codes(text).join()}`);
    }
    assert.deepEqual(
        codes('Message us on Telegram, or at jobs.northwind@gmail.com.'),
        ['scam_only_by_chat', 'scam_free_email']
    );
    assert.deepEqual(codes('Message us on Telegram.'), ['first_week'],
        'one doubt alone is not a scam');
    assert.deepEqual(codes('We are on the lookout for a kind person.'),
        ['first_week']);
});
