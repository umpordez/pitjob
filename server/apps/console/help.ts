import { env } from '#core/system/env.js';
import { mcpCommand } from '#core/system/mcp.js';
import { VERSION } from '#core/system/root.js';
import { asConfig, asLine } from '#shared/mcp.js';
import { bold } from './terminal.js';

export const DB_ENV = 'PITJOB_DATABASE_URL';

export const help = (): string => `${bold(`pitjob ${VERSION}`)}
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

export function mcpHelp(database?: string): string {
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

export function tunnelHelp(): string {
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
