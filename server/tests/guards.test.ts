import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findTells, tellLevel } from '#shared/parser/tells.js';
import { addedFacts, askedAngles, locate } from '#core/ai/index.js';
import { grade } from '#core/scoring/grade.js';
import { namesOf } from '#apps/jobhunter/originals.js';
import { boardOf, cleanUrl } from '#apps/jobhunter/verify.js';
import {
    interviewNamed, isSameSite, mayBeOther, parseInterviews
} from '#core/crawler/interviews.js';
import { inhireJob, saysMissing } from '#core/crawler/inhire.js';
import { boardOfLink } from '#core/crawler/job-sources/index.js';
import { readBoards, withoutBoard } from '#shared/boards.js';
import { isPaid } from '#shared/parser/links.js';
import { ledBack } from '#core/crawler/page.js';
import { findByTitle } from '#core/crawler/job-sources/boards/find.js';

const kinds = (text: string) => findTells(text).map(tell => tell.kind);

test('tells: a dash between words, not between years', () => {
    assert.deepEqual(kinds('Built the API \u2014 it serves 2M users'), ['dash']);
    assert.deepEqual(kinds('Acme, 2012 \u2013 2027'), []);
    assert.deepEqual(kinds('Acme - Senior Engineer'), []);
    assert.deepEqual(
        kinds('Built the billing API for it - it now serves many users'),
        ['dash']
    );
});

test('tells: words, phrases, structures and weak words', () => {
    assert.deepEqual(kinds('Spearheaded a migration'), ['word']);
    assert.deepEqual(kinds('A proven track record in SQL'), ['phrase']);
    assert.deepEqual(
        kinds('Rewrote the queue, ensuring scalability'), ['structure']
    );
    assert.deepEqual(kinds('A robust queue'), ['weak']);
    assert.deepEqual(kinds('Apaixonado por tecnologia'), ['phrase']);
    assert.deepEqual(kinds('Moved billing to PostgreSQL in 2019'), []);
});

test('tells: one weak word in a long text is clean', () => {
    const plain = 'Moved the billing service to PostgreSQL. '.repeat(30);
    assert.equal(tellLevel(`${plain} A robust queue.`), 'clean');
    assert.equal(tellLevel(
        'Spearheaded a seamless, robust platform \u2014 a testament to synergy'
    ), 'heavy');
});

test('guard: new numbers and names in a rewrite are found', () => {
    const original = 'Helped migrate billing to PostgreSQL in 2019.';
    assert.deepEqual(
        addedFacts(original, 'In 2019, helped migrate billing to PostgreSQL.'),
        []
    );
    assert.deepEqual(
        addedFacts(original, 'Led the Kafka migration, cutting cost 40%.'),
        ['led', 'kafka', '40%']
    );
});

test('guard: a quote is found across line breaks and curly quotes', () => {
    const text = 'Built the “core”\n  billing API.';
    assert.equal(locate(text, 'Built the "core" billing API'),
        'Built the “core”\n  billing API');
    assert.equal(locate(text, 'Built the payments API'), null);
});

test('grade: the score comes from the ratings', () => {
    const top = { stack: 4, role: 4, level: 4, terms: 4 };
    const facts = {
        eligible: 'yes', elsewhere: false, salary: 'USD 100,000',
        hirer: 'company'
    } as const;
    assert.deepEqual(grade(top, facts), { score: 100, verdict: 'go' });
    assert.deepEqual(
        grade(top, { ...facts, eligible: 'no' }), { score: 25, verdict: 'no' }
    );
    assert.deepEqual(
        grade(
            { stack: 3, role: 4, level: 4, terms: 2 },
            { ...facts, eligible: 'unclear' }
        ),
        { score: 81, verdict: 'go' }
    );
    assert.equal(
        grade({ stack: 2, role: 3, level: 4, terms: 2 }, facts).verdict,
        'maybe'
    );
    assert.equal(
        grade({ stack: 1, role: 2, level: 2, terms: 2 }, facts).verdict, 'no'
    );
    const abroad = { ...facts, eligible: 'unclear', elsewhere: true } as const;
    assert.deepEqual(grade(top, abroad), { score: 92, verdict: 'go' });
    assert.equal(
        grade({ stack: 1, role: 2, level: 2, terms: 2 }, abroad).verdict, 'no'
    );
    const quiet = { ...facts, salary: 'Competitive' };
    const agency = { ...facts, hirer: 'agency' } as const;
    assert.equal(grade(top, quiet).score, 97);
    assert.equal(grade(top, agency).score, 96);
    assert.deepEqual(
        grade({ stack: 3, role: 4, level: 4, terms: 2 },
            { ...agency, salary: '' }),
        { score: 74, verdict: 'maybe' }
    );
});

test('verify: boards and links', () => {
    assert.equal(
        boardOf('https://job-boards.greenhouse.io/Acme/jobs/123'),
        'greenhouse:acme'
    );
    assert.equal(boardOf('https://jobs.lever.co/acme/abc-1'), 'lever:acme');
    assert.equal(boardOf('https://jobs.ashbyhq.com/acme/1'), 'ashby:acme');
    assert.equal(boardOf('https://acme.com/careers/1'), null);
    assert.equal(
        cleanUrl('https://acme.com/jobs?gh_jid=12&utm_source=x#apply'),
        'https://acme.com/jobs?gh_jid=12'
    );
});

test('angles: only what the posting asks, in its own words', () => {
    const posting = 'You will build\n  messaging systems at scale. Remote.';
    const say = 'You built a chat';
    assert.deepEqual(askedAngles(posting, [
        { asked: 'build messaging systems', say },
        { asked: 'care about evidence', say: 'A forced one' },
        { asked: 'Remote', say: 'One word proves nothing' },
        { asked: 'systems at scale', say: ' ' }
    ]), [say]);
});

test('paid sites: known, and the names to look the company up by', () => {
    const url = 'https://hiddenjobs.dev/company/acme-hq/jobs/engineer-1/';
    assert.equal(isPaid(url), true);
    assert.equal(isPaid('https://www.flexjobs.com/jobs/1'), true);
    assert.equal(isPaid('https://www.jobleads.com/us/job/1'), true);
    assert.equal(isPaid('https://jobs.ashbyhq.com/acme/1'), false);
    assert.equal(isPaid(''), false);
    assert.deepEqual(namesOf({
        id: '1', title: 'Engineer', status: 'new', url,
        company: 'Acme (acme.catsone.com)'
    }), ['acme-hq', 'Acme']);
});

test('the same title on a board: whole first, never a guess of two', () => {
    const jobs = ['Developer (Java)', 'Developer (Vue)', 'Tech Lead (Go)']
        .map(title => ({
            external_id: title, url: title, title, company: '', location: '',
            salary: '', description: '', posted_on: null
        }));
    const find = (title: string) => findByTitle(jobs, title)?.title;
    assert.equal(find('Developer (Vue)'), 'Developer (Vue)');
    assert.equal(find('Developer'), undefined);
    assert.equal(find('Tech Lead'), 'Tech Lead (Go)');
    assert.equal(find('Designer'), undefined);
});

test('links: a closed posting sends back to the list it was on', () => {
    const closed = [
        ['https://job-boards.greenhouse.io/acme/jobs/123',
            'https://job-boards.greenhouse.io/acme?error=true'],
        ['https://apply.workable.com/acme/j/E8DAA521A3',
            'https://apply.workable.com/acme/?not_found=true'],
        ['https://acme.applytojob.com/apply/jobs/details/a6z4',
            'https://acme.applytojob.com/apply/jobs'],
        ['https://acme.recruitee.com/o/senior-engineer',
            'https://recruitee.com/'],
        ['https://jobs.jobvite.com/acme/job/omR6',
            'https://www.jobvite.com/support/job-seeker-support?invalid=1']
    ];
    for (const [from, to] of closed) {
        assert.ok(ledBack(from, to), from);
    }
    const open = [
        ['https://acme.com/jobs/123', 'https://acme.com/jobs/123'],
        ['https://acme.com/jobs/123', 'https://www.acme.com/jobs/123/'],
        ['https://apply.workable.com/j/C40E', 'https://apply.workable.com/acme/j/C40E'],
        ['https://careers.kula.ai/acme/69294',
            'https://careers.kula.ai/acme/69294-senior-engineer'],
        ['https://acme.dev/careers-engineer.html', 'https://acme.dev/careers-engineer'],
        ['https://go.example/x/123', 'https://acme.com/']
    ];
    for (const [from, to] of open) {
        assert.ok(!ledBack(from, to), from);
    }
});

test('links: InHire closes a job only when it says it has no such job', () => {
    const id = 'ace614e2-339e-4381-ad4e-57b968f0de50';
    const job = { tenant: 'acme', id };
    for (const path of [`vagas/${id}/engineer`, `vagas/${id}`, `team/vagas/${id}/x`]) {
        assert.deepEqual(inhireJob(`https://acme.inhire.app/${path}?a=1`), job);
    }
    for (const url of [
        'https://acme.inhire.app/vagas', `https://acme.com/vagas/${id}`,
        `https://acme.inhire.app.evil.example/vagas/${id}`
    ]) {
        assert.equal(inhireJob(url), null);
    }
    const gone = '{"message":"Job page not found"}';
    assert.ok(saysMissing(404, gone));
    assert.ok(!saysMissing(400, gone));
    assert.ok(!saysMissing(404, '{"message":"Not Found"}'));
    assert.ok(!saysMissing(404, '<html></html>'));
});

test('interviews: the steps of a company, and not of another of its name', () => {
    const list = parseInterviews([
        '# A list', '- [Discussion](https://example.com/talk)',
        '- [Acme Inc](https://careers.acme.com/jobs) | Remote | Take home, [then](https://x.example) a talk',
        '- [Quiet](https://quiet.example) | Lima, PE',
        '- [Hosted](https://hosted.workable.com) | Remote | A talk'
    ].join('\n'));
    assert.deepEqual(list.map(({ company }) => company), ['Acme Inc', 'Hosted']);
    assert.equal(interviewNamed(list, 'ACME')?.steps, 'Take home, then a talk');
    assert.equal(interviewNamed(list, ''), null);
    const listed = 'https://careers.acme.com/jobs';
    assert.ok(!mayBeOther(listed, ''));
    assert.ok(!mayBeOther(listed, 'https://www.acme.com'));
    assert.ok(mayBeOther(listed, 'https://acme.co'));
    assert.ok(mayBeOther(listed, 'https://notacme.com'));
    assert.ok(!mayBeOther('https://hosted.workable.com', 'https://hosted.example'));
    assert.ok(isSameSite('https://acme.co/jobs', 'https://www.acme.co'));
    assert.ok(!isSameSite('https://acme.recruitee.com', 'https://acme.co'));
});

test('facts: what a posting says, read by words', async () => {
    const { readFacts } = await import('#core/parser/facts.js');
    const { linkTo } = await import('#shared/parser/links.js');
    const facts = readFacts({
        title: 'Senior Backend Engineer (Node.js)',
        company: 'Acme',
        location: 'Remote, LATAM',
        description: 'TypeScript, PostgreSQL and AWS. Contractor, paid in '
            + 'USD. We express interest in React Native too.'
    });
    assert.deepEqual(facts.skills,
        ['Node.js', 'TypeScript', 'React Native', 'PostgreSQL', 'AWS']);
    assert.deepEqual(facts.regions, ['latam']);
    assert.equal(facts.seniority, 'senior');
    assert.equal(facts.contract, 'contractor');
    assert.equal(facts.hirer, '');

    const contract = (description: string) => readFacts({
        title: 'Dev', company: 'Acme', location: '', description
    }).contract;
    assert.equal(contract('Contratação PJ'), 'contractor');
    assert.equal(contract('Contratação CLT'), 'employee');
    assert.equal(contract('see pj.txt'), '');

    const agency = readFacts({
        title: 'Java Developer', company: 'Talentify', location: 'USA',
        description: 'One of our clients is looking for a Java developer.'
    });
    assert.equal(agency.hirer, 'agency');
    assert.deepEqual(agency.skills, ['Java']);
    assert.deepEqual(agency.regions, ['us']);

    assert.deepEqual(linkTo('https://jobs.lever.co/acme/1'),
        { host: 'jobs.lever.co', kind: 'apply' });
    assert.equal(linkTo('https://remoteok.com/jobs/1')?.kind, 'board');
    assert.equal(linkTo('https://www.acme.com/careers')?.kind, 'site');
    for (const notWeb of [
        'javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', ''
    ]) {
        assert.equal(linkTo(notWeb), null, notWeb);
    }
});

test('match: how much a posting looks like the profile', async () => {
    const { readFacts } = await import('#core/parser/facts.js');
    const { matchOf } = await import('#core/scoring/match.js');
    const known = {
        skills: ['Node.js', 'TypeScript', 'React', 'PostgreSQL'],
        areas: ['Payments'],
        titles: ['Senior Backend Engineer'],
        regions: ['brazil', 'latam', 'worldwide'] as const,
        country: 'BR',
        avoid: ['Ruby on Rails', 'Java'],
        remote: true
    };
    const of = (title: string, location: string, description: string) =>
        matchOf({
            title, location,
            ...readFacts({ title, company: '', location, description })
        }, { ...known, regions: [...known.regions] });

    const close = of('Senior Backend Engineer', 'Remote, LATAM',
        'Node.js, TypeScript and PostgreSQL. Payments.');
    const far = of('Junior Java Developer', 'United States', 'Java, Kotlin');
    const rails = of('Senior Backend Engineer', 'Remote, LATAM',
        'Ruby on Rails, TypeScript, React and PostgreSQL. Payments.');
    const both = of('Senior Backend Engineer', 'Remote, LATAM',
        'Node.js, TypeScript, React and some Java. Payments.');
    const office = of('Senior Backend Engineer', 'Berlin, OnSite, FullTime',
        'Node.js, TypeScript and PostgreSQL. Payments.');
    assert.ok(office < 60, String(office));
    assert.ok(rails < 70, String(rails));
    assert.ok(both > 85, String(both));
    const at = (location: string) => of('Senior Backend Engineer', location,
        'Node.js, TypeScript and PostgreSQL. Payments.');
    assert.equal(at('Remote, Recife, Brazil'), 100);
    assert.ok(at('Remote') > at('Remote, Colombia'));
    assert.ok(at('Remote, Colombia') > at('Japan, Remote, FullTime'));
    assert.equal(at('San Francisco, Singapore, or Remote'), at('Remote'));
    const silent = of('Senior Backend Engineer', 'Remote, LATAM', '');
    const short = of('Senior Backend Engineer', 'Remote, LATAM', 'Node.js');
    assert.ok(short > silent, `${short} ${silent}`);
    const wanted = {
        ...known, regions: [...known.regions],
        titles: ['Full Stack Engineer', 'Node.js Developer']
    };
    const titled = (title: string) => matchOf({
        title, location: '', skills: [], areas: [], regions: [], seniority: ''
    }, wanted);
    assert.equal(titled('Fullstack Engineer'), titled('Full Stack Engineer'));
    assert.equal(titled('NodeJS Developer'), titled('Node.js Developer'));
    assert.equal(close, 100);
    assert.ok(far < 20, String(far));
    assert.deepEqual(readFacts({
        title: 'Engineer', company: '', location: '',
        description: 'Checkout and billing for online courses.'
    }).areas, ['Payments', 'Edtech']);
});

test('boards: read from a link or a line, and taken out', () => {
    assert.equal(
        boardOfLink('https://apply.workable.com/acme/j/1A2B/')?.id,
        'workable:acme'
    );
    assert.equal(boardOfLink('https://apply.workable.com/j/1A2B'), null);
    assert.equal(
        boardOfLink('acme.recruitee.com/o/dev')?.id, 'recruitee:acme'
    );
    assert.equal(boardOfLink('acme.breezy.hr/p/1-dev')?.id, 'breezy:acme');
    assert.equal(boardOfLink('app.breezy.hr/signin'), null);
    assert.equal(
        boardOfLink('https://ioet.na.teamtailor.com/jobs/1-dev')?.id,
        'teamtailor:ioet.na'
    );
    for (const link of [
        'https://acme.careers-page.com/jobs/8de1',
        'https://www.careers-page.com/acme/job/RY9'
    ]) {
        assert.equal(boardOfLink(link)?.id, 'manatal:acme');
    }
    assert.equal(boardOfLink('https://acme.com/careers'), null);
    for (const place of ['acme/jobs/fe8d', 'en-US/acme/jobs']) {
        assert.equal(
            boardOfLink(`https://ats.rippling.com/${place}`)?.id,
            'rippling:acme'
        );
    }
    assert.equal(
        boardOfLink('https://jobs.smartrecruiters.com/Acme/7440-dev')?.id,
        'smartrecruiters:Acme'
    );

    const text = '# Mine\nlever:RyzLabs\nashby:acme\nother:acme';
    assert.deepEqual(
        readBoards(text).map(({ id }) => id), ['lever:RyzLabs', 'ashby:acme']
    );
    assert.equal(
        withoutBoard(text, 'ashby:acme'), '# Mine\nlever:RyzLabs\nother:acme'
    );
});

test('versions: one job posted per country is one line', async () => {
    const { groupVersions } = await import('#shared/parser/versions.js');
    const job = (
        company: string, title: string, eligible: string | null = null
    ) => ({ company, title, eligible }) as Parameters<
        typeof groupVersions>[0][number];
    const groups = groupVersions([
        job('truelogic', 'Senior Engineer (Node) - Media - Colombia/Remote'),
        job('Felix', 'Senior Engineer'),
        job('truelogic', 'Senior Engineer (Node) - Media - Brazil/Remote', 'yes'),
        job('truelogic', 'Senior Engineer (Java) - Media (Brazil)'),
        job('Oowlish', 'Senior .NET Engineer (São Paulo)'),
        job('Oowlish Technology', 'Senior .NET Engineer')
    ]);
    assert.deepEqual(groups.map(({ length }) => length), [2, 1, 1, 2]);
    assert.match(groups[0][0].title, /Brazil/);

    const { isVersion } = await import('#shared/parser/versions.js');
    const hired = (name: string) => ({
        ...job('Agency', 'Founding Engineer'),
        client: { name, site: '', why: '' }
    });
    assert.ok(isVersion(hired('Acme'), hired('acme')));
    assert.ok(!isVersion(hired('Acme'), hired('Globex')));
    const named = (name: string) => job(name, 'Engineer');
    assert.ok(isVersion(named('Acme (Globex)'), named('Globex (Acme)')));
    assert.ok(isVersion(named('Acme (Globex)'), named('Globex')));
    assert.ok(!isVersion(named('Acme (YC S25)'), named('Globex (YC S25)')));
});

test('first: the one row a query must give, or an error', async () => {
    const { first } = await import('#core/util.js');
    assert.equal(first([3, 4]), 3);
    assert.throws(() => first([], 'job'), /There is no job/);
});
