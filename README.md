<img src="web/public/favicon.svg" alt="" width="72">

# pitjob

**Looking for a job is boring. Let the computer read the postings.**

You give it your resume. It reads around 140 job sites and company pages, an AI
scores each job and tells you why, and you keep track of everything in
one place. It runs on your computer. No account, no tracking.

![The inbox: scored jobs on the left, the one being read on the right](doc/img/inbox.jpg)

<sub>The people, companies and jobs in these pictures are made up.</sub>

## How to use

You need [Node.js](https://nodejs.org) 22.12 or newer. Then, in the
terminal:

```bash
npx pitjob
```

That's it. The first time it helps you set things up:

1. **Database.** Your jobs live in PostgreSQL. Don't have it? The terminal
   can start it, install it (Homebrew or apt) or run it in Docker, and
   shows you the command first. On Windows it tells you where to get it.
2. **AI.** Your browser opens at http://localhost:5858. If you have
   Claude Code, or a key like `ANTHROPIC_API_KEY`, it finds it. If not,
   you pick one. No AI works too, you just get no scores.
3. **Resume.** Drop a PDF or Word file, type the address of your site, or
   paste the text. The AI fills your profile, you fix what is wrong.
4. **First search.** About ten minutes, go get a coffee. Or click "See
   the jobs now" and start reading while it works.

Next time, run the same command and it opens where you left off.

### Every day

1. **Find jobs**, then **Update now**. It brings only what is new, and
   tells you how long ago you last looked.
2. Open the **Inbox** and start with "Good fit". Read why it fits and
   what to watch out for. `j` and `k` move, `s` saves, `x` archives, `?`
   shows the other keys.
3. Going to apply? The **Apply** tab of the job writes the cover letter,
   or the answer to a question of the form, from your resume. Read it
   before you send it.
4. Press `a` when you applied. From there it lives in **Applications**,
   which also tells you who to follow up with.

### If something breaks

| It says | Do this |
|---|---|
| Anything you don't understand | `npx pitjob doctor` checks each part and says how to fix it |
| PostgreSQL is not answering | Run it in a terminal, not from a script, and pick one of the options |
| Port 5858 is in use | It is probably already open. If not, use `--port 6000` |
| pitjob does not know you yet | Open it once and give it your resume, then `hunt` works |
| pitjob has not run with this database yet | Run `npx pitjob` once, with the same `--db` if you use one: it creates the tables |
| PostgreSQL did not allow it | Your user has to own the database: `createdb pitjob`, or another one with `--db` |
| The jobhunter is not answering | `npx pitjob doctor` says what is in the way |
| Your AI app does not find pitjob | Paste what `pitjob mcp --help` prints, with the whole paths, and restart the app |
| Your AI app sees no jobs | It is reading another database: give `pitjob mcp` the `--db` you open pitjob with |
| A job site failed | Nothing to do: the others go on, and it tries again next time |

## What it does for you

- **It tells you why, not just a number.** What fits, what to watch out
  for, and each requirement checked against your resume.
- **It knows what is still worth your time.** A job from yesterday is hot.
  One that has been coming back for months is probably a ghost.
- **It checks if they can hire you.** "Remote" a lot of times means remote
  in one country. If yours is out, it tells you.
- **It tells you who they are.** What the company does, its site, its size
  and what people say about it. When an agency posts the job, it looks for
  the real client, and only names one with proof.
- **It tells you what to talk about**: where that company meets something
  you have done.
- **It writes what the form asks**, one text at a time, from your resume,
  and tells you what is missing.
- **It gets you ready for the interview.** Notes on what they will
  likely ask, and the same interview as a file for
  [SayK](https://sayk.umpordez.com), to practice out loud in English
  on your phone: each question with a sample answer from what you have
  done. Bring back what SayK exports and the job shows what you never
  tried.

## How a search works

![Find jobs: a quick update, a deep search, and the best of the last one](doc/img/find-jobs.jpg)

1. **Read the job sites** and the pages of the companies you follow. What
   is clearly not for you is dropped here, for free.
2. **Search the web.** Only in the deep search. The AI looks for jobs
   that are not on those sites, and opens each one before adding it.
3. **Score.** The AI reads the new jobs against your profile and gives
   them 0 to 100. Between two that fit the same, the one straight from
   the company goes before a staffing firm, and the one that says what it
   pays before the one that does not.

| | Steps | Takes | When |
|---|---|---|---|
| **Quick update** | 1 and 3 | a few minutes, the first one about ten | every day |
| **Deep search** | 1, 2 and 3 | up to an hour | once or twice a week |

In Settings you can make the quick update run again every few hours, while
the app is open.

Searching is an app of its own, the **jobhunter**. `pitjob` starts it for
you, and a search that is running goes on if you close or update the site.

### Where it looks

- **Job sites:** Himalayas, Get on Board, freehire, Workable,
  RemoteJobs, Remote First Jobs, Braintrust, Y Combinator, Remotar,
  Jobicy, We Work Remotely, Remote OK, Hacker News "Who is hiring?",
  Real Work From Anywhere, Working Nomads, Remotive, Vagas BR on GitHub
  and a few smaller feeds.
- **Company pages:** it starts with 117 that hire remotely, and you can
  add any company on Greenhouse, Lever, Ashby, Workable, Recruitee, Gem
  or Breezy in Settings, by its name or by a link. When a company has a good job on
  another site, pitjob looks for its page and follows it.
- **LinkedIn:** it does not let programs read its pages, so pitjob does
  not. A deep search uses what search engines show, and Find jobs has
  links that open LinkedIn's own search in your browser, already
  filtered.

Only public feeds and APIs: no login to other sites, no scraping.

## Applying and keeping track

![Applications: a board from saved to offer](doc/img/applications.jpg)

| Page | What it is for |
|---|---|
| **Find jobs** | Start a search, watch it, open the best of what it found |
| **Inbox** | New jobs in four piles: good fit, maybe, not scored, poor fit |
| **Applications** | A board from saved to offer, with who to follow up |
| **Profile** | Your resume and what a good job looks like to you |
| **Resume** | Three reviewers, and rewrites that take out what reads as AI |
| **Answers** | The questions every form asks, answered once |
| **Ask** | An assistant that knows your jobs and your profile |
| **Settings** | The AI, its key, the sites and the companies to follow |

## Use it from your AI app

Claude, Cursor, Codex and other AI apps that speak
[MCP](https://modelcontextprotocol.io) can work on your pitjob. You
ask in the app you already use: "what should I apply to today?",
"write the cover letter for the second one and keep it in the job",
"I applied to the Acme one, remind me on Friday", "go over my resume".
It reads your jobs and your profile, moves a job, keeps the texts and
starts a search. It deletes nothing, sends nothing to a company and
never sees your keys.

Run `pitjob` once and give it your resume. Then ask for what to paste
(`npx pitjob mcp --help` if you did not install it):

```bash
pitjob mcp --help
```

It comes with the paths of your computer, and Settings has the same
with a copy button. **Claude Code**, after `npm install -g pitjob`:

```bash
claude mcp add pitjob -- pitjob mcp
```

**Claude Desktop, Cursor** and most others keep a list of MCP servers
(in Claude Desktop: Settings, Developer, Edit Config):

```json
{ "mcpServers": { "pitjob": {
    "command": "/usr/local/bin/node",
    "args": ["/usr/local/bin/pitjob", "mcp"]
} } }
```

These two paths are an example: yours are in `pitjob mcp --help`. The
short `"command": "pitjob"` only works when the app looks where your
terminal looks, and an app opened from the Dock does not: with nvm it
finds neither `pitjob` nor `npx`. Restart the app after pasting.

**An app that connects to an address:** leave `pitjob mcp --http`
running and give it `http://127.0.0.1:5860/mcp`. In Claude Code:
`claude mcp add --transport http pitjob http://127.0.0.1:5860/mcp`.
Only your computer gets there, so ChatGPT or claude.ai in the browser,
which run on someone else's servers, do not.

If you open pitjob with `--db`, give `pitjob mcp` the same one, or it
reads another database. What your AI app reads of your jobs and
profile goes to whoever makes that app.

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
Settings also has twelve themes, each one light and dark.

## Languages

The app speaks English, Portuguese and Spanish. It starts in the language
of your browser, and you change it in the corner of the menu or in
Settings. The postings stay in the language they were written in, but what
the AI tells you about them comes in yours.

## Your data

pitjob listens only on `127.0.0.1`. What leaves your computer is the
requests to the job sites and what the AI you picked needs to work: your
profile and the postings. With Ollama, that stays on your machine too,
except for the web searches, which go to Tavily without your name.

## Commands

These also go after `npx`, like `npx pitjob hunt`. To type just
`pitjob`, install it with `npm install -g pitjob`.

```
pitjob                open the app
pitjob setup          pick the AI and its key
pitjob hunt           quick update, in the terminal
pitjob hunt --web     deep search, in the terminal
pitjob status         the inbox, the applications, who to follow up with
pitjob doctor         checks all that it needs, and changes nothing
pitjob mcp            for your AI app to run
pitjob mcp --help     what to paste in the AI app
pitjob mcp --http     the same at an address, port 5860
pitjob --port 6000    use another port
pitjob --db <url>     use another PostgreSQL (or PITJOB_DATABASE_URL)
```

`status` and `doctor` take `--json`, for a script to read.

Once a day it asks npm if there is a newer version, and says so when it
opens. `PITJOB_NO_UPDATE_CHECK=1` turns that off.

To keep it always on, run its two apps apart. Then you can restart the
site any time without stopping a search:

```
pitjob site           the site and its API, port 5858
pitjob jobhunter      the searches, port 5859
```

[misc/systemd](./misc/systemd) has a service for each. With
`npm install -g pitjob` done, for each of the two:

```bash
cp misc/systemd/pitjob-site.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now pitjob-site
journalctl --user -u pitjob-site -f      # its log
```

Ports, database and AI keys can come from environment variables or from
a `.env` file ([.env.sample](./.env.sample) has them all; the services
read `~/.config/pitjob/env`). A variable the shell already has wins
over the file, and a key saved in Settings wins over both. Two
databases open at once need two `JOBHUNTER_HTTP_PORT`. `DEBUG=1` shows
the whole error when the command fails.

## Working on the code

```bash
git clone https://github.com/umpordez/pitjob.git
cd pitjob
npm install                                     # builds it too
npm run dev                                     # reloads server and UI
npm run typecheck && npm run lint && npm test   # before a pull request
```

TypeScript from end to end: Express and Knex on the server, React and
Tailwind in the browser. `npm test` needs PostgreSQL and uses the
database `pitjob_test` (or `TEST_DATABASE_URL`); the tests never call
an AI or a job site. [AGENTS.md](./AGENTS.md) has the rules, the API
and short recipes to add a job site, an AI, a field or a page.

### How it is made

One npm package: the command creates the database if needed, migrates,
serves the API and the UI on one port, keeps the app that searches up
and opens the browser. One person uses it, on their own computer, so
there is no login.

```
browser ──> site (5858) ──HTTP──> jobhunter (5859) ──> job sites, AI
              └──────> PostgreSQL <──────┘
AI app ──stdio, or HTTP (5860)──> mcp ──┘
```

Each app is a process, and they share only `server/core/` and the
database. The site asks the jobhunter over HTTP to start or stop a
search and reads how it goes from the table `hunts`, so the site can
restart or break and the search goes on. `pitjob` keeps a jobhunter
up, replaces one it started when its code is older (only between
searches), and lets it go two minutes after the site closes. A
database has one jobhunter at a time. `pitjob mcp` migrates nothing;
its protocol is written by hand in `server/apps/mcp/server.ts`.

```
bin/pitjob.cjs          what npm runs: checks Node, opens cli.ts
cli.ts                  commands, options, start up
server/apps/api/        the site: Express, routes (zod), the assistant
server/apps/jobhunter/  the searches, behind a small HTTP API
server/apps/mcp/        the same tools, for the person's AI app
server/apps/console/    the terminal: wizard, hunt, status, doctor
server/apps/shared/     who gets in, errors, the jobhunter keeper
server/core/            env, config, db, prompts, tools, scoring
server/core/models/     the only place with queries (Knex)
server/core/ai/         one file per AI; index.ts picks one
server/core/sources/    one file per job site; index.ts lists them
shared/                 types, constants and zod of both sides
migrations/NNNN-x.sql   run once each, in name order, on start
web/src/                app.tsx, pages/, hooks/use-*.ts, components/
web/src/i18n/locales/   every text of the UI
tests/                  node:test, with PostgreSQL
```

The jobhunter that `pitjob` starts logs to
`~/.config/pitjob/jobhunter.log`. `npm run dev:site` and
`npm run dev:jobhunter` run each app apart, one log at a time.

### Releasing

A line under the new number in [CHANGELOG.md](./CHANGELOG.md), then
`npm version <number> --no-git-tag-version` and a commit that is only
the number. `npm publish` runs typecheck, lint and the tests first, and
builds `dist/`; the package carries `bin`, `dist` and `migrations`.
Before you sell or host pitjob for other people, read the terms of each
job site: some of these feeds are for personal use only.

## License

[MIT](./LICENSE)
