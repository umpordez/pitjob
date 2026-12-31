#!/usr/bin/env node

import { parseArgs } from 'node:util';
import type { Knex } from 'knex';
import open from 'open';
import { startApi } from './apps/api/app.js';
import { whereIs } from './apps/console/checks.js';
import { connectOrSetUp } from './apps/console/database-setup.js';
import { runDoctor } from './apps/console/doctor.js';
import {
    explain, explainWithCode, printError, refuse
} from './apps/console/errors.js';
import {
    DB_ENV, help, mcpHelp, tunnelHelp
} from './apps/console/help.js';
import { runHunt } from './apps/console/hunt.js';
import { runSetup } from './apps/console/setup.js';
import { showStatus } from './apps/console/status.js';
import {
    ask, askSecret, bold, canAsk, choose, closest, confirm, dim, mark
} from './apps/console/terminal.js';
import { updateNotice } from './apps/console/update.js';
import { welcomeLines } from './apps/console/welcome.js';
import { startJobhunter } from './apps/jobhunter/app.js';
import { Access, forgetAll } from './apps/mcp/access.js';
import {
    runMcpStdio, startMcpHttp, startOpenAi, startShare
} from './apps/mcp/app.js';
import type { Share } from './apps/mcp/door.js';
import { tunnelIn } from './apps/mcp/openai-tunnel.js';
import {
    addressIn, findProblemAt, RELAYS, relayArgs, serverArgs, SshKeeper,
    type Relay
} from './apps/mcp/ssh.js';
import { findJobhunter, Keeper } from './apps/shared/keeper.js';
import { Launcher } from './apps/shared/launch.js';
import { auditTo } from './core/audit.js';
import { fileFor, readConfig, saveConfig } from './core/config.js';
import { openReady, openUnchecked } from './core/db.js';
import { env } from './core/env.js';
import { VERSION } from './core/root.js';

type Flags = ReturnType<typeof readFlags>['values'];
type Command = (flags: Flags) => void | Promise<void>;

const COMMANDS = new Map<string, Command>([
    ['site', runSite],
    ['jobhunter', runJobhunter],
    ['mcp', runMcp],
    ['tunnel', runTunnel],
    ['setup', runSetup],
    ['hunt', runHunt],
    ['status', showStatus],
    ['doctor', runDoctor],
    ['help', showHelp]
]);

const HELPS = new Map<string, Command>([
    ['mcp', ({ db }) => console.log(mcpHelp(db))],
    ['tunnel', () => console.log(tunnelHelp())]
]);

function readFlags() {
    try {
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
    } catch (err) {
        const [reason = ''] = (err as Error).message.split('. ');
        refuse(reason.replace(/\.?$/, '.'));
    }
}

function showHelp(): void {
    console.log(help());
}

function showVersion(): void {
    console.log(VERSION);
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

const isGiven = (way?: WayOut): way is WayOut =>
    way?.via !== undefined || way?.url !== undefined;

async function findWayOut(flags: WayOut): Promise<WayOut> {
    const { via, url } = [flags, readConfig().tunnel].find(isGiven)
        ?? await askForWayOut();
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

async function runOpenAiTunnel(
    db: Knex, url: string | undefined, canWrite: boolean
): Promise<void> {
    const stop = new AbortController();
    const given = readConfig().tunnel?.openai ?? await askForOpenAi();
    const write = given.write && canWrite;
    const reach = write ? 'It reads and changes.' : 'It only reads.';
    const { name, ended } = await startOpenAi(
        { db, url, explain: explainWithCode }, { ...given, write }, stop.signal
    );
    saveConfig({ tunnel: { via: 'openai', openai: given } });
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
        process.once(signal, () => stop.abort());
    }
    console.log(`
  ${mark('ok')} Connected to OpenAI, tunnel ${bold(name)}. ${reach}
  ${bold('Database')}  ${whereIs(url)}

  Once, in https://chatgpt.com/plugins: +, Add custom MCP server,
  Connection: ${bold('Tunnel')}, paste ${bold(given.tunnel)}
  Authentication: ${bold('No authentication')}

${dim('  Ctrl+C closes it.')}
`);
    await ended;
}

class PublicTunnel {
    private code = '';
    private readonly access = new Access(
        fileFor('tunnel.json'), (code, app) => this.renewCode(code, app)
    );
    private readonly share: Share;

    constructor(
        private readonly db: Knex,
        private readonly url: string | undefined,
        private readonly way: WayOut,
        canWrite: boolean
    ) {
        this.share = {
            address: way.url ?? '', access: this.access, canWrite
        };
    }

    async open(): Promise<void> {
        const { db, url, way } = this;
        const port = await startShare({
            db, url, explain: explainWithCode
        }, Number(env.mcpPort), this.share);
        const { openai } = readConfig().tunnel ?? {};
        saveConfig({ tunnel: { openai, ...way } });

        const relay = way.via ? RELAYS[way.via] : undefined;
        if (relay) {
            this.openRelay(relay, port);
            return;
        }
        if (way.via) {
            new SshKeeper(serverArgs(way.via, port)).keepOpen();
        }
        await this.show(this.share.address, port);
    }

    private openRelay(relay: Relay, port: number): void {
        console.log(dim(`  Opening it with ssh, over ${this.way.via}. Whoever `
            + 'runs it can read what passes.'));
        const args = relayArgs(relay, port, fileFor('known_hosts'));
        new SshKeeper(args, heard => {
            const address = addressIn(heard, relay);
            if (address && address !== this.share.address) {
                this.moveTo(address, port);
            }
        }).keepOpen();
    }

    private moveTo(address: string, port: number): void {
        if (this.share.address) {
            console.log(`  ${mark('warn')} The address changed. Add the new `
                + 'one in the AI app.');
        }
        this.share.address = address;
        this.access.disconnectAll();
        void this.show(address, port);
    }

    private renewCode(code: string, connected?: string): void {
        this.code = code;
        if (connected) {
            console.log(`  ${mark('ok')} ${connected} connected. The code `
                + `for another one: ${bold(code)}`);
        }
    }

    private async show(address: string, port: number): Promise<void> {
        console.log(`
  ${bold('Address')}  ${address}/mcp
  ${bold('Code')}     ${this.code}
  ${bold('Database')} ${whereIs(this.url)}

  In ChatGPT, https://chatgpt.com/plugins: +, Add custom MCP server,
  paste the address, OAuth, and type the code.

${dim('  Ctrl+C closes it. To disconnect every app: pitjob tunnel --forget')}
`);
        const problem = await findProblemAt(address);
        if (address !== this.share.address) {
            return;
        }
        console.log(problem
            ? `  ${mark('warn')} ${address} does not get here: ${problem}. `
                + `See if it goes to 127.0.0.1:${port}.`
            : `  ${mark('ok')} It answers from outside.`);
    }
}

function forgetTunnel(): void {
    const count = forgetAll(fileFor('tunnel.json'));
    const hadKey = !!readConfig().tunnel?.openai;
    saveConfig({ tunnel: undefined });
    console.log(`Disconnected: ${count}. To let an app in again, add it `
        + `again there.${hadKey ? ' The key of OpenAI is gone from '
            + 'here, delete it there too.' : ''}`);
}

async function runTunnel(flags: Flags): Promise<void> {
    if (flags.forget) {
        forgetTunnel();
        return;
    }
    const way = await findWayOut(flags);
    const url = flags.db || readConfig().db;
    const db = await openReady(url);
    auditTo(db);
    const canWrite = !flags['read-only'];
    if (way.via !== 'openai') {
        await new PublicTunnel(db, url, way, canWrite).open();
        return;
    }
    try {
        await runOpenAiTunnel(db, url, canWrite);
    } finally {
        await db.destroy();
    }
}

async function runMcp(flags: Flags): Promise<void> {
    const url = flags.db || readConfig().db;
    const canWrite = !flags['read-only'];
    const explain = explainWithCode;
    if (flags.http) {
        const port = Number(env.mcpPort);
        const db = await openReady(url);
        auditTo(db);
        await startMcpHttp({ db, url, explain }, canWrite, port);
        console.log(`mcp on http://127.0.0.1:${port}/mcp`);
        return;
    }
    console.log = console.error;
    const db = openUnchecked(url);
    auditTo(db);
    await runMcpStdio({ db, url, explain }, canWrite);
    await db.destroy();
}

async function runJobhunter(flags: Flags): Promise<void> {
    const { db, url } = await connectOrSetUp(flags.db);
    const port = Number(env.jobhunterPort);
    await startJobhunter({ db, url, port, attached: flags.attached });
    console.log(`jobhunter on http://127.0.0.1:${port}`);
}

async function runSite(flags: Flags): Promise<void> {
    const { db, url } = await connectOrSetUp(flags.db);
    const jobhunter = await findJobhunter(db);
    const port = await startApi({
        db, url, jobhunter, port: Number(flags.port), dev: flags.dev
    });
    const address = `http://localhost:${port}`;
    const opening = flags.open ? open(address) : null;

    const notice = flags.dev ? null : updateNotice();
    console.log([
        ...await welcomeLines(db, jobhunter, address, url), '',
        ...notice ? [`  ${mark('warn')} ${notice}`, ''] : [],
        dim('  Ctrl+C to stop'), ''
    ].join('\n'));
    await opening;
}

async function openApp(flags: Flags): Promise<void> {
    const { db, url } = await connectOrSetUp(flags.db);
    const keeper = new Keeper(await findJobhunter(db), url);
    await db.destroy();
    const launcher = new Launcher(url ? { [DB_ENV]: url } : {});
    process.exit(await launcher.launch([
        'site', '--port', flags.port,
        ...flags.dev ? ['--dev'] : [],
        ...flags.open ? [] : ['--no-open']
    ], [{
        name: 'jobhunter', args: ['jobhunter'],
        blocked: () => keeper.blocked()
    }]));
}

function commandFor(name: string, flags: Flags): Command {
    if (flags.help || name === 'help') {
        return HELPS.get(name) ?? showHelp;
    }
    if (flags.version) {
        return showVersion;
    }
    const command = name ? COMMANDS.get(name) : openApp;
    if (!command) {
        const meant = closest(name, [...COMMANDS.keys()]);
        refuse(`Unknown command "${name}".`
            + (meant ? ` Did you mean "pitjob ${meant}"?` : ''));
    }
    return command;
}

async function main(): Promise<void> {
    const { values: flags, positionals: [name = ''] } = readFlags();
    try {
        await commandFor(name, flags)(flags);
    } catch (err) {
        if (env.debug) {
            console.error(err);
        }
        const port = ['mcp', 'tunnel'].includes(name)
            ? env.mcpPort
            : flags.port;
        printError(explain(err, port));
        process.exit(1);
    }
}

void main();
