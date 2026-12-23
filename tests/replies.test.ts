import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchReply, type Matchable } from '../server/core/replies.js';
import type { Status } from '../shared/jobs.js';
import { statusAfter } from '../shared/replies.js';

function job(
    id: string, title: string, status: Status = 'new', company = 'Deel'
): Matchable {
    return {
        id, title, status, company, company_site: '', client: null,
        applied_on: null, follow_up_on: null
    };
}

const DEEL = [
    job('payroll', 'Senior Backend Engineer, Payroll Core & Experience'),
    job('node', 'Senior Backend Engineer, NodeJS | LATAM + Canada'),
    job('else', 'Senior Backend Engineer, NodeJS | LATAM', 'new', 'Acme')
];

test('reply: the job it is about, also when never marked as sent', () => {
    const { matches, best } = matchReply({
        company: 'Deel, Inc.', title: 'Senior Backend Engineer, NodeJS | LATAM'
    }, DEEL);
    assert.equal(best, 'node');
    assert.deepEqual(matches.map(match => match.id), ['node', 'payroll']);
});

test('reply: the posting of the company comes before the one of an agency', () => {
    const agency = {
        ...job('agency', 'Senior Backend Engineer, NodeJS', 'new', 'Jobgether'),
        client: { name: 'Deel', site: '', how: 'said' as const, why: '' }
    };
    const asked = {
        company: 'Deel', title: 'Senior Backend Engineer, NodeJS | LATAM'
    };
    assert.equal(matchReply(asked, [agency, ...DEEL]).best, 'node');
    assert.equal(matchReply(asked, [agency]).best, 'agency');
    assert.equal(matchReply(asked, [
        { ...agency, status: 'applied' }, ...DEEL
    ]).best, 'agency');
});

test('reply: a job is picked only when it is clear which', () => {
    const asked = { company: 'Deel', title: '' };
    assert.equal(matchReply(asked, DEEL).best, null);
    assert.equal(matchReply(asked, [
        ...DEEL, job('sent', 'Product Designer', 'applied')
    ]).best, 'sent');
    assert.equal(
        matchReply({ company: 'Deel', title: 'Office Manager' }, DEEL).best,
        null
    );
    assert.deepEqual(
        matchReply({ company: '', title: 'Senior Backend Engineer' }, DEEL),
        { matches: [], best: null }
    );
});

test('reply: where the job goes', () => {
    assert.equal(statusAfter('rejection', 'interview'), 'rejected');
    assert.equal(statusAfter('test', 'new'), 'interview');
    assert.equal(statusAfter('interview', 'offer'), 'offer');
    assert.equal(statusAfter('received', 'saved'), 'applied');
    assert.equal(statusAfter('question', 'interview'), 'interview');
    assert.equal(statusAfter('other', 'rejected'), 'rejected');
});
