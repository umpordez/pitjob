import { DB_ENV } from './help.js';
import { paint } from './terminal.js';

const BAD_USAGE = 2;
const NOT_MIGRATED = ['3D000', '42P01', '42703'];

export function codedError(code: string, message = code): Error {
    return Object.assign(new Error(message), { code });
}

export function explain(err: unknown, port?: string): string {
    const { code, message } = err as NodeJS.ErrnoException;
    switch (code) {
        case 'EADDRINUSE':
            return `Port ${port} is in use. Is it already running? `
                + 'Otherwise pick another one: --port for the site, '
                + 'JOBHUNTER_HTTP_PORT for the jobhunter, MCP_HTTP_PORT '
                + 'for "mcp --http" and "tunnel".';
        case 'ECONNREFUSED':
        case 'ENOTFOUND':
        case 'ETIMEDOUT':
            return 'PostgreSQL is not answering. Start it, or point to '
                + `another one with --db or ${DB_ENV}. Run "pitjob" in a `
                + 'terminal, without --db, to get help with it.';
        case '28P01':
        case '28000':
            return `PostgreSQL refused the login: ${message}\n`
                + 'Use --db postgres://user:password@localhost/pitjob';
        case '42501':
            return `PostgreSQL did not allow it: ${message}\n`
                + 'Your user has to own the database. Create it with '
                + '"createdb pitjob", or point to one you own with --db.';
        case 'ERR_INVALID_URL':
            return 'That is not the address of a database. It looks like '
                + 'postgres://user:password@localhost/pitjob';
        case 'ERR_SOCKET_BAD_PORT':
            return `"${port}" is not a port. Use a number, like `
                + '--port 6000.';
        case 'noProfile':
            return 'pitjob does not know you yet. Run "pitjob" and give it '
                + 'your resume first.';
        case 'notSetUp':
            return 'pitjob has not run with this database yet, or an '
                + 'update is waiting. Run "pitjob" once, with the same '
                + '--db if you gave one.';
        case 'hunterDown':
            return `The jobhunter is not answering. ${message}\n`
                + 'Run "pitjob doctor" to see what is in the way.';
        default:
            return message;
    }
}

export function databaseError(err: unknown, url?: string): unknown {
    if (url && !URL.canParse(url)) {
        return codedError('ERR_INVALID_URL', url);
    }
    const { code = '' } = err as { code?: string };
    return NOT_MIGRATED.includes(code) ? codedError('notSetUp', code) : err;
}

export const explainFor = (url: string | undefined) =>
    (err: unknown): string => {
        const known = databaseError(err, url) as { code?: string };
        return `${known.code ?? 'internal'}: ${explain(known)}`;
    };

export function printError(message: string): void {
    console.error(paint('red', message, process.stderr));
}

export function refuse(message: string): never {
    printError(message);
    console.error('To see what there is: pitjob --help');
    process.exit(BAD_USAGE);
}
