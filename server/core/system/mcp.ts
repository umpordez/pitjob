import { SCRIPT } from './root.js';

const resolvedArg = (arg: string, at: number, all: string[]) =>
    all[at - 1] === '--import' && /^\w/.test(arg)
        ? import.meta.resolve(arg)
        : arg;

export function mcpCommand(
    database?: string
): { command: string; args: string[] } {
    return {
        command: process.execPath,
        args: [
            ...process.execArgv.map(resolvedArg), ...SCRIPT, 'mcp',
            ...database ? ['--db', database] : []
        ]
    };
}
