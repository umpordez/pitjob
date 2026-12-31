import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findOriginals } from '#apps/jobhunter/originals.js';
import type { Ai } from '#core/ai/index.js';
import type { PaidJob } from '#core/models/jobs.js';
import type { Profile } from '#shared/profile.js';

const JOBS = Array.from({ length: 7 }, (_, at): PaidJob => ({
    id: String(at), title: `Engineer ${at}`, company: '', url: '',
    status: 'new', favorite: false
}));

const signal = AbortSignal.timeout(10_000);

test('originals: a question that fails leaves only its jobs for later',
    async () => {
        let asked = 0;
        const ai = {
            ask: async () => {
                if (++asked === 1) {
                    throw new Error('overloaded');
                }
                return { found: [] };
            }
        } as unknown as Ai;
        const saved: string[] = [];
        const failures = await findOriginals(
            JOBS, ai, {} as Profile, signal, async ({ job, found }) => {
                assert.equal(found, null);
                saved.push(job.id);
            }
        );
        assert.deepEqual(saved, ['6']);
        assert.equal(failures.length, 1);
    });

test('originals: one that is not saved does not stop the next ones',
    async () => {
        const ai = { ask: async () => ({ found: [] }) } as unknown as Ai;
        const saved: string[] = [];
        const failures = await findOriginals(
            JOBS, ai, {} as Profile, signal, async ({ job }) => {
                if (job.id === '2') {
                    throw new Error('no database');
                }
                saved.push(job.id);
            }
        );
        assert.deepEqual(saved.sort(), ['0', '1', '3', '4', '5', '6']);
        assert.equal(failures.length, 1);
    });

test('originals: a search that was stopped stops here too', async () => {
    const stopped = AbortSignal.abort(new Error('stopped'));
    await assert.rejects(findOriginals(
        JOBS, {} as Ai, {} as Profile, stopped, async () => {}
    ), /stopped/);
});
