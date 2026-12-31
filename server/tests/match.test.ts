import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFacts } from '#shared/parser/facts.js';
import {
    areaShare, levelShare, matchOf, MATCH_PENALTIES, MATCH_POINTS,
    reachShare, readMatch, stackShare, titleShare, type Matchable
} from '#shared/scoring/match.js';
import { ANA, BANDS, MOCK_POSTINGS, type Band } from './mock-postings.js';

const PERFECT: Matchable = {
    title: 'Senior Backend Engineer', location: 'Remote, LATAM',
    skills: ['Node.js', 'TypeScript', 'PostgreSQL'], areas: ['Payments'],
    regions: ['latam'], seniority: 'senior'
};

const matchWith = (changes: Partial<Matchable>): number =>
    matchOf({ ...PERFECT, ...changes }, ANA);

const close = (value: number, wanted: number, what: string) =>
    assert.ok(Math.abs(value - wanted) < 1e-9, `${what}: ${value}`);

for (const { why, band, ...job } of MOCK_POSTINGS) {
    test(`match: ${band}, ${why}`, () => {
        const score = matchOf({ ...job, ...readFacts(job) }, ANA);
        const [min, max] = BANDS[band];
        assert.ok(score >= min && score <= max, `${job.title}: ${score}`);
    });
}

test('match: no poor posting comes before a fair one, nor fair before great',
    () => {
        const scores = (band: Band) => MOCK_POSTINGS
            .filter(job => job.band === band)
            .map(job => matchOf({ ...job, ...readFacts(job) }, ANA));
        assert.ok(Math.min(...scores('great')) > Math.max(...scores('fair')));
        assert.ok(Math.min(...scores('fair')) > Math.max(...scores('poor')));
    });

test('match: the points add up to 100, and a perfect job gets them all', () => {
    assert.deepEqual(MATCH_POINTS,
        { stack: 45, title: 20, reach: 20, area: 10, level: 5 });
    assert.deepEqual(MATCH_PENALTIES, { avoidedStack: 35, onSite: 35 });
    const points = Object.values(MATCH_POINTS);
    assert.equal(points.reduce((sum, one) => sum + one, 0), 100);
    assert.equal(matchOf(PERFECT, ANA), 100);
});

test('match: each part takes only its own points', () => {
    assert.equal(matchWith({ skills: ['Rust', 'Scala', 'Kafka'] }),
        100 - MATCH_POINTS.stack);
    assert.equal(matchWith({ title: 'Designer' }), 100 - MATCH_POINTS.title);
    assert.equal(matchWith({ regions: ['asia'], location: '' }),
        100 - MATCH_POINTS.reach);
    assert.equal(matchWith({ areas: ['Logistics'] }), 100 - MATCH_POINTS.area);
    assert.equal(matchWith({ seniority: 'junior' }), 100 - MATCH_POINTS.level);
    assert.equal(matchWith({ location: 'São Paulo, On-site' }),
        100 - MATCH_PENALTIES.onSite);
    assert.equal(matchWith({ title: 'Java Backend Engineer' }),
        100 - MATCH_PENALTIES.avoidedStack);
});

test('match: the share of the stack', () => {
    const known = ['a', 'b', 'c', 'd'];
    for (const [asked, wanted] of [
        [[], 0.4],
        [['a'], 0.6],
        [['x'], 0.8 / 3],
        [['a', 'b'], 0.8],
        [['a', 'x'], 1.4 / 3],
        [['a', 'b', 'c'], 1],
        [['a', 'b', 'x'], 4 / 9],
        [['a', 'b', 'c', 'x'], 0.75],
        [['a', 'b', 'c', 'x', 'y', 'z'], 0.5],
        [['x', 'y', 'z'], 0]
    ] as [string[], number][]) {
        close(stackShare(asked, known), wanted, `[${asked.join()}]`);
    }
});

test('match: knowing one more skill never lowers the stack', () => {
    const all = ['a', 'b', 'c', 'd', 'e', 'f'];
    for (let size = 0; size <= all.length; size++) {
        const asked = all.slice(0, size);
        const shares = all.map((_, count) =>
            stackShare(asked, all.slice(0, count)));
        shares.push(stackShare(asked, all));
        assert.deepEqual(shares, [...shares].sort((a, b) => a - b));
        assert.ok(shares.every(share => share >= 0 && share <= 1));
    }
});

test('match: the title is the closest of the wanted ones', () => {
    const wanted = ['Senior Backend Engineer', 'Full Stack Developer'];
    for (const [title, share] of [
        ['Backend Engineer', 1],
        ['Staff Backend Engineer, Payments', 1],
        ['Fullstack Developer', 1],
        ['Full-Stack Developer (Remote)', 1],
        ['Frontend Developer', 1 / 3],
        ['Platform Engineer', 1 / 2],
        ['Accountant', 0],
        ['', 0]
    ] as [string, number][]) {
        close(titleShare(title, wanted), share, title);
    }
    assert.equal(titleShare('Backend Engineer', []), 0);
    assert.equal(titleShare('Backend Engineer', ['Senior']), 0);
    assert.equal(titleShare('NodeJS Developer', ['Node.js Developer']), 1);
});

test('match: how far a job reaches where the person lives', () => {
    for (const [location, regions, share] of [
        ['Remote', ['latam'], 1],
        ['Remote', ['worldwide', 'us'], 1],
        ['Recife, Brazil', [], 1],
        ['Remote', [], 0.5],
        ['', [], 0.5],
        ['Remote', ['europe'], 0],
        ['Remote, Colombia', [], 0.25],
        ['Japan', [], -0.5],
        ['United States', ['us'], -0.5],
        ['Germany, or Remote', ['europe'], 0],
        ['Germany preferred', [], 0.5]
    ] as [string, Matchable['regions'], number][]) {
        assert.equal(
            reachShare({ location, regions }, ANA), share, location
        );
    }
    assert.equal(
        reachShare({ location: 'Japan', regions: [] }, { ...ANA, country: '' }),
        0.5, 'with no country known, no place is far'
    );
});

test('match: the area and the level', () => {
    assert.equal(areaShare([], ANA.areas), 0.5);
    assert.equal(areaShare(['Data', 'Payments'], ANA.areas), 1);
    assert.equal(areaShare(['Data'], ANA.areas), 0);
    assert.deepEqual(
        (['junior', 'mid', 'senior', 'staff', 'lead', ''] as const)
            .map(levelShare),
        [0, 0.5, 1, 1, 1, 1]
    );
});

test('match: an avoided stack counts only without one they know', () => {
    const penalties = (title: string, skills: string[]) =>
        readMatch({ ...PERFECT, title, skills }, ANA).penalties;
    assert.deepEqual(penalties('Engineer', ['Java', 'Kafka']),
        ['avoidedStack']);
    assert.deepEqual(penalties('Engineer', ['Java', 'React']),
        ['avoidedStack'], 'React does not replace a backend');
    assert.deepEqual(penalties('Engineer', ['Java', 'Node.js']), []);
    assert.deepEqual(penalties('Java Engineer', ['Java', 'Node.js']),
        ['avoidedStack'], 'the title says the main stack');
    assert.deepEqual(penalties('Java and Node.js Engineer', ['Java', 'Node.js']),
        []);
});

test('match: an office matters only to who wants to work remotely', () => {
    for (const location of ['On-site', 'Onsite', 'Hybrid', 'Híbrido, Recife']) {
        const job = { ...PERFECT, location };
        assert.deepEqual(readMatch(job, ANA).penalties, ['onSite'], location);
        assert.deepEqual(readMatch(job, { ...ANA, remote: false }).penalties,
            []);
    }
    assert.equal(matchWith({ location: 'Hybrid or Remote' }), 100);
});

test('match: always a whole number from 0 to 100', () => {
    for (const { title, location, ...job } of MOCK_POSTINGS) {
        for (const other of MOCK_POSTINGS) {
            const mixed = { ...job, title: other.title, location };
            const score = matchOf({ ...mixed, ...readFacts(mixed) }, ANA);
            assert.ok(Number.isInteger(score) && score >= 0 && score <= 100,
                `${title} as ${other.title}: ${score}`);
        }
    }
    const nobody = {
        skills: [], areas: [], titles: [], regions: [], country: '',
        avoid: [], remote: false
    };
    assert.ok(Number.isInteger(matchOf(PERFECT, nobody)));
});
