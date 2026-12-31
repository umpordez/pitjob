import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Profile } from '#shared/profile.js';
import {
    boardSources, findBoards, findOwnBoard
} from '#core/crawler/job-sources/boards/find.js';
import { AshbyBoard } from '#core/crawler/job-sources/boards/ashby.js';
import {
    GreenhouseBoard
} from '#core/crawler/job-sources/boards/greenhouse.js';
import { LeverBoard } from '#core/crawler/job-sources/boards/lever.js';
import { BreezyBoard } from '#core/crawler/job-sources/boards/breezy.js';
import { GemBoard } from '#core/crawler/job-sources/boards/gem.js';
import { ManatalBoard } from '#core/crawler/job-sources/boards/manatal.js';
import {
    RipplingBoard
} from '#core/crawler/job-sources/boards/rippling.js';
import {
    SmartRecruitersBoard
} from '#core/crawler/job-sources/boards/smartrecruiters.js';
import {
    TeamtailorBoard
} from '#core/crawler/job-sources/boards/teamtailor.js';
import { WorkableBoard } from '#core/crawler/job-sources/boards/workable.js';
import { FourDayWeek } from '#core/crawler/job-sources/sites/fourdayweek.js';
import { Freehire } from '#core/crawler/job-sources/sites/freehire.js';
import { fits, queries, relevance } from '#core/crawler/job-sources/fits.js';
import { countryCode } from '#core/parser/country.js';
import { GitHub } from '#core/crawler/job-sources/sites/github.js';
import { HackerNews, latestThread } from '#core/crawler/job-sources/sites/hackernews.js';
import { YCombinator } from '#core/crawler/job-sources/sites/ycombinator.js';
import { Himalayas } from '#core/crawler/job-sources/sites/himalayas.js';
import { unique, toDate, toSalary } from '#core/crawler/job-sources/items.js';
import { SOURCES } from '#core/crawler/job-sources/index.js';
import { JobData, onePerRole } from '#core/crawler/job-sources/sites/jobdata.js';
import { Jobicy } from '#core/crawler/job-sources/sites/jobicy.js';
import { RemoteOk } from '#core/crawler/job-sources/sites/remoteok.js';
import { Remotive } from '#core/crawler/job-sources/sites/remotive.js';
import { Feed, NorteRemoto, WeWorkRemotely } from '#core/crawler/job-sources/sites/rss.js';
import { toText } from '#core/crawler/text.js';
import type { FoundJob } from '#core/crawler/job-sources/types.js';
import { readFacts } from '#core/parser/facts.js';
import { Braintrust } from '#core/crawler/job-sources/sites/braintrust.js';
import { RemoteJobs } from '#core/crawler/job-sources/sites/remotejobs.js';
import { ProgramaThor } from '#core/crawler/job-sources/sites/programathor.js';
import { Remotar } from '#core/crawler/job-sources/sites/remotar.js';
import { Workable } from '#core/crawler/job-sources/sites/workable.js';
import { WorkingNomads } from '#core/crawler/job-sources/sites/workingnomads.js';

const PROFILE = {
    titles: ['Senior Software Engineer', 'Backend Engineer'],
    skills: ['Node.js', 'TypeScript', 'Go', 'C#'],
    terms: ['latam']
} as Profile;

function job(changes: Partial<FoundJob>): FoundJob {
    return {
        external_id: '1', url: 'https://example.com/1', title: '',
        company: 'Acme', location: '', salary: '', description: '',
        posted_on: null, ...changes
    };
}

function daysAgo(days: number): string {
    return new Date(Date.now() - days * 86_400_000)
        .toISOString().slice(0, 10);
}

test('fits: titles, skills and terms of the profile', () => {
    for (const title of [
        'Software Engineer', 'Sr. Backend Engineer (Remote)',
        'TypeScript Wizard', 'Go Developer', 'C# Developer',
        'Developer (LATAM)'
    ]) {
        assert.equal(fits(job({ title }), PROFILE), true, title);
    }
    for (const title of [
        'Senior Sales Executive', 'Django Developer', 'Golang Recruiter',
        'Mechanical Engineer', 'Account Manager, LATAM',
        'Inside Sales Contractor'
    ]) {
        assert.equal(fits(job({ title }), PROFILE), false, title);
    }
});

test('fits: a generic title needs two skills in the description', () => {
    const title = 'Full-Stack Developer';
    const withText = (description: string) =>
        fits(job({ title, description }), PROFILE);
    assert.equal(withText(''), false);
    assert.equal(withText('We use Node.js and React.'), false);
    assert.equal(withText('We use Node.js and TypeScript.'), true);
});

test('relevance: the title counts more than the text', () => {
    const points = (title: string, description = '') =>
        relevance({ title, description }, PROFILE);
    assert.equal(points('Linux Kernel Engineer'), 0);
    assert.equal(points('Backend Engineer'), 3);
    assert.equal(points('Backend Engineer, Node.js', 'TypeScript, latam'), 7);
});

test('fits: only what was posted in the last 45 days', () => {
    const title = 'Backend Engineer';
    assert.equal(fits(job({ title, posted_on: daysAgo(44) }), PROFILE), true);
    assert.equal(fits(job({ title, posted_on: daysAgo(46) }), PROFILE), false);
    assert.equal(
        fits(job({ title, posted_on: daysAgo(300) }), PROFILE, true), true
    );
    assert.equal(fits(job({ title, posted_on: null }), PROFILE), true);
});

test('queries: titles first, no repeats', () => {
    assert.deepEqual(queries(PROFILE, 3), [
        'senior software engineer', 'backend engineer', 'node.js'
    ]);
});

test('toText keeps the lines and drops the tags', () => {
    assert.equal(
        toText('<p>Hi&nbsp;<b>there</b> &amp; all</p><ul><li>One</li>'
            + '<li>Two &#8211; 2</li></ul><script>x()</script>a<br/>b'),
        'Hi there & all\n\n- One\n- Two \u2013 2\n\na\nb'
    );
    assert.equal(toText('x'.repeat(13_000)).length, 12_000);
});

test('toDate and toSalary', () => {
    assert.equal(toDate('2026-12-14T11:20:21+00:00'), '2026-12-14');
    assert.equal(toDate('Tue, 24 Nov 2026 15:28:47 GMT'), '2026-11-24');
    assert.equal(toDate(1797340164), '2026-12-15');
    assert.equal(toDate(1772012537082), '2026-02-25');
    assert.equal(toDate('soon'), null);
    assert.equal(toDate(null), null);
    assert.equal(toSalary(90000, 120000, 'USD', 'year'),
        'USD 90,000 - 120,000 / year');
    assert.equal(toSalary(0, 0, 'USD', 'year'), '');
});

test('unique drops repeats and cuts the list', () => {
    const jobs = ['a', 'b', 'a', 'c'].map(external_id => ({ external_id }));
    assert.deepEqual(unique(jobs, 2).map(j => j.external_id), ['a', 'b']);
});

test('source ids are unique and lowercase', () => {
    const ids = SOURCES.map(source => source.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) {
        assert.match(id, /^[a-z-]+$/);
    }
});

test('boardSources reads one board per line', () => {
    const sources = boardSources([
        '# companies I like', '', 'greenhouse:sezzle', ' Ashby : kraken.com ',
        'lever:superside', 'workday:acme', 'nonsense', 'greenhouse:sezzle'
    ].join('\n'));
    assert.deepEqual(sources.map(source => source.id), [
        'greenhouse:sezzle', 'ashby:kraken.com', 'lever:superside'
    ]);
    assert.equal(sources[1].url, 'https://jobs.ashbyhq.com/kraken.com');
});

test('greenhouse', () => {
    const [found, ...rest] = new GreenhouseBoard().parse({
        jobs: [{
            id: 8955474002,
            absolute_url: 'https://job-boards.greenhouse.io/gitlab/jobs/8955474002',
            title: 'Associate Backend Engineer',
            company_name: 'GitLab',
            location: { name: 'Remote, United Kingdom' },
            content: '&lt;div class=&quot;intro&quot;&gt;&lt;p&gt;GitLab &amp;amp; you&lt;/p&gt;&lt;/div&gt;',
            first_published: `${daysAgo(3)}T19:03:42Z`,
            updated_at: '2026-12-14T05:55:51-05:00'
        }, { id: 'broken' }]
    }, 'gitlab');
    assert.deepEqual(rest, []);
    assert.deepEqual(found, {
        external_id: '8955474002',
        url: 'https://job-boards.greenhouse.io/gitlab/jobs/8955474002',
        title: 'Associate Backend Engineer',
        company: 'GitLab',
        location: 'Remote, United Kingdom',
        salary: '',
        description: 'GitLab & you',
        posted_on: daysAgo(3),
        apply_by: null
    });
});

test('lever', () => {
    const [found] = new LeverBoard().parse([{
        id: '164e09f2',
        hostedUrl: 'https://jobs.lever.co/superside/164e09f2',
        text: 'Account Director',
        categories: {
            commitment: 'Contractor', location: 'Global',
            allLocations: ['Global']
        },
        workplaceType: 'remote',
        descriptionPlain: 'Superside is hiring.',
        lists: [{ text: 'What you will do', content: '<li>Own it</li>' }],
        additionalPlain: 'Why join us?',
        createdAt: 1772012537082
    }], 'superside');
    assert.equal(found.company, 'superside');
    assert.equal(found.location, 'Global, remote, Contractor');
    assert.equal(found.description,
        'Superside is hiring.\n\nWhat you will do\n- Own it\n\nWhy join us?');
    assert.equal(found.posted_on, '2026-02-25');

    const [odd] = new LeverBoard().parse([{
        id: '2', hostedUrl: 'https://jobs.lever.co/acme/2', text: 'Dev',
        descriptionPlain: '', salaryDescriptionPlain: 'All of it is here.'
    }], 'acme');
    assert.equal(odd.description, 'All of it is here.');
});

test('ashby', () => {
    const jobs = new AshbyBoard().parse({
        jobs: [{
            id: '01227d50',
            title: 'Backend Engineer ',
            location: 'Remote',
            secondaryLocations: [{ location: 'Brazil' }],
            publishedAt: '2026-09-15T22:49:55.215+00:00',
            isListed: true,
            workplaceType: 'Remote',
            employmentType: 'FullTime',
            jobUrl: 'https://jobs.ashbyhq.com/infisical/01227d50',
            descriptionPlain: 'Infisical is open source.',
            compensation: { compensationTierSummary: '$120K \u2013 $180K' }
        }, {
            id: 'hidden', title: 'Secret', isListed: false,
            jobUrl: 'https://jobs.ashbyhq.com/infisical/hidden'
        }]
    }, 'infisical');
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].title, 'Backend Engineer');
    assert.equal(jobs[0].location, 'Remote, Brazil, FullTime');
    assert.equal(jobs[0].posted_on, '2026-09-15');
    assert.equal(jobs[0].salary, '$120K \u2013 $180K');
});

test('remotive', () => {
    const [found] = new Remotive().parse({
        'job-count': 1,
        jobs: [{
            id: 1680495,
            url: 'https://remotive.com/remote-jobs/software-dev/dev-1680495',
            title: 'Full-Stack Developer',
            company_name: 'Coalition Technologies ',
            candidate_required_location: 'Worldwide',
            salary: '$35k - $52k',
            description: '<p class="h3">We are hiring.</p>',
            publication_date: '2026-12-11T20:18:13'
        }]
    });
    assert.deepEqual(found, {
        external_id: '1680495',
        url: 'https://remotive.com/remote-jobs/software-dev/dev-1680495',
        title: 'Full-Stack Developer',
        company: 'Coalition Technologies',
        location: 'Worldwide',
        salary: '$35k - $52k',
        description: 'We are hiring.',
        posted_on: '2026-12-11'
    });
});

test('remoteok skips its terms of use', () => {
    const jobs = new RemoteOk().parse([
        { last_updated: 1797343208, legal: 'API Terms of Service…' },
        {
            id: '1138925',
            date: '2026-12-14T11:20:21+00:00',
            company: 'Thomson Reuters',
            position: 'Senior Backend Engineer',
            description: '<p><b>Job Description </b></p>',
            location: 'US Only',
            salary_min: 0,
            salary_max: 0,
            url: 'https://remoteOK.com/remote-jobs/1138925'
        }
    ]);
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].title, 'Senior Backend Engineer');
    assert.equal(jobs[0].salary, '');
    assert.equal(jobs[0].posted_on, '2026-12-14');
});

const IN_BRAZIL = { location: 'Brazil, UTC-3' } as Profile;

test('himalayas', () => {
    const [found] = new Himalayas().parse({
        totalCount: 1,
        jobs: [{
            title: 'TypeScript Engineer',
            companyName: 'Blite',
            minSalary: 67200,
            maxSalary: 86400,
            salaryPeriod: 'annual',
            currency: 'USD',
            locationRestrictions: ['Brazil', 'Argentina'],
            description: '<p>Node e Angular</p>',
            pubDate: 1797340164,
            guid: 'https://himalayas.app/companies/blite/jobs/ts-engineer'
        }]
    }, IN_BRAZIL);
    assert.equal(found.external_id, found.url);
    assert.equal(found.location, 'Brazil, Argentina');
    assert.equal(found.salary, 'USD 67,200 - 86,400 / annual');
    assert.equal(found.posted_on, '2026-12-15');
    assert.equal(
        new Himalayas().parse({ jobs: [{ ...{
            title: 'X', companyName: 'Y', guid: 'https://himalayas.app/x'
        } }] }, IN_BRAZIL)[0].location,
        'Worldwide'
    );
    const many = [...'ABCDEFGHIJKLM', 'Brazil'];
    assert.match(new Himalayas().parse({ jobs: [{
        title: 'X', companyName: 'Y', guid: 'https://himalayas.app/x',
        locationRestrictions: many
    }] }, IN_BRAZIL)[0].location, /^Brazil, A, .*…$/);
});

test('jobicy', () => {
    const [found] = new Jobicy().parse({
        jobs: [{
            id: 169096,
            url: 'https://jobicy.com/jobs/169096-engineer',
            jobTitle: 'Senior Software Engineer, Product&#8211;AI',
            companyName: 'Nebius',
            jobGeo: 'LATAM,  Canada,  USA',
            jobDescription: '<p><strong>About</strong> Nebius</p>',
            pubDate: '2026-12-15T04:29:52+00:00',
            salaryMin: 184000,
            salaryMax: 318000,
            salaryCurrency: 'USD',
            salaryPeriod: 'yearly'
        }]
    });
    assert.equal(found.title, 'Senior Software Engineer, Product\u2013AI');
    assert.equal(found.location, 'LATAM, Canada, USA');
    assert.equal(found.salary, 'USD 184,000 - 318,000 / yearly');
});

test('we work remotely: "Company: Title"', () => {
    const [found] = new WeWorkRemotely().parse(`<rss><channel><title>Feed</title><item>
      <media:content url="https://example.com/logo.gif" type="image/png"/>
      <title>A.Team: Senior Independent Software Developer ($90-$170/hr)</title>
      <region>Anywhere in the World</region>
      <description>&lt;p&gt;&lt;strong&gt;HQ:&lt;/strong&gt; NYC&lt;/p&gt;</description>
      <pubDate>Sun, 13 Dec 2026 17:30:51 +0000</pubDate>
      <guid>https://weworkremotely.com/remote-jobs/a-team-dev</guid>
      <link>https://weworkremotely.com/remote-jobs/a-team-dev?utm_source=rss&amp;utm_medium=feed</link>
    </item></channel></rss>`);
    assert.deepEqual(found, {
        external_id: 'https://weworkremotely.com/remote-jobs/a-team-dev',
        url: 'https://weworkremotely.com/remote-jobs/a-team-dev?utm_source=rss&utm_medium=feed',
        title: 'Senior Independent Software Developer ($90-$170/hr)',
        company: 'A.Team',
        location: 'Anywhere in the World',
        salary: '',
        description: 'HQ: NYC',
        posted_on: '2026-12-13'
    });
});

test('real work from anywhere: "Title at Company"', () => {
    const [found] = new Feed('', '', '', '').parse(`<rss><channel><item>
          <title><![CDATA[Backend Engineer (Remote) at MEYA HOLDINGS LTD]]></title>
          <description><![CDATA[<p>We are looking.</p><ul><li><p>One</p></li></ul>]]></description>
          <link>https://www.realworkfromanywhere.com/jobs/backend-4379</link>
          <guid>https://www.realworkfromanywhere.com/jobs/backend-4379</guid>
          <pubDate>Tue, 24 Nov 2026 15:28:47 GMT</pubDate>
          <author><![CDATA[MEYA HOLDINGS LTD]]></author>
          <enclosure url="https://img.example.com/a.jpg" type="image/jpeg" length="0" />
        </item></channel></rss>`);
    assert.equal(found.title, 'Backend Engineer (Remote)');
    assert.equal(found.company, 'MEYA HOLDINGS LTD');
    assert.equal(found.description, 'We are looking.\n\n- One');
    assert.equal(found.posted_on, '2026-11-24');
});

test('norte remoto: "Title · Company", and the countries in the text', () => {
    const [found] = new NorteRemoto().parse(`<rss><channel><item>
      <title>AI Engineer - Agents &amp; Automation · Acme</title>
      <link>https://norteremoto.app/en/job/acme-ai-1/</link>
      <guid>https://norteremoto.app/en/job/acme-ai-1/</guid>
      <pubDate>Fri, 25 Dec 2026 23:08:05 GMT</pubDate>
      <description>Argentina, Brazil. About us. We build agents</description>
    </item></channel></rss>`);
    assert.equal(found.title, 'AI Engineer - Agents & Automation');
    assert.equal(found.company, 'Acme');
    assert.equal(found.location, 'Remote, Argentina, Brazil');
    assert.equal(found.description, 'Argentina, Brazil. About us. We build agents');
    assert.equal(found.posted_on, '2026-12-25');
});

test('4 day week: a broken job does not make a full page the last one',
    async t => {
        const jobsFrom = (start: number, count: number) =>
            Array.from({ length: count }, (_, at) => ({
                id: `a${start + at}`, title: 'Engineer',
                url: `https://4dayweek.io/job/a${start + at}`
            }));
        t.mock.method(globalThis, 'fetch', async (url: string) =>
            Response.json({
                data: String(url).includes('page=1')
                    ? [...jobsFrom(0, 99), { id: 'broken' }]
                    : jobsFrom(99, 1)
            }));
        const found = await new FourDayWeek().find(
            { location: 'Brazil' } as Profile, AbortSignal.timeout(20_000)
        );
        assert.equal(found.length, 100);
    });

test('4 day week: pay in cents, and only the remote places', () => {
    const [found, ...rest] = new FourDayWeek().parse({
        data: [{
            id: 'a1', title: 'Senior Software Engineer',
            url: 'https://4dayweek.io/job/a1', description: 'Node.js',
            locations: [
                { country: 'Brazil', work_arrangement: 'remote' },
                { country: 'Brazil', work_arrangement: 'remote' },
                { country: 'Canada', work_arrangement: 'onsite' }
            ],
            salary_min: 10000000, salary_max: 12000000,
            salary_currency: 'USD', salary_period: 'year',
            posted_at: '2026-12-22T16:11:45Z',
            company: { name: 'Acme', website: 'https://acme.com' }
        }, { id: 'broken' }]
    });
    assert.equal(rest.length, 0);
    assert.equal(found.location, 'Remote, Brazil');
    assert.equal(found.salary, 'USD 100,000 - 120,000 / year');
    assert.equal(found.company_site, 'https://acme.com');
    assert.equal(found.posted_on, '2026-12-22');
});

test('working nomads', () => {
    const [found] = new WorkingNomads().parse([{
        url: 'https://www.workingnomads.com/job/go/2097825/',
        title: 'Senior Magento Developer',
        description: '<p><a href="https://lemon.io">Apply</a></p>',
        company_name: 'lemon.io',
        category_name: 'Development',
        tags: 'magento,php',
        location: 'Europe, Latin America',
        pub_date: '2026-12-14T14:00:37-05:00'
    }]);
    assert.equal(found.external_id, found.url);
    assert.equal(found.company, 'lemon.io');
    assert.equal(found.description, 'Apply');
    assert.equal(found.posted_on, '2026-12-14');
});

test('hacker news: the thread and its top-level comments', () => {
    assert.equal(latestThread({
        hits: [
            { objectID: '50716605', title: 'Ask HN: Who wants to be hired? (December 2026)' },
            { objectID: '50716606', title: 'Ask HN: Who is hiring? (December 2026)' },
            { objectID: '50338728', title: 'Ask HN: Who is hiring? (November 2026)' }
        ]
    }), '50716606');

    const jobs = new HackerNews().parse({
        hits: [{
            objectID: '50899456',
            comment_text: 'SpendAi | Senior Backend Engineer | REMOTE (Americas)'
                + ' | Full-time | $110k\u2013$200k<p>We use AI on procurement data.',
            parent_id: 50716606,
            story_id: 50716606,
            created_at: '2026-12-15T00:46:45Z'
        }, {
            objectID: '50899999',
            comment_text: 'Is this open to Europe?',
            parent_id: 50899456,
            story_id: 50716606,
            created_at: '2026-12-15T01:00:00Z'
        }]
    });
    assert.equal(jobs.length, 1);
    assert.deepEqual({ ...jobs[0], description: '' }, {
        external_id: '50899456',
        url: 'https://news.ycombinator.com/item?id=50899456',
        title: 'Senior Backend Engineer',
        company: 'SpendAi',
        location: 'REMOTE (Americas)',
        salary: '$110k\u2013$200k',
        description: '',
        posted_on: '2026-12-15'
    });
    assert.match(jobs[0].description, /\n\nWe use AI on procurement data\.$/);
});

test('github: "[Role] Company - Place"', () => {
    const [found, other] = new GitHub().parse([
        '[Senior DevOps & Platform Engineer] Inventeer - Remoto, Brasil',
        '[Remoto] Desenvolvedor Python - Dados @ hsnlabs'
    ].map((title, at) => ({
        html_url: `https://github.com/DevOps-Brasil/Vagas/issues/${at}`,
        title,
        created_at: '2026-12-02T10:00:00Z'
    })));
    assert.equal(found?.title, 'Senior DevOps & Platform Engineer');
    assert.equal(found?.company, 'Inventeer');
    assert.equal(found?.location, 'Remoto, Brasil');
    assert.equal(other?.title, 'Desenvolvedor Python - Dados');
    assert.equal(other?.company, 'hsnlabs');
    assert.equal(other?.location, 'Remoto');
});

test('programathor: the labels leave the title', () => {
    const [found, sharp] = new ProgramaThor().parse(`<rss><channel><item>
      <title>Vaga: Senior React &amp; Node Developer #Sênior #Full Stack</title>
      <description>We work with **funded startups**.</description>
      <pubDate>Wed, 25 Nov 2026 12:46:00 -0300</pubDate>
      <link>http://programathor.com.br/jobs/33946-senior-react-node?utm_source=social&amp;utm_campaign=flux-rss</link>
    </item><item>
      <title>Vaga: Desenvolvedor(a) .NET, C# #Pleno #Full Stack</title>
      <link>http://programathor.com.br/jobs/33992-net</link>
    </item></channel></rss>`);
    assert.deepEqual(found, {
        external_id: '33946',
        url: 'https://programathor.com.br/jobs/33946-senior-react-node',
        title: 'Senior React & Node Developer',
        company: '',
        location: 'Brazil',
        salary: '',
        description: 'Labels: Sênior, Full Stack\n\n'
            + 'We work with **funded startups**.',
        posted_on: '2026-11-25'
    });
    assert.equal(sharp?.title, 'Desenvolvedor(a) .NET, C#');
});

test('github: "[Place] Role na Company"', () => {
    const jobs = new GitHub().parse([{
        html_url: 'https://github.com/backend-br/vagas/issues/12509',
        title: '[Remoto] Pessoa Desenvolvedora Full-Stack Sênior (React)'
            + ' na Magic Hour | PJ',
        body: '### Sobre a empresa\n\nSomos a Magic Hour.',
        created_at: '2026-12-09T18:59:29Z',
        labels: [{ name: 'PJ' }, { name: 'Sênior' }]
    }, {
        html_url: 'https://github.com/backend-br/vagas/pull/1',
        title: 'Fix the template',
        created_at: '2026-12-09T18:59:29Z',
        labels: [],
        pull_request: {}
    }, {
        html_url: 'https://github.com/backend-br/vagas/issues/2',
        title: 'CTO / Head de Tecnologia',
        body: null,
        created_at: '2026-12-04T10:00:00Z',
        labels: []
    }]);
    assert.equal(jobs.length, 2);
    assert.deepEqual(jobs[0], {
        external_id: 'https://github.com/backend-br/vagas/issues/12509',
        url: 'https://github.com/backend-br/vagas/issues/12509',
        title: 'Pessoa Desenvolvedora Full-Stack Sênior (React)',
        company: 'Magic Hour',
        location: 'Remoto',
        salary: '',
        description: 'Labels: PJ, Sênior\n\n### Sobre a empresa\n\n'
            + 'Somos a Magic Hour.',
        posted_on: '2026-12-09'
    });
    assert.equal(jobs[1].title, 'CTO / Head de Tecnologia');
    assert.equal(jobs[1].company, '');
});

test('get on board: remote, from where the person lives', async () => {
    const { GetOnBoard } = await import(
        '#core/crawler/job-sources/sites/getonbrd.js'
    );
    const site = new GetOnBoard();
    const HOME = {
        location: 'Brazil, UTC-3',
        known: { regions: ['brazil', 'latam', 'worldwide'] }
    } as Profile;
    const one = (id: string, remote_modality: string, place?: string) => ({
        id,
        attributes: {
            location_tenants: { data: place ? [{ id: place }] : [] },
            title: 'Node.js Engineer', description: '<p>Build APIs</p>',
            remote_modality, countries: ['Brazil'], min_salary: 4000,
            max_salary: 6000, published_at: 1797000000,
            company: { data: { attributes: { name: 'Acme' } } }
        },
        links: { public_url: `https://www.getonbrd.com/jobs/${id}` }
    });
    const jobs = site.parse({
        data: [
            one('a', 'fully_remote'), one('b', 'remote_local', 'chile'),
            one('c', 'remote_local', 'brasil'), one('d', 'hybrid', 'brasil'),
            one('e', 'remote_local', 'south_america')
        ]
    }, HOME);
    assert.deepEqual(jobs.map(found => found.external_id), ['a', 'c', 'e']);
    assert.equal(jobs[2].location, 'Remote, South America, Brazil');
    assert.equal(jobs[0].company, 'Acme');
    assert.equal(jobs[0].salary, 'USD 4000 - 6000 a month');
    assert.equal(jobs[0].location, 'Remote, Brazil');
});

test('recruitee: one of each title', async () => {
    const { RecruiteeBoard } = await import('#core/crawler/job-sources/boards/recruitee.js');
    const offer = (id: number) => ({
        id, title: 'Backend Engineer', remote: true, location: 'Worldwide',
        careers_url: `https://acme.recruitee.com/o/${id}`,
        description: '<p>Node.js</p>', published_at: null
    });
    const jobs = new RecruiteeBoard().parse({ offers: [offer(1), offer(2)] }, 'acme');
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].location, 'Remote, Worldwide');
    assert.equal(jobs[0].company, 'acme');

    const [both] = new RecruiteeBoard().parse({ offers: ['Peru', 'Brazil'].map(
        (country, at) => ({
            ...offer(at), location: 'Remote job', locations: [{ country }]
        })
    ) }, 'acme');
    assert.equal(both.location, 'Remote, Peru, Brazil');
});

test('workable: the kind of contract is kept, TELECOMMUTE is not', () => {
    const [found] = new Workable().parse({ jobs: [{
        id: '415a', title: 'React Engineer', url: 'https://jobs.workable.com/view/1',
        description: '<p>Build.</p>', requirementsSection: '<ul><li>React</li></ul>',
        benefitsSection: null, employmentType: 'Contract', workplace: 'remote',
        locations: ['TELECOMMUTE', 'Brazil'], created: '2026-12-10T22:48:28.771Z',
        company: { title: 'Acme ' }
    }], nextPageToken: null });
    assert.equal(found.location, 'Remote, Brazil');
    assert.equal(found.company, 'Acme');
    assert.equal(found.description,
        'Employment: Contract\n\nBuild.\n\n- React');
    assert.equal(readFacts(found).contract, 'contractor');
});

test('remotar: the tags are in the text, the zero salary is not', () => {
    const [found] = new Remotar().parse({ data: [{
        id: 176739, title: 'Dev Full Stack', subtitle: 'Node', type: 'remote',
        description: '<p>Vaga</p>', externalLink: 'https://acme.com/vaga/1',
        createdAt: '2026-12-15T14:22:39.021-03:00', company: { name: 'Acme' },
        jobSalary: { from: 0, to: 0, currency: 'BRL' },
        jobTags: [{ tag: { name: 'PJ' } }]
    }, { id: 2, title: 'Presencial', type: 'onsite' }] });
    assert.equal(found.url, 'https://acme.com/vaga/1');
    assert.equal(found.salary, '');
    assert.equal(found.description, 'Tags: PJ\n\nNode\n\nVaga');
});

test('braintrust: rate, place and skills', () => {
    const [found] = new Braintrust().parse({ results: [{
        id: 19272, title: 'Architect', employer: { name: 'Acme' },
        role: { name: 'Engineering' }, job_type: 'freelance',
        budget_minimum_usd: '30.00', budget_maximum_usd: '50.00',
        payment_type: 'hourly', locations: [{ location: 'Mexico' }],
        main_skills: [{ name: 'Node.js' }], created: '2026-12-15T14:16:06.766Z'
    }], next: null });
    assert.equal(found.salary, 'USD 30 - 50 / hour');
    assert.equal(found.location, 'Remote, Mexico');
    assert.match(found.description, /Skills: Node\.js/);
});

test('hacker news jobs: company and role out of one line', () => {
    const [found] = new YCombinator().parse([{
        id: 1, time: 1765800000, url: 'https://acme.com/jobs',
        title: 'Acme (YC W25) Is Hiring a Founding Engineer (Remote)'
    }]);
    assert.equal(found.company, 'Acme');
    assert.equal(found.title, 'Founding Engineer (Remote)');
    assert.equal(found.location, 'Remote');
});

test('gem and workable boards', () => {
    const [gem] = new GemBoard().parse([{
        id: 'a1', absolute_url: 'https://jobs.gem.com/felix/a1',
        title: 'Backend Engineer ', location: { name: 'Brazil - Remote' },
        location_type: 'remote', employment_type: 'full_time',
        content_plain: 'Build.', first_published_at: '2026-12-10T02:17:41.914Z'
    }], 'felix');
    assert.equal(gem.location, 'Brazil - Remote, remote, full_time');
    assert.equal(gem.posted_on, '2026-12-10');

    const [workableJob] = new WorkableBoard().parse({ name: 'LawnStarter', jobs: [{
        shortcode: '086A', title: 'Engineer', telecommuting: true,
        url: 'https://apply.workable.com/j/086A', employment_type: 'Contract',
        created_at: '2026-04-17', published_on: '2026-12-10',
        description: '<p>Hi</p>',
        locations: [{ country: 'Brazil', city: '' }]
    }] }, 'lawnstarter');
    assert.equal(workableJob.location, 'Remote, Brazil');
    assert.equal(workableJob.posted_on, '2026-12-10');
    assert.equal(workableJob.description, 'Employment: Contract\n\nHi');
});

test('rippling: one job for all its places, filled by its page', () => {
    const item = {
        uuid: 'fe8d', name: 'Full-Stack Engineer ',
        url: 'https://ats.rippling.com/acme/jobs/fe8d',
        workLocation: { label: 'Brazil' }
    };
    const jobs = new RipplingBoard().parse([
        item, { ...item, workLocation: { label: 'Mexico' } }, { uuid: 1 }
    ], 'acme-careers');
    assert.equal(jobs.length, 1);
    const [job] = jobs;
    assert.equal(job.location, 'Brazil, Mexico');
    const filled = new RipplingBoard().addDetails({
        description: { company: '<p>Us</p>', role: '<p>Build.</p>' },
        employmentType: { id: 'Contractor' },
        createdOn: '2026-11-06T10:52:42.125000-07:00'
    }, job);
    assert.equal(filled.title, 'Full-Stack Engineer');
    assert.equal(filled.company, 'acme');
    assert.equal(filled.posted_on, '2026-11-06');
    assert.equal(filled.description,
        'Employment: Contractor\n\nBuild.\n\nUs');
});

test('smartrecruiters: the list, filled by the page of the job', () => {
    const [job] = new SmartRecruitersBoard().parse({ content: [{
        id: '7440', name: 'AI Engineer', company: { name: 'Acme Studios' },
        releasedDate: '2026-12-11T22:32:03.221Z',
        location: { remote: true, hybrid: false,
            fullLocation: 'São Paulo, SP, Brazil' }
    }] }, 'AcmeStudios');
    assert.equal(job.url, 'https://jobs.smartrecruiters.com/AcmeStudios/7440');
    assert.equal(job.location, 'Remote, São Paulo, SP, Brazil');
    assert.equal(job.posted_on, '2026-12-11');
    const filled = new SmartRecruitersBoard().addDetails({
        typeOfEmployment: { label: 'Contract' },
        jobAd: { sections: {
            companyDescription: { text: '' },
            jobDescription: { text: '<p>Build.</p>' },
            qualifications: { text: '<p>Node</p>' }
        } }
    }, job);
    assert.equal(filled.company, 'Acme Studios');
    assert.equal(filled.description,
        'Employment: Contract\n\nBuild.\n\nNode');
});

test('teamtailor and manatal boards', () => {
    const [team] = new TeamtailorBoard().parse({ title: 'Jobsity', items: [{
        id: '7e53', title: 'Node Engineer ', content_html: '<p>Build.</p>',
        url: 'https://jobsity.na.teamtailor.com/jobs/7-node',
        date_published: '2026-12-07T16:43:36-06:00',
        _jobposting: {
            jobLocationType: 'TELECOMMUTE',
            applicantLocationRequirements: { name: 'United States' },
            jobLocation: [{ address: {
                addressLocality: 'LATAM', addressCountry: 'CO'
            } }]
        }
    }] }, 'jobsity.na');
    assert.equal(team.location, 'Remote, LATAM, CO');
    assert.equal(team.company, 'Jobsity');
    assert.equal(team.posted_on, '2026-12-07');

    const item = {
        id: '8de1', is_hide_salary: false, payment_frequency: 'month',
        currency: 'USD', minimum_salary: '5500.00', maximum_salary: '7000.00',
        location: { country: 'Argentina', city: '' },
        translations: [{ name: 'Engineer', description: '<p>Hi</p>' }]
    };
    const [open, hidden] = new ManatalBoard().parse({ items: [
        item, { ...item, is_hide_salary: true, minimum_salary: null }
    ] }, 'acme');
    assert.equal(open.url, 'https://acme.careers-page.com/jobs/8de1');
    assert.equal(open.salary, 'USD 5,500 - 7,000 / month');
    assert.equal(hidden.salary, '');
    const [old] = new ManatalBoard().parse({ results: [{
        hash: 'RY9', position_name: 'Engineer', description: '<p>Hi</p>',
        country: '', city: '', is_remote: true
    }] }, 'acme');
    assert.equal(old.url, 'https://www.careers-page.com/acme/job/RY9');
    assert.equal(old.location, 'Remote');
});

test('breezy: every country, and the pay', () => {
    const [found] = new BreezyBoard().parse([{
        id: '6afe', name: ' Engineer ', url: 'https://acme.breezy.hr/p/6afe',
        published_date: '2026-10-06T14:33:51.958Z', type: { name: 'Contract' },
        salary: '$6,000 \u2013 $9,000 / month', company: { name: 'Acme' },
        location: { name: 'Colombia', is_remote: true },
        locations: [
            { name: 'Colombia', is_remote: true },
            { name: 'Brazil', is_remote: true }
        ],
        description: '<p>Build.</p>'
    }], 'acme');
    assert.equal(found.title, 'Engineer');
    assert.equal(found.location, 'Remote, Colombia, Brazil, Contract');
    assert.equal(found.salary, '$6,000 \u2013 $9,000 / month');
    assert.equal(found.description, 'Build.');
    assert.equal(found.posted_on, '2026-10-06');
});

test('jobdata: one job per role, with every place it is open in', () => {
    const [lima, cusco, other] = ['Lima, PE', 'Cusco, PE', 'Brazil']
        .map((location, id) => ({
            id, location, title: id < 2 ? 'Backend Dev' : 'Node Dev',
            company: { name: 'Acme', website_url: 'https://acme.com' },
            published: '2026-12-28T10:00:00Z', description: '<p>Node</p>',
            application_url: `https://jobs.lever.co/acme/${id}`,
            salary_min: '5000.00', salary_max: null, salary_currency: 'USD'
        }));
    const found = onePerRole(new JobData().parse({
        results: [lima, cusco, other, { id: 9 }]
    }));
    assert.equal(found.length, 2);
    assert.equal(found[0]?.location, 'Remote, Lima, PE; Cusco, PE');
    assert.equal(found[0]?.posted_on, '2026-12-28');
    assert.equal(found[0]?.salary, 'USD 5,000');
    assert.equal(found[0]?.board, 'lever:acme');
});

test('freehire: regions in words, closed jobs out', () => {
    const base = {
        title: 'Dev', company: 'Acme', location: 'Peru', description: 'x',
        regions: ['latam'], posted_at: '2026-12-15T13:42:15Z',
        enrichment: {
            salary_min: 5000, salary_max: 7000, salary_currency: 'USD',
            salary_period: 'month'
        }
    };
    const found = new Freehire().parse({ data: [
        { ...base, public_slug: 'a', apply_url: 'https://freehire.me/a' },
        {
            ...base, public_slug: 'b', apply_url: 'https://freehire.me/b',
            closed_at: '2026-12-15T00:00:00Z'
        }
    ] });
    assert.equal(found.length, 1);
    assert.equal(found[0].location, 'Remote, Peru, Latin America');
    assert.equal(found[0].via, '');
    const [onlyPeru] = new Freehire().parse({ data: [{
        ...base, countries: ['pe'], public_slug: 'c',
        apply_url: 'https://freehire.me/c'
    }] });
    assert.equal(onlyPeru.location, 'Remote, Peru');
    assert.equal(found[0].salary, 'USD 5,000 - 7,000 / month');
});

test('freehire: the board of the company comes out of their id', () => {
    const [onBoard, other] = new Freehire().parse({
        data: [
            { source: 'ashby', external_id: 'acme:11-22' },
            { source: 'torre', external_id: '99' }
        ].map((more, at) => ({
            public_slug: `job-${at}`, title: 'Engineer',
            apply_url: 'https://freehire.me/x', ...more
        }))
    });
    assert.equal(onBoard.board, 'ashby:acme');
    assert.equal(other.board, '');
    assert.equal(other.via, 'torre');
});

test('remotejobs: names without entities, and the country code', () => {
    const [found] = new RemoteJobs().parse({
        data: [{
            id: 'a1', title: 'Senior NodeJS Backend Developer, Brazil',
            url: 'https://remotejobs.org/remote-jobs/x',
            company: { name: 'Ci&amp;t' }, location: 'Brazil',
            salary_text: null, type: 'Full-time',
            description: '<p>Node.js</p>',
            posted_at: '2026-12-10T13:02:25+00:00'
        }]
    });
    assert.equal(found.company, 'Ci&t');
    assert.equal(found.location, 'Remote, Brazil');
    assert.equal(found.description, 'Employment: Full-time\n\nNode.js');
    assert.equal(found.posted_on, '2026-12-10');
    assert.equal(countryCode('Brazil, UTC-3'), 'BR');
    assert.equal(countryCode('Somewhere'), '');
    assert.equal(countryCode('Porto, Portugal'), 'PT');
});

test('findOwnBoard: by name, only with one of the same jobs', async t => {
    t.mock.method(globalThis, 'fetch', async (url: string) =>
        url.includes('ashbyhq') && url.includes('/acme?')
            ? Response.json({
                jobs: [{
                    id: '1', title: 'Backend Engineer (Remote)',
                    jobUrl: 'https://jobs.ashbyhq.com/acme/1'
                }]
            })
            : new Response('', { status: 404 }));
    const { signal } = new AbortController();
    const look = (known: string, title: string) =>
        findOwnBoard('Acme, Inc.', known, [title], signal);
    assert.equal(await look('', 'Backend Engineer'), 'ashby:acme');
    assert.equal(await look('', 'Florist'), null);
    assert.equal(await look('ashby:acme', 'Florist'), 'ashby:acme');
});

test('findBoards: Lever by the name with a capital', async t => {
    t.mock.method(globalThis, 'fetch', async (url: string) =>
        url.endsWith('/postings/Flex?mode=json')
            ? Response.json([{
                id: '1', text: 'Senior Software Engineer, Backend',
                hostedUrl: 'https://jobs.lever.co/Flex/1'
            }])
            : new Response('', { status: 404 }));
    const { signal } = new AbortController();
    assert.deepEqual(
        (await findBoards('flex', signal)).map(({ id }) => id),
        ['lever:Flex']
    );
});

test('sources: a link in a line of Hacker News is not the role', () => {
    const line = 'Northwind | https://northwind.dev/ | Backend Engineer'
        + ' | Remote | $120k';
    const [found] = new HackerNews().parse({
        hits: [{
            objectID: '1', comment_text: line, parent_id: 9, story_id: 9
        }]
    });
    assert.equal(found?.title, 'Backend Engineer');
    assert.equal(found?.company, 'Northwind');
    assert.equal(found?.location, 'Remote');
    assert.equal(found?.salary, '$120k');
});
