import type { JobModel } from '#core/models/jobs.js';
import type { Work } from '#core/jobs/work.js';

const MAX_LINK_CHECKS = 150;

export async function checkOldLinks(
    jobs: JobModel,
    work: Work,
    say: (text: string) => Promise<void> | void,
    signal: AbortSignal
): Promise<void> {
    const waiting = await jobs.withLinkToCheck(MAX_LINK_CHECKS);
    if (!waiting.length) {
        return;
    }
    await say(`Checking the links of ${waiting.length} jobs`);
    const gone = await work.checkLinks(waiting, signal);
    await say(`${gone} of them closed`);
}
