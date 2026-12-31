import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deadlineIn } from '#core/parser/deadline.js';
import { GreenhouseBoard } from '#core/crawler/job-sources/boards/greenhouse.js';

const POSTED = '2026-12-16';

const read = (text: string, posted: string | null = POSTED) =>
    deadlineIn(text, posted, POSTED);

test('deadline: the ways postings write it', () => {
    for (const [text, day] of [
        ['Applications for this role are intended to be accepted until '
            + '16th January, 2027, but may change', '2027-01-16'],
        ['We are accepting applications until January 4 and will be',
            '2027-01-04'],
        ['Applications Close: 11:55 pm, 4th January 2027', '2027-01-04'],
        ['The application window is expected to close on: 12/23/2026',
            '2026-12-23'],
        ['Expected Close Date of Job Posting is:01-23-2027', '2027-01-23'],
        ['applications will remain open until 18.12 at 08.00', '2026-12-18'],
        ['Apply by 22 Dec: info@example.com', '2026-12-22'],
        ['Level: Senior\nDeadline : 25/12/26\nRemote', '2026-12-25'],
        ['Vaga aberta até 10/01/2027.', '2027-01-10'],
        ['Prazo de candidatura indicado na origem: 02/01/2027',
            '2027-01-02'],
        ['### Válida até\n\n2027-02-01\n\n### Como', '2027-02-01'],
        ['Inscrições até 5 de janeiro de 2027', '2027-01-05'],
        ['Fecha límite: 15 de enero de 2027', '2027-01-15']
    ] as const) {
        assert.equal(read(text), day, text);
    }
});

test('deadline: a date that is not one, or not sure, is left out', () => {
    for (const text of [
        'Applications are accepted on an ongoing basis.',
        'You will meet deadlines. Founded on January 4, 2027.',
        'Applications will be accepted at least until December 22, 2026.',
        "Apply for YC's Spring 2027 batch! Applications are open till "
            + 'February 15.',
        'Para colaboradores Bosch - Prazo: 05/01/27 - Sua candidatura',
        'This job posting will close 03/01/2027.',
        'Applications will be open until 13th October 2026',
        'Updated Nov 30, 2026 Apply by 2027-11-15',
        'Apply by February 30, 2027'
    ]) {
        assert.equal(read(text), null, text);
    }
});

test('deadline: an unclear order is settled by when it was posted', () => {
    const text = 'We will accept applications until 12/2/2026.';
    assert.equal(read(text, '2026-09-30'), '2026-12-02');
});

test('deadline: a page of the web may hold other jobs, so it needs the year',
    () => {
        assert.equal(
            deadlineIn('Apply by January 1.', POSTED, POSTED, true), null
        );
        assert.equal(
            deadlineIn('Apply by January 1, 2027.', POSTED, POSTED, true),
            '2027-01-01'
        );
    });

test('deadline: the field of the board is taken as its own day', () => {
    const [found] = new GreenhouseBoard().parse({
        jobs: [{
            id: 1, absolute_url: 'https://example.com/1', title: 'Dev',
            application_deadline: '2027-01-10T23:59:00-05:00'
        }]
    }, 'acme');
    assert.equal(found.apply_by, '2027-01-10');
});
