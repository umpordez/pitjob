#!/usr/bin/env node

import { parseArgs } from 'node:util';
import knex, { type Knex } from 'knex';
import open from 'open';
import { fileFor, readConfig, saveConfig } from './core/system/config.js';
import {
    aiCheck, checkLines, connectionOf, examine, profileCheck, searchCheck,
    whereIs
} from './apps/console/checks.js';
import {
    isFixable, setUpDatabase
} from './apps/console/database-setup.js';
import { follow, summaryLines } from './apps/console/hunt-view.js';
import { askForAi } from './apps/console/setup.js';
import { readStatus, statusLines } from './apps/console/status.js';
import {
    ask, askSecret, bold, canAsk, choose, closest, confirm, dim, mark, paint,
    spin
} from './apps/console/terminal.js';
import { updateNotice } from './apps/console/update.js';
import { auditTo } from './core/audit.js';
import { isUpToDate, openDatabase } from './core/system/db.js';
import { VERSION } from './core/system/root.js';
import { asConfig, asLine } from './shared/mcp.js';
import { startApi } from './apps/api/app.js';
import { startJobhunter } from './apps/jobhunter/app.js';
import { Access, forgetAll } from './apps/mcp/access.js';
import {
    startMcp, startOpenAi, startShare
} from './apps/mcp/app.js';
import { tunnelIn } from './apps/mcp/openai-tunnel.js';
import {
    addressIn, arrives, keepSsh, RELAYS, relayArgs, serverArgs
} from './apps/mcp/ssh.js';
import { Keeper } from './apps/shared/keeper.js';
import { launch } from './apps/shared/launch.js';
import { env } from './core/system/env.js';
import { mcpCommand } from './core/system/mcp.js';
import { Jobhunter } from './core/system/jobhunter.js';
import { HuntModel } from './core/models/hunts.js';
import { ProfileModel } from './core/models/profile.js';
import {
    SettingsModel, type StoredSettings
} from './core/models/settings.js';

const DB_ENV = 'PITJOB_DATABASE_URL';
const COMMANDS = [
    'site', 'jobhunter', 'mcp', 'tunnel', 'setup', 'hunt', 'status',
    'doctor', 'help'
];
const BAD_USAGE = 2;
const INTERRUPTED = 130;

const help = (): string => `${bold(`pitjob ${VERSION}`)}
Reads the job sites for you, an AI scores each job against your resume.

${bold('Usage')}
  pitjob [command] [options]

${bold('Every day')}
  pitjob              open the app: starts the site and the jobhunter,
                      and shows what both do. Ctrl+C stops the two
  pitjob hunt         search for jobs now, in the terminal
  pitjob hunt --web   the same, and the AI searches the web too
  pitjob status       where the search stands: inbox, applications

${bold('Setting up')}
  pitjob setup        pick the AI (Claude, ChatGPT, Gemini...) and its key
  pitjob doctor       check all that it needs, and change nothing

${bold('One at a time')}, the two apps it is made of, to keep always on
  pitjob site         the site and its API, port 5858 or API_HTTP_PORT
  pitjob jobhunter    the searches, port 5859 or JOBHUNTER_HTTP_PORT

${bold('With your AI app')}, over MCP: Claude, Cursor, Codex, Gemini CLI...
  pitjob mcp          the AI app runs it, and works on your jobs
  pitjob mcp --http   for the ones that connect to an address, port
                      5860 or MCP_HTTP_PORT
  pitjob mcp --help   what to paste in the AI app
  pitjob tunnel       for the ones in the browser, like ChatGPT and
                      claude.ai, over ssh: nothing to install or set up

${bold('Options')}
  --port <port>   of the site, default 5858
  --db <url>      PostgreSQL to use, also read from ${DB_ENV}
                  default: "pitjob" on localhost, created if missing.
                  If there is no PostgreSQL, it helps you install one
  --no-open       don't open the browser
  --json          with status and doctor: the same, for a program to read
  -v, --version
  -h, --help

https://github.com/umpordez/pitjob
`;

function mcpHelp(database?: string): string {
    const { command, args } = mcpCommand(database);
    const short = ['pitjob', 'mcp', ...database ? ['--db', database] : []];
    const address = `http://127.0.0.1:${env.mcpPort}/mcp`;
    const config = asConfig(command, args).replace(/^/gm, '  ');
    return `${bold('pitjob mcp')}
The AI app you already use works on your pitjob: ask it "what should I
apply to today?" or "write the cover letter for the second one, and
keep it in the job". Run "pitjob" once first and give it your resume.

${bold('Claude Desktop, Cursor and most others')}: paste in its MCP settings
${config}

  Those are the paths of this computer. They are spelled out because an
  app opened from the Dock does not look where your terminal looks, and
  then "pitjob" and "npx" are not found. Restart the app after pasting.

${bold('Claude Code')}, and any app started from a terminal
  claude mcp add pitjob -- ${asLine(short)}
  With no "npm install -g pitjob", the long one works anywhere:
  claude mcp add pitjob -- ${asLine([command, ...args])}

${bold('An app that connects to an address')}
  pitjob mcp --http   leave it running, and give the app
                      ${address}
  In Claude Code: claude mcp add --transport http pitjob ${address}
  Only this computer gets there. For ChatGPT or claude.ai in the
  browser: pitjob tunnel

${bold('Options')}
  --db <url>      PostgreSQL to use, also read from ${DB_ENV}.
                  It has to be the one the site uses. Give it to this
                  help too, and the lines above come with it
  --http          listen on port ${env.mcpPort}, or MCP_HTTP_PORT
  --read-only     only the tools that read what is saved here

It deletes nothing and sends nothing to a company.
`;
}

function tunnelHelp(): string {
    const { mcpPort: port } = env;
    return `${bold('pitjob tunnel')}
ChatGPT and claude.ai in the browser run on the servers of someone else.
This gives them a way to your pitjob. There is nothing to install, and
no port opens in your house.

  pitjob tunnel         asks which way the first time, and keeps it

${bold('For ChatGPT, to use every day')}
  --via openai          the tunnel of OpenAI. No public address: OpenAI
                        lets in who can use the tunnel, so pick only a
                        workspace of yours. It asks for a tunnel and a
                        key the first time, and the id never changes

${bold('For any app, with a server of yours')}
  --via you@server --url https://pitjob.example.com
                        over the ssh you already have. The address never
                        changes. There, with Caddy, it takes only this:

                          pitjob.example.com {
                              reverse_proxy 127.0.0.1:${port}
                          }

${bold('For any app, to try it now')}, over ssh, with no account
  --via pinggy          closes after 60 minutes
  --via localhost.run   slower, and the address changes on its own
                        A new address disconnects every app: add it again

${bold('With a tunnel you opened yourself')} (Cloudflare, Tailscale, ngrok)
  --url https://...     take it to http://127.0.0.1:${port}

All but the one of OpenAI have a public address, so there is always a
login: in the app pick OAuth, and type the code of this terminal in the
page that opens. The app only reads, unless you check the box to let it
change things.

${bold('Options')}
  --read-only     nobody gets to change anything, box or no box
  --forget        disconnect every app and forget the way out
  --db <url>      PostgreSQL to use, the same the site uses

What the app reads of your jobs and profile goes to whoever makes it.
Pinggy, localhost.run and the like can also read it as it passes, and
the keys of the app too. With OpenAI or a server of yours, nobody else.
`;
}

function readFlags() {
    return parseArgs({
        allowNegative: true,
        allowPositionals: true,
        options: {
            web: { type: 'boolean', default: false },
            http: { type: 'boolean', default: false },
            url: { type: 'string' },
            via: { type: 'string' },
            'read-only': { type: 'boolean', default: false },
            forget: { type: 'boolean', default: false },
            port: { type: 'string', default: env.apiPort },
            db: { type: 'string', default: env.database },
            open: { type: 'boolean', default: true },
            json: { type: 'boolean', default: false },
            dev: { type: 'boolean', default: false },
            attached: { type: 'boolean', default: false },
            version: { type: 'boolean', short: 'v' },
            help: { type: 'boolean', short: 'h' }
        }
    });
}

function explain(err: unknown, port?: string): string {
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

function refuse(message: string): never {
    console.error(`${paint('red', message, process.stderr)}\n`
        + 'To see what there is: pitjob --help');
    process.exit(BAD_USAGE);
}

async function audited(url: string | undefined): Promise<Knex> {
    const db = await openDatabase(url);
    auditTo(db);
    return db;
}

async function connect(
    given?: string
): Promise<{ db: Knex; url: string | undefined }> {
    const url = given || readConfig().db;
    try {
        return { db: await audited(url), url };
    } catch (err) {
        if (given || !canAsk() || !isFixable(err)) {
            throw err;
        }
        const fixed = await setUpDatabase(err, url);
        return { db: await audited(fixed), url: fixed };
    }
}

function look(url: string | undefined): Knex {
    return knex({
        client: 'pg',
        connection: connectionOf(url),
        log: { warn() {}, error() {} }
    });
}

function unready(err: unknown): unknown {
    const { code = '' } = err as { code?: string };
    return ['3D000', '42P01', '42703'].includes(code)
        ? Object.assign(new Error(code), { code: 'notSetUp' })
        : err;
}

async function peek<T>(
    given: string | undefined, read: (db: Knex) => Promise<T>
): Promise<T> {
    const db = look(given || readConfig().db);
    try {
        return await read(db);
    } catch (err) {
        throw unready(err);
    } finally {
        await db.destroy();
    }
}

function reached(url: string | undefined, err: unknown): unknown {
    return !url || URL.canParse(url)
        ? unready(err)
        : Object.assign(new Error(url), { code: 'ERR_INVALID_URL' });
}

async function usable(url: string | undefined): Promise<Knex> {
    const db = look(url);
    try {
        await db('settings').first('id');
        if (!await isUpToDate(db)) {
            throw Object.assign(new Error('behind'), { code: 'notSetUp' });
        }
        auditTo(db);
        return db;
    } catch (err) {
        await db.destroy();
        throw reached(url, err);
    }
}

const explainFor = (url: string | undefined) => (err: unknown): string => {
    const known = reached(url, err) as { code?: string };
    return `${known.code ?? 'internal'}: ${explain(known)}`;
};

interface TunnelFlags {
    db?: string;
    via?: string;
    url?: string;
    'read-only': boolean;
    forget: boolean;
}

function outsideAddress(url: string): string {
    const address = URL.parse(url);
    if (address?.protocol !== 'https:' || address.username
        || !['/', '/mcp'].includes(address.pathname)
        || address.search || address.hash) {
        refuse('--url is the address outside, like '
            + 'https://pitjob.example.com');
    }
    return address.origin;
}

interface WayOut {
    via?: string;
    url?: string;
}

async function askForWayOut(): Promise<WayOut> {
    if (!canAsk()) {
        refuse('Pick the way with --via. To see them: pitjob tunnel --help');
    }
    const { via } = await choose('How do the AI apps get here?', [
        {
            via: 'openai', label: 'Only ChatGPT, over the tunnel of OpenAI',
            hint: 'no public address, asks for a key of OpenAI'
        },
        {
            via: 'server', label: 'Any app, over a server of yours',
            hint: 'with ssh and HTTPS, the address never changes'
        },
        {
            via: 'pinggy', label: 'Any app, to try it now, over Pinggy',
            hint: 'no account, 60 minutes, and Pinggy can read what passes'
        }
    ]);
    return via === 'server'
        ? {
            via: await ask('  The server, like you@server: '),
            url: await ask('  Its address, like https://pitjob.example.com: ')
        }
        : { via };
}

async function wayOut(flags: TunnelFlags): Promise<WayOut> {
    const saved = readConfig().tunnel;
    const isNew = flags.via !== undefined || flags.url !== undefined;
    const isKept = saved?.via !== undefined || saved?.url !== undefined;
    const { via, url } = isNew
        ? flags
        : isKept ? saved : await askForWayOut();
    if (via === undefined) {
        return { url: outsideAddress(url ?? '') };
    }
    if (via === 'openai' || Object.hasOwn(RELAYS, via)) {
        if (url) {
            refuse(`With --via ${via} there is no --url to give.`);
        }
        return { via };
    }
    if (!/^[^\s-]\S*$/.test(via)) {
        refuse('--via is localhost.run, pinggy, openai or you@server.');
    }
    if (!url) {
        refuse(`With --via ${via}, give also its address: `
            + '--url https://pitjob.example.com');
    }
    return { via, url: outsideAddress(url) };
}

async function askForOpenAi(): Promise<{
    tunnel: string; key: string; write: boolean;
}> {
    console.log(`
  ${bold('1')}  Create a tunnel, and pick your ChatGPT workspace in it:
     https://platform.openai.com/settings/organization/tunnels
  ${bold('2')}  Create a restricted key, only with Tunnels Read and Use:
     https://platform.openai.com/settings/organization/api-keys
`);
    if (!canAsk()) {
        refuse('Run it once in a terminal, to give it the two.');
    }
    const id = tunnelIn(await ask('  Id of the tunnel: '));
    if (!id) {
        refuse('That is not the id of a tunnel. It starts with "tunnel_".');
    }
    const key = await askSecret('  Key: ');
    if (!/^[\x21-\x7e]+$/.test(key)) {
        refuse('That is not a key.');
    }
    const write = await confirm('  Let ChatGPT change things too?');
    return { tunnel: id, key, write };
}

async function tunnelOpenAi(
    db: Knex, url: string | undefined, readOnly: boolean
): Promise<void> {
    const stop = new AbortController();
    const { tunnel: saved } = readConfig();
    const given = saved?.openai ?? await askForOpenAi();
    const write = given.write && !readOnly;
    const { name, ended } = await startOpenAi({
        db, url, jobhunterPort: Number(env.jobhunterPort),
        explain: explainFor(url)
    }, { ...given, write }, stop.signal);
    saveConfig({ tunnel: { via: 'openai', openai: given } });
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
        process.once(signal, () => stop.abort());
    }
    console.log(['', `  ${mark('ok')} Connected to OpenAI, tunnel `
        + `${bold(name)}. ${write ? 'It reads and changes.'
            : 'It only reads.'}`,
    `  ${bold('Database')}  ${whereIs(url)}`,
    '', '  Once, in https://chatgpt.com/plugins: +, Add custom MCP server,',
    `  Connection: ${bold('Tunnel')}, paste ${bold(given.tunnel)}`,
    `  Authentication: ${bold('No authentication')}`, '',
    dim('  Ctrl+C closes it.'), ''].join('\n'));
    await ended;
}

async function tunnelOut(
    db: Knex, url: string | undefined, readOnly: boolean,
    way: WayOut
): Promise<void> {
    let code = '';
    const access = new Access(fileFor('tunnel.json'), (next, connected) => {
        code = next;
        if (connected) {
            console.log(`  ${mark('ok')} ${connected} connected. The code `
                + `for another one: ${bold(next)}`);
        }
    });
    const shared = { address: way.url ?? '', access, canWrite: !readOnly };
    const port = await startShare({
        db, url, jobhunterPort: Number(env.jobhunterPort),
        explain: explainFor(url)
    }, Number(env.mcpPort), shared);
    saveConfig({ tunnel: { openai: readConfig().tunnel?.openai, ...way } });

    const show = async (address: string) => {
        console.log(['', `  ${bold('Address')}  ${address}/mcp`,
            `  ${bold('Code')}     ${code}`,
            `  ${bold('Database')} ${whereIs(url)}`, '',
            '  In ChatGPT, https://chatgpt.com/plugins: +, Add custom MCP '
                + 'server,', '  paste the address, OAuth, and type the code.',
            '', dim('  Ctrl+C closes it. To disconnect every app: '
                + 'pitjob tunnel --forget'), ''].join('\n'));
        const problem = await arrives(address);
        if (address !== shared.address) {
            return;
        }
        console.log(problem === undefined
            ? `  ${mark('ok')} It answers from outside.`
            : `  ${mark('warn')} ${address} does not get here: ${problem}. `
                + `See if it goes to 127.0.0.1:${port}.`);
    };

    const relay = way.via ? RELAYS[way.via] : undefined;
    if (!relay) {
        if (way.via) {
            keepSsh(serverArgs(way.via, port));
        }
        await show(shared.address);
        return;
    }
    console.log(dim(`  Opening it with ssh, over ${way.via}. Whoever runs `
        + 'it can read what passes.'));
    const args = relayArgs(relay, port, fileFor('known_hosts'));
    keepSsh(args, heard => {
        const address = addressIn(heard, relay);
        if (!address || address === shared.address) {
            return;
        }
        if (shared.address) {
            console.log(`  ${mark('warn')} The address changed. Add the new `
                + 'one in the AI app.');
        }
        shared.address = address;
        access.disconnectAll();
        void show(address);
    });
}

async function tunnel(flags: TunnelFlags): Promise<void> {
    if (flags.forget) {
        const count = forgetAll(fileFor('tunnel.json'));
        const hadKey = !!readConfig().tunnel?.openai;
        saveConfig({ tunnel: undefined });
        console.log(`Disconnected: ${count}. To let an app in again, add it `
            + `again there.${hadKey ? ' The key of OpenAI is gone from '
                + 'here, delete it there too.' : ''}`);
        return;
    }
    const way = await wayOut(flags);
    const url = flags.db || readConfig().db;
    const db = await usable(url);
    if (way.via !== 'openai') {
        return tunnelOut(db, url, flags['read-only'], way);
    }
    try {
        await tunnelOpenAi(db, url, flags['read-only']);
    } finally {
        await db.destroy();
    }
}

async function mcp(flags: {
    db?: string; http: boolean; 'read-only': boolean;
}): Promise<void> {
    const url = flags.db || readConfig().db;
    const port = flags.http ? Number(env.mcpPort) : undefined;
    if (port === undefined) {
        console.log = console.error;
    }
    const db = port === undefined ? look(url) : await usable(url);
    auditTo(db);
    await startMcp({
        db, url, port, readOnly: flags['read-only'],
        jobhunterPort: Number(env.jobhunterPort),
        explain: explainFor(url)
    });
    if (port === undefined) {
        await db.destroy();
        return;
    }
    console.log(`mcp on http://127.0.0.1:${port}/mcp`);
}

async function doctor(flags: { db?: string; port: string; json: boolean }) {
    const checking = spin('Looking');
    const checks = await examine({
        given: flags.db,
        sitePort: Number(flags.port),
        jobhunterPort: Number(env.jobhunterPort),
        isOffline: env.noUpdateCheck
    }).finally(() => checking.stop());
    const failed = checks.filter(({ state }) => state === 'fail').length;
    const warned = checks.filter(({ state }) => state === 'warn').length;

    if (flags.json) {
        console.log(JSON.stringify({
            ok: !failed, version: VERSION, checks
        }, null, 4));
    } else {
        console.log(['', ...checkLines(checks), ''].join('\n'));
        console.log(failed
            ? `  ${bold(`${failed} to fix`)} before pitjob can run.`
            : warned
                ? '  It runs. Look at what is marked with "!".'
                : '  Nothing to fix.');
        console.log('');
    }
    process.exitCode = failed ? 1 : 0;
}

async function status(flags: { db?: string; json: boolean }) {
    const now = await peek(flags.db, async db => {
        const settings = await db<StoredSettings>('settings').first('id');
        if (!settings) {
            throw Object.assign(new Error('empty'), { code: 'notSetUp' });
        }
        return readStatus(
            db, new Jobhunter(Number(env.jobhunterPort), settings.id)
        );
    });
    if (flags.json) {
        console.log(JSON.stringify(now, null, 4));
        return;
    }
    console.log(['', ...statusLines(now), '', dim(now.up
        ? '  The jobhunter is up. To search now: pitjob hunt'
        : '  The jobhunter is off: pitjob starts it.'), ''].join('\n'));
}

async function hunt(
    db: Knex, jobhunter: Jobhunter, keeper: Keeper, web: boolean
): Promise<void> {
    const { provider } = await new SettingsModel(db).get();
    const starting = spin('Starting the jobhunter');
    let id: string;
    try {
        await keeper.ensure();
        ({ id } = await jobhunter.start({
            sources: true, web, score: provider !== 'none'
        }));
    } catch (err) {
        const [last] = await new HuntModel(db).list(1);
        if ((err as { code?: string }).code !== 'busy' || !last) {
            throw err;
        }
        ({ id } = last);
        starting.keep(dim('  A search was already running: this is it.'));
    } finally {
        starting.stop();
    }

    console.log('');
    console.log(`  ${bold(web ? 'Deep search' : 'Quick update')}`
        + dim(provider === 'none'
            ? ', with no AI: jobs come in without a score'
            : '. Ctrl+C stops it'));
    let isStopping = false;
    process.on('SIGINT', () => {
        if (isStopping) {
            process.exit(INTERRUPTED);
        }
        isStopping = true;
        console.log(dim('\n  Stopping it. What was found is kept. '
            + 'Ctrl+C again leaves without waiting.'));
        jobhunter.stop(id).catch(err => {
            console.error(paint('red', explain(err), process.stderr));
            process.exit(1);
        });
    });

    const ended = await follow(db, jobhunter, id);
    console.log(summaryLines(ended, await readStatus(db, jobhunter))
        .join('\n'));
    console.log('');
    process.exitCode = ended.status === 'done'
        ? 0
        : ended.status === 'stopped' ? INTERRUPTED : 1;
}

async function welcome(
    db: Knex, jobhunter: Jobhunter, address: string, url?: string
): Promise<string[]> {
    const profile = await new ProfileModel(db).get();
    const title = `  ${bold('pitjob')} ${dim(VERSION)}`;
    const link = paint('cyan', address);
    const [last] = await new HuntModel(db).list(1);

    if (profileCheck(profile).state === 'ok' && last) {
        return [
            '', `${title}  ${link}`, '',
            ...statusLines(await readStatus(db, jobhunter))
        ];
    }
    const steps = [
        { name: 'Database', state: 'ok' as const, text: whereIs(url) },
        await aiCheck(await new SettingsModel(db).get()),
        profileCheck(profile),
        last
            ? { ...searchCheck(last), name: 'First search' }
            : {
                name: 'First search', state: 'off' as const,
                text: 'after the resume, about ten minutes'
            }
    ].map(({ name, state, text }, at) => ({
        name: `${at + 1}  ${name}`, state, text
    }));
    return [
        '', title, '  Reads the job sites for you. Runs on this computer.',
        '', `  ${bold('Getting ready')}`, ...checkLines(steps), '',
        '  The rest is in the browser:',
        `  ${link}`
    ];
}

async function main(): Promise<void> {
    let parsed: ReturnType<typeof readFlags>;
    try {
        parsed = readFlags();
    } catch (err) {
        const [reason = ''] = (err as Error).message.split('. ');
        refuse(reason.replace(/\.?$/, '.'));
    }
    const { values: flags, positionals: [command] } = parsed;
    if (flags.help || command === 'help') {
        console.log(command === 'mcp'
            ? mcpHelp(flags.db)
            : command === 'tunnel' ? tunnelHelp() : help());
        return;
    }
    if (flags.version) {
        console.log(VERSION);
        return;
    }

    if (command && !COMMANDS.includes(command)) {
        const meant = closest(command, COMMANDS);
        refuse(`Unknown command "${command}".`
            + (meant ? ` Did you mean "pitjob ${meant}"?` : ''));
    }

    try {
        if (command === 'doctor') {
            return await doctor(flags);
        }
        if (command === 'status') {
            return await status(flags);
        }
        if (command === 'mcp') {
            return await mcp(flags);
        }
        if (command === 'tunnel') {
            return await tunnel(flags);
        }

        const { db, url } = await connect(flags.db);
        const jobhunterPort = Number(env.jobhunterPort);
        if (command === 'jobhunter') {
            await startJobhunter({
                db, url, port: jobhunterPort, attached: flags.attached
            });
            console.log(`jobhunter on port ${jobhunterPort}`);
            return;
        }

        const { id, provider } = await new SettingsModel(db).get();
        const jobhunter = new Jobhunter(jobhunterPort, id);
        const keeper = new Keeper(jobhunter, url);
        const isMissing = command === 'hunt' && provider === 'none' && canAsk();
        if (command === 'setup' || isMissing) {
            await askForAi(db);
        }
        if (command === 'setup' || command === 'hunt') {
            try {
                if (command === 'hunt') {
                    await hunt(db, jobhunter, keeper, flags.web);
                }
            } finally {
                await db.destroy();
            }
            return;
        }

        if (command !== 'site') {
            await db.destroy();
            const code = await launch([
                'site', '--port', flags.port,
                ...flags.dev ? ['--dev'] : [],
                ...flags.open ? [] : ['--no-open']
            ], [{
                name: 'jobhunter', args: ['jobhunter'],
                blocked: () => keeper.blocked()
            }], url ? { [DB_ENV]: url } : {});
            process.exit(code);
        }

        const { port } = await startApi({
            db, url, jobhunter, port: Number(flags.port), dev: flags.dev
        });
        const address = `http://localhost:${port}`;
        const opening = flags.open ? open(address) : null;

        console.log((await welcome(db, jobhunter, address, url)).join('\n'));
        const notice = flags.dev ? null : updateNotice();
        console.log(['', ...notice ? [`  ${mark('warn')} ${notice}`, ''] : [],
            dim('  Ctrl+C to stop'),
            ''].join('\n'));
        await opening;
    } catch (err) {
        if (env.debug) {
            console.error(err);
        }
        const port = ['mcp', 'tunnel'].includes(command ?? '')
            ? env.mcpPort
            : flags.port;
        console.error(paint('red', explain(err, port), process.stderr));
        process.exit(1);
    }
}

main().catch(err => {
    console.error(paint('red', err.message, process.stderr));
    process.exit(1);
});
