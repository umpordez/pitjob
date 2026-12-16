import assert from 'node:assert/strict';
import { test } from 'node:test';
import { employerOf, plainName } from '../shared/company.js';
import {
    employerIn, parseCompany, siteIn, siteOf
} from '../server/core/sources/company.js';

test('company: the name and the site on the page of a board', () => {
    assert.deepEqual(parseCompany('ashby', '<script>{"organization":{'
        + '"organizationId":"1","name":"3Y \\"Health\\"",'
        + '"publicWebsite":"https://3yhealth.com/jobs"}}</script>'
    ), { name: '3Y "Health"', site: 'https://3yhealth.com' });
    assert.deepEqual(parseCompany('lever', '<title>R&amp;D Co</title>'
        + '<a href="http://www.rd.com">R&amp;D Co Home Page</a>'
    ), { name: 'R&D Co', site: 'http://www.rd.com' });
    // A logo that leads back to the board is not a site.
    assert.deepEqual(parseCompany('greenhouse', '"board":{"name":"Acme"},'
        + '"logo":{"href":"https://job-boards.greenhouse.io/acme"}'
    ), { name: 'Acme', site: '' });
    assert.deepEqual(parseCompany('ashby', 'changed'), { name: '', site: '' });
});

test('company: only an address with its name is its site', () => {
    const text = 'We use github.com and figma.com. Write to jobs@acme.io, '
        + 'or see https://careers.acme.io/x. Our client is big-bank.com.';
    assert.equal(siteIn(text, 'Acme, Inc.'), 'https://acme.io');
    assert.equal(siteIn(text, 'Big Bank'), 'https://big-bank.com');
    assert.equal(siteIn(text, 'Other'), '');
    assert.equal(siteIn('node.js and next.js at go.com', 'Go'), '');
    assert.equal(siteOf('https://www.linkedin.com/company/acme'), '');
    assert.equal(siteOf('javascript:alert(1)'), '');
    assert.equal(plainName('Oowlish Technology'), plainName('oowlish'));
});

test('company: who hires, as the page tells Google', () => {
    const page = (organization: object) => '<script type="application/ld+json">'
        + JSON.stringify({
            '@type': 'JobPosting', description: 'x',
            hiringOrganization: organization
        }) + '</script>';
    const at = 'https://jobs.example.com/1';
    assert.deepEqual(
        employerIn(page({ name: 'Acme', sameAs: 'https://acme.com/' }), at),
        { name: 'Acme', site: 'https://acme.com' }
    );
    // Some put their own address, or nothing.
    assert.equal(employerIn(
        page({ name: 'Acme', sameAs: 'https://jobs.example.com' }), at
    ).site, '');
    assert.equal(employerIn(
        page({ name: 'Acme', sameAs: null, url: 'http://acme.com' }), at
    ).site, 'http://acme.com');
    assert.deepEqual(employerIn('<p>none</p>', at), { name: '', site: '' });
});

test('company: the work is for the client, not for the agency', () => {
    const job = {
        company: 'Staff & Co', company_site: 'https://staff.co', client: null
    };
    assert.equal(employerOf(job).name, 'Staff & Co');
    assert.deepEqual(employerOf({
        ...job,
        client: { name: 'Acme', site: '', how: 'found', why: 'the same text' }
    }), { name: 'Acme', site: '' });
});
