import { env } from '#core/system/env.js';
import { VERSION } from '#core/system/root.js';
import { checkLines, examine } from './checks.js';
import { bold, spin } from './terminal.js';

function verdictOf(failed: number, warned: number): string {
    if (failed) {
        return `  ${bold(`${failed} to fix`)} before pitjob can run.`;
    }
    return warned
        ? '  It runs. Look at what is marked with "!".'
        : '  Nothing to fix.';
}

export async function runDoctor(
    { db, port, json }: { db?: string; port: string; json: boolean }
): Promise<void> {
    const checking = spin('Looking');
    const checks = await examine({
        given: db,
        sitePort: Number(port),
        jobhunterPort: Number(env.jobhunterPort),
        isOffline: env.noUpdateCheck
    }).finally(() => checking.stop());
    const failed = checks.filter(({ state }) => state === 'fail').length;
    const warned = checks.filter(({ state }) => state === 'warn').length;

    process.exitCode = failed ? 1 : 0;
    console.log(json
        ? JSON.stringify({ ok: !failed, version: VERSION, checks }, null, 4)
        : ['', ...checkLines(checks), '', verdictOf(failed, warned), '']
            .join('\n'));
}
