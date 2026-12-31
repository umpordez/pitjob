import { execFileSync } from 'node:child_process';

export function run(command, args, options) {
    execFileSync(command, args, { stdio: 'inherit', ...options });
}
