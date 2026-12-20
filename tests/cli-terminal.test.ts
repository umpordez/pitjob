import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Hunt } from '../shared/hunts.js';
import {
    checkLines, NODE, nodeCheck, searchCheck, whereIs
} from '../server/apps/console/checks.js';
import {
    isPassing, progress, summaryLines
} from '../server/apps/console/hunt-view.js';
import {
    statusLines, type Status
} from '../server/apps/console/status.js';
import {
    ago, closest, hasColor, took
} from '../server/apps/console/terminal.js';
import { isNewer } from '../server/apps/console/update.js';
import { ROOT } from '../server/core/root.js';

const STATUS: Status = {
    good: 0, maybe: 0, unscored: 0, saved: 0, applied: 0, interview: 0,
    offer: 0, follow_ups: 0, last: null, searching: false, up: false
};

const HUNT = {
    id: '1', status: 'done', found: 4200, created: 31, scored: 30, error: '',
    sources: [{ id: 'remoteok', error: '' }, { id: 'jobicy', error: '503' }],
    log: [],
    utc_created_on: '2026-12-20T10:00:00Z',
    utc_finished_on: '2026-12-20T10:04:12Z'
} as unknown as Hunt;

test('a typo gets the command that was meant', () => {
    const known = ['site', 'jobhunter', 'setup', 'hunt', 'status', 'doctor'];
    assert.equal(closest('hnt', known), 'hunt');
    assert.equal(closest('stauts', known), 'status');
    assert.equal(closest('banana', known), undefined);
});

test('versions are compared by number', () => {
    assert.ok(isNewer('0.10.0', '0.9.2'));
    assert.ok(isNewer('1.0.0', '0.9.9'));
    assert.ok(!isNewer('0.4.0', '0.4.0'));
    assert.ok(!isNewer('0.5.0-beta.1', '0.4.0'));
});

test('color only where someone sees it', () => {
    assert.ok(hasColor({ isTTY: true }, {}));
    assert.ok(!hasColor({ isTTY: false }, {}));
    assert.ok(!hasColor({ isTTY: true }, { NO_COLOR: '1' }));
    assert.ok(hasColor({ isTTY: false }, { FORCE_COLOR: '1' }));
});

test('times as a person says them', () => {
    assert.equal(took(252_000), '4m 12s');
    assert.equal(took(3_900_000), '1h 5m');
    const now = Date.parse('2026-12-20T12:00:00Z');
    assert.equal(ago('2026-12-20T11:00:00Z', now), '1 hour ago');
    assert.equal(ago('2026-12-17T12:00:00Z', now), '3 days ago');
});

test('doctor: an old Node fails, with what to do', () => {
    assert.equal(nodeCheck('22.12.0').state, 'ok');
    assert.equal(nodeCheck('26.0.0').state, 'ok');
    const old = nodeCheck('22.11.0');
    assert.equal(old.state, 'fail');
    assert.match(checkLines([old]).join('\n'), /22\.12 or newer/);
});

test('doctor: a password never shows', () => {
    const where = whereIs('postgres://sam:secret@db.example:5433/jobs');
    assert.equal(where, '"jobs" on db.example:5433');
    assert.ok(!whereIs('postgres://sam:secret@').includes('secret'));
});

test('doctor: no search yet is not a problem', () => {
    assert.equal(searchCheck(undefined).state, 'off');
    assert.equal(searchCheck({ ...HUNT, status: 'failed' }).state, 'warn');
});

test('status says only what there is', () => {
    const empty = statusLines(STATUS).join('\n');
    assert.match(empty, /nothing new/);
    assert.doesNotMatch(empty, /Today/);
    const busy = statusLines({
        ...STATUS, good: 1, applied: 8, follow_ups: 2
    }).join('\n');
    assert.match(busy, /1 good fit(?!s)/);
    assert.match(busy, /8 waiting for an answer/);
    assert.match(busy, /2 follow-ups to send/);
});

test('hunt: totals while it goes, and what to do at the end', () => {
    assert.ok(isPassing('Remote OK: read 90, 3 new'));
    assert.ok(isPassing('Scored 6 of 30'));
    assert.ok(!isPassing('Nothing new to score'));
    assert.equal(
        progress(HUNT, 'Scoring'),
        'Scoring  (4,200 read, 31 new, 30 scored, 4m 12s)'
    );
    const end = summaryLines(HUNT, { ...STATUS, good: 3 }).join('\n');
    assert.match(end, /Done in 4m 12s/);
    assert.match(end, /1 site did not answer: jobicy/);
    assert.match(end, /In the inbox: 3 good fits/);
});

test('the oldest Node is the same everywhere it is written', () => {
    const read = (file: string) =>
        fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.equal(
        JSON.parse(read('package.json')).engines.node, `>=${NODE.join('.')}.0`
    );
    assert.ok(read('bin/pitjob.cjs')
        .includes(`var NODE = [${NODE.join(', ')}];`));
});

test('a typo leaves with 2, before any database', () => {
    assert.throws(() => execFileSync(
        process.execPath, ['--import', 'tsx', 'cli.ts', 'hnt'],
        { cwd: ROOT, stdio: 'pipe' }
    ), (err: { status: number; stderr: Buffer }) =>
        err.status === 2 && /Did you mean "pitjob hunt"/.test(`${err.stderr}`));
});
