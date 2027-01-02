<img src="ui/web/public/favicon.svg" alt="" width="72">

# pitjob

**Looking for a job is boring. Let the computer read the postings.**

You give it your resume. It reads over 150 job sites and company pages,
an AI scores each job from 0 to 100 and tells you why, and you track
everything in one place, from the first look to the offer.

```bash
npx pitjob
```

It runs on your computer. No account, no tracking, and you pick the AI,
or none.

![The inbox: scored jobs on the left, the one being read on the right](doc/screenshots/inbox.jpg)

<sub>The people, companies and jobs in these pictures are made up.</sub>

[How to use](#how-to-use) |
[What it does](#what-it-does-for-you) |
[How a search works](#how-a-search-works) |
[Your AI app](#use-it-from-your-ai-app) |
[Pick your AI](#pick-your-ai) |
[Your data](#your-data) |
[Commands](#commands) |
[The code](#working-on-the-code)

## How to use

You need [Node.js](https://nodejs.org) 22.12 or newer, or
[the executable](#without-nodejs), which has it inside. Run
`npx pitjob`, and the first time it helps you set things up:

1. Your jobs live in PostgreSQL. Don't have it? The terminal can start
   it, install it (Homebrew or apt) or run it in Docker, and shows you
   the command first. On Windows it tells you where to get it.
2. Your browser opens at http://localhost:5858 and asks for an AI. If
   you have Claude Code, or a key like `ANTHROPIC_API_KEY`, it finds
   it. If not, you pick one. No AI works too, you just get no scores.
3. Then your resume: drop a PDF or Word file, type the address of your
   site, or paste the text. The AI fills your profile, you fix what is
   wrong.
4. The first search takes about ten minutes, go get a coffee. Or click
   "See the jobs now" and start reading while it works.

Next time, run the same command and it opens where you left off.

If something breaks, `npx pitjob doctor` checks each part and says how
to fix it.

### Without Node.js

Each release has an executable, with everything inside but
PostgreSQL.

On a Mac or Linux, this gets the one for your system:

```bash
curl -fsSL https://raw.githubusercontent.com/umpordez/pitjob/main/get.sh | sh
./pitjob
```

On Windows, get
[pitjob-windows-x64.zip](https://github.com/umpordez/pitjob/releases/latest/download/pitjob-windows-x64.zip).
It is not signed, so Windows asks: "More info" and "Run anyway".

The files of every system are in the
[latest release](https://github.com/umpordez/pitjob/releases/latest).

A small Linux may lack one library, and says `libatomic.so.1`:
`sudo apt install libatomic1`.

To update, download it again. What you have saved is not in it.

## What it does for you

**Before you apply**

- **Why, not just a number.** What fits, what to watch out for, and each
  requirement checked against your resume.
- **What is still worth your time.** A job from yesterday is hot. One
  that has been coming back for months is probably a ghost.
- **If they can hire you.** "Remote" a lot of times means remote in one
  country. If yours is out, it tells you.
- **Who they are.** What the company does, its size and what people say
  about it. When an agency posts the job, it looks for the real client,
  and only names one with proof.

**When you apply**

- **What to talk about.** Where that company meets something you have
  done.
- **What the form asks.** One text at a time, from your resume, and it
  tells you what is missing. If you have a video, the letters give the
  link.

![Apply: a cover letter written from the resume, and the other texts a form asks for](doc/screenshots/apply.jpg)

**After you apply**

- **What they answered.** Paste the email: the AI says if it is a no, an
  interview or an offer, finds the job, and moves it when you save. An
  interview brings an answer to send.
- **The interview.** Notes on what they will likely ask, and the same
  interview as a file for [SayK](https://sayk.umpordez.com), to practice
  out loud in English on your phone. Bring back what SayK exports and the
  job shows what you never tried.

![Applications: how many were sent and answered, and each one from sent to offer](doc/screenshots/applications.jpg)

## How a search works

![Find jobs: a quick update, a deep search, and the best of the last one](doc/screenshots/find-jobs.jpg)

1. It reads the job sites and the pages of the companies you follow.
   What is clearly not for you is dropped here, for free.
2. It searches the web, only in the deep search. The AI looks for jobs
   that are not on those sites, and pitjob checks that each one is open
   before adding it.
3. It scores. The AI reads the new jobs against your profile and gives
   them 0 to 100.

| | Steps | Takes | How often |
|---|---|---|---|
| Quick update | 1 and 3 | a few minutes | every day |
| Deep search | all three, and a lot more AI | 15 to 30 minutes | two or three times a week |

A search that is running goes on if you close the site.

### Where it looks

- **Job sites:** Himalayas, Get on Board, freehire, jobdata, Workable,
  RemoteJobs, Remote First Jobs, Braintrust, Y Combinator, Remotar,
  Jobicy, We Work Remotely, Remote OK, Hacker News "Who is hiring?",
  Real Work From Anywhere, Working Nomads, Remotive, 4 Day Week, Norte
  Remoto, ProgramaThor, six Vagas BR repositories on GitHub and a few
  smaller feeds.
- **Company pages:** it starts with 130 that hire remotely. Add any
  company on Greenhouse, Lever, Ashby, Workable, Recruitee, Rippling,
  SmartRecruiters, Gem, Breezy, Teamtailor or Manatal in Settings, by
  its name or by a link. When a company has a good job on another site,
  pitjob looks for its page and follows it.
- **LinkedIn:** it does not let programs read its pages, so pitjob does
  not. A deep search uses what search engines show, and Find jobs has
  links that open LinkedIn's own search in your browser, already
  filtered.

Only public feeds and APIs: no login to other sites, no scraping.

## Use it from your AI app

Claude, Cursor, Codex and other AI apps that speak
[MCP](https://modelcontextprotocol.io) can work on your pitjob. You
ask in the app you already use: "what should I apply to today?",
"write the cover letter for the second one and keep it in the job",
"I applied to the Acme one", "go over my resume".
It reads your jobs and your profile, moves a job, keeps the texts and
starts a search. It deletes nothing, sends nothing to a company and
never sees your keys.

Run `pitjob` once and give it your resume. Then `pitjob mcp --help`
(or `npx pitjob mcp --help`) prints what to paste in the app, with the
paths of your computer. Settings has the same with a copy button.
Restart the app after pasting.

Only your computer gets there. If you open pitjob with `--db`, give
`pitjob mcp` the same one, or it reads another database. What your AI
app reads of your jobs and profile goes to whoever makes that app.

### ChatGPT and claude.ai in the browser

They run on someone else's servers, so they need a way in. One command
opens it, on macOS and Linux, with nothing to install and no port open
at home:

```
pitjob tunnel
```

It asks which way the first time, and keeps it:

| Way | For | Who can read what passes |
|---|---|---|
| `--via openai` | ChatGPT, every day. No public address | OpenAI |
| `--via you@server --url https://...` | any app, over your own `ssh` | you |
| `--via pinggy`, `--via localhost.run` | any app, to try it now | them too |
| `--url https://...` | any app, with a tunnel you opened | who runs it |

With OpenAI, who gets in is who can use the tunnel there, so pick only a
workspace of yours. All the others have a public address, so there is
always a login: pick OAuth in the app and type the code your terminal
shows. The app only reads, unless you let it change things. `pitjob
tunnel --help` has the details, and `--forget` disconnects every app.

## Pick your AI

| AI | What it needs | Searches the web |
|---|---|---|
| Claude Code | the `claude` command, signed in | on its own |
| Claude API | a key, or `ANTHROPIC_API_KEY` | on its own |
| ChatGPT | a key, or `OPENAI_API_KEY` | on its own |
| Gemini | a key, or `GEMINI_API_KEY` | on its own |
| DeepSeek | a key, or `DEEPSEEK_API_KEY` | with DeepSeek's search, same key |
| Any other | the address of an OpenAI-style API: OpenRouter, Groq, Ollama | with a [Tavily](https://tavily.com) key, or `TAVILY_API_KEY` |

An AI with no search of its own still does a deep search: it says what
to look up and which pages to open, and pitjob does that for it.

Choose the model in Settings. With a DeepSeek key, DeepSeek can do the
scoring, which costs less, while another AI searches and writes.
Without an AI, pitjob still reads the job sites and keeps the board.

The app speaks English, Portuguese and Spanish. The postings stay in
the language they were written in, but what the AI tells you about
them comes in yours.

## See what it does

Turn on dev mode in Settings and the menu gets an Audit page: every
request to a site and every question to an AI, with what was sent, what
came back, how long it took and the tokens. Your keys are taken out
before anything is saved, and it all stays in your database. With dev
mode off, nothing new is saved.

![Audit: each request and each question to an AI, one of them open](doc/screenshots/audit.jpg)

## Your data

pitjob listens only on `127.0.0.1`. What leaves your computer is the
requests to the job sites and what the AI you picked needs to work: your
profile and the postings. With Ollama, that stays on your machine too,
except for the web searches, which go to Tavily without your name.

## Commands

`pitjob --help` lists them all. They also go after `npx`, like
`npx pitjob hunt`; to type just `pitjob`, `npm install -g pitjob`.

```
pitjob                open the app: the site and the jobhunter
pitjob hunt           quick update, in the terminal
pitjob hunt --web     deep search, in the terminal
pitjob status         the inbox, the applications, the last search
pitjob doctor         checks all that it needs, and changes nothing
pitjob --db <url>     use another PostgreSQL (or PITJOB_DATABASE_URL)
```

`pitjob` starts its two apps, `pitjob site` and `pitjob jobhunter`,
shows what both do in the same terminal and stops both on Ctrl+C, with
the search that is running. To keep it always on, run them apart:
[misc/systemd](./misc/systemd) has a service for each. Then you can
restart the site without stopping a search.

Ports, database and AI keys can come from environment variables or from
a `.env` file ([.env.sample](./server/.env.sample) has them all; the
services read `~/.config/pitjob/env`). A variable the shell already has wins
over the file, and a key saved in Settings wins over both. Two
databases open at once need two `JOBHUNTER_HTTP_PORT`. `DEBUG=1` shows
the whole error when the command fails, and logs also the requests
that are quiet: the health checks and the files of a page.
`PITJOB_NO_UPDATE_CHECK=1` turns off the daily check for a newer
version.

## Working on the code

```bash
git clone https://github.com/umpordez/pitjob.git
cd pitjob
./install.sh                    # server and ui/web, and builds them
./dev.sh                        # reloads server and UI
npm run check                   # before a pull request
```

TypeScript from end to end: Express and Knex on the server, React and
Tailwind in the browser. `npm test` needs PostgreSQL and uses the
database `pitjob_test` (or `TEST_DATABASE_URL`); the tests never call
an AI or a job site.

Want to help? Start at [CONTRIBUTING.md](./CONTRIBUTING.md).

### How it is made

```
browser ──> site (5858) ──HTTP──> jobhunter (5859) ──> job sites, AI
              └──────> PostgreSQL <──────┘
AI app ──stdio, or HTTP (5860)──> mcp ──┘
ChatGPT ──HTTPS──> way out ──ssh──> tunnel (5860), with OAuth
```

Each app is a process, and they share only `server/core/` and the
database. The site asks the jobhunter over HTTP to start or stop a
search and reads how it goes from the table `hunts`, so the site can
restart and the search goes on. A database has one jobhunter at a
time. `pitjob mcp` migrates nothing.

<details>
<summary>The map of the folders</summary>

```
package.json            what npm publishes, and the commands of both parts
server/package.json     what the server uses
server/vite.config.ts   puts the server and all it uses in one file
server/bin/pitjob.cjs   what npm runs: checks Node, opens cli.ts
server/bin/build.mjs    makes the executables: launcher.cjs opens them,
                        executable/ has a class for each system
server/cli.ts           commands, options, start up
server/apps/api/        the site: Express, routes (zod), the assistant
server/apps/jobhunter/  the searches, behind a small HTTP API
server/apps/mcp/        the same commands, for the person's AI app; tunnel
server/apps/console/    the terminal: wizard, hunt, status, doctor
server/apps/shared/     who gets in, request log, errors, what starts
                        the apps
server/core/            db, env, config, audit, errors, log, and
                        *-client.ts: how one app asks another
server/core/jobs/       what is done with a job: apply, replies
server/core/parser/     reads a posting: facts, deadline, country.
                        words/ has the words it looks for, as lists
server/core/scoring/    how good a job is: match, before any AI, grade,
                        from the ratings of the AI, and heat
server/core/sayk/       interviews and trainings to practice in SayK
server/core/models/     the only place with queries (Knex)
server/core/ai/         index.ts picks the AI: engines/ has one file per
                        AI, web-search/ is for the ones that need it,
                        commands/ is what they can do here
server/core/crawler/    reads the pages of other sites: addresses,
                        HTTP, text, postings, who is hiring and how
                        they interview.
                        job-sources/ is where jobs come from: sites/ has
                        one file per job site, boards/ one per hiring
                        system
server/core/prompts/    what the AIs are told: texts/ has the words, one
                        .txt each, and the .ts their values and answers
server/migrations/      NNNN-x.sql, run once each, in name order, on
                        start
server/tests/           node:test, with PostgreSQL
shared/                 what the server and the UI both use: types,
                        constants, and parser/, the text functions
ui/web/                 the UI, with its own package.json
ui/web/src/             app.tsx, pages/, hooks/use-*.ts, components/
ui/web/src/i18n/locales/  every text of the UI
```

</details>

`pitjob` is a launcher (`server/apps/shared/launch.ts`): each app is a
process of its own that writes to the terminal, and one that dies is
started again. `npm run dev:site` and `npm run dev:jobhunter` run each
one apart, and a change in the code then does not stop a search. Only
`pitjob hunt` and `pitjob mcp`, with no jobhunter up, start one in the
background, which logs to `~/.config/pitjob/jobhunter.log`.

### Releasing

A line under the new number in [CHANGELOG.md](./CHANGELOG.md), then
`npm version <number> --no-git-tag-version` and a commit that is only
the number. `npm publish` runs typecheck, lint and the tests first, and
builds `server/dist/`: the server in one file, with the packages it uses
and their licenses, and the UI. So who installs pitjob downloads one
package. It carries, of `server/`, `bin`, `dist`, `migrations` and the
texts of the prompts.

Then push, and `gh release create v<number>` with the lines of the
changelog. That starts the `executables` workflow, which builds one for
each system and puts them in the release: until it ends, the links
above have nothing to download.

Before you sell or host pitjob for other people, read the terms of each
job site: some of these feeds are for personal use only.

## License

[MIT](./LICENSE)
