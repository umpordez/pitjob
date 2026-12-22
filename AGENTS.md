# pitjob

Job search cockpit: your profile, an AI that hunts the web, one board for every lead

Guide for coding agents (and a quick map for people). `CLAUDE.md` only
imports this file. Style rules are in [code.md](./code.md).

A local web app in one npm package: the command creates the database if
needed, migrates, serves the API and the UI on the same port, starts the app that
searches and opens the browser. One person uses it, on their own computer, so there is no
login and no accounts. Don't add them unless asked.

## Where things are

```
bin/pitjob.cjs                  what npm runs: checks Node, opens cli.ts
cli.ts                          commands, options, start up

server/apps/api/app.ts          the site: Express app, static files
server/apps/api/routes/<n>.ts   validates with zod, calls the model
server/apps/api/agent/          the assistant: its loop over the tools
server/apps/jobhunter/app.ts    the searches, behind a small HTTP API
server/apps/jobhunter/hunter.ts a search: job sites, web, scoring
server/apps/mcp/                the same tools, for the person's AI app
server/apps/console/            the terminal: wizard, hunt, status, doctor
server/apps/shared/http.ts      who gets in, errors, where they listen
server/apps/shared/keeper.ts    `pitjob` keeps a jobhunter up

server/core/env.ts              every environment variable
server/core/config.ts           what the first run saved, in ~/.config
server/core/db.ts               connection, migrations, locks
server/core/jobhunter.ts        how the apps talk to the jobhunter
server/core/models/<name>.ts    the only place with queries (Knex)
server/core/prompts.ts          every text sent to the AI, and its shape
server/core/tools.ts            what an AI can do: the assistant and MCP
server/core/scoring.ts          the AI reads jobs against the profile
server/core/companies.ts        who is behind a job: name, site, facts
server/core/practice.ts         the interview to practice in SayK
server/core/ai/                 one file per AI; index.ts picks one
server/core/ai/researcher.ts    web search for the AIs that have none
server/core/sources/            one file per job site; index.ts lists them
server/core/page.ts             reads web pages: postings, resumes
server/core/posting.ts          finds the posting among the menus
server/core/browser.ts          the same, for pages with JavaScript

shared/<name>.ts          types and constants of both sides
shared/tells.ts           signs of AI wording, found without an AI
shared/practice.ts        the practice pack that SayK imports, in zod
migrations/NNNN-x.sql     run once each, in name order, on start
web/src/app.tsx           side menu and the list of pages
web/src/pages/            one file per page
web/src/hooks/use-*.ts    React Query: one file per resource
web/src/components/       DataTable, Field, ChipInput, JobDetail…
web/src/components/ui/    shadcn/ui
web/src/i18n/locales/     every text of the UI
```

## The apps

```
browser ──> site (5858) ──HTTP──> jobhunter (5859) ──> job sites, AI
              └──────> PostgreSQL <──────┘
AI app ──stdio, or HTTP (5860)──> mcp ──┘
```

- **They only share `core/` and the database.** An app never imports
  from another one. To start or stop a search, the site asks over HTTP
  (`core/jobhunter.ts`); how it goes, it reads from `hunts`.
- **Each one is a process.** The site restarts, updates or breaks, and
  the search goes on. With the jobhunter off, all the rest works.
- `pitjob` runs the site and keeps a jobhunter up (`keeper.ts`). One
  that it started is replaced when its code is older, only between
  searches, and leaves two minutes after the site closes.
- `pitjob site` and `pitjob jobhunter` run each one alone, as in
  `misc/systemd/`. Those are for whoever started them to restart.
- A database has one jobhunter at a time (`takePlace` in `db.ts`).

Its API, only for the other apps: `GET /health`, `POST /hunts`,
`POST /hunts/:id/stop`, `POST /quit`.

- `pitjob mcp` is pitjob for the AI app the person already uses (Claude,
  ChatGPT, Cursor, Gemini): an MCP server with the tools of the
  assistant. The AI app runs the command and talks to it over stdio, so
  nothing but the protocol goes to its output; `--http` listens on 5860
  for the ones that connect to an address (`POST /mcp`, `GET /health`),
  and also checks `Origin`.
- It creates and migrates nothing, and is up whatever the state of the
  database: a tool that cannot work says why. It starts a jobhunter
  only when a search is asked for.
- The protocol is written by hand in `mcp/server.ts`, which only takes
  lists. Tools are in `core/tools.ts`; what the AI app is told when it
  connects and the ways to start it offers are in `core/prompts.ts`.

## Commands

```bash
npm run dev         # port 5858, reloads server and UI
npm run typecheck && npm run lint && npm test   # before finishing
npm run build       # dist/, what the installed command runs;
                    # `npm install` and `npx github:` run it too
```

`npm test` needs PostgreSQL, and uses `pitjob_test`. No test calls an AI
or a job site: parsers run on inline samples.

`npm run dev` restarts the site when a file changes. A search goes on
with the code it started with, and the next one uses the new code. To
see the log of each app apart: `npm run dev:site` and
`npm run dev:jobhunter`; this one does stop its search on a change. The
log of the jobhunter that `pitjob` starts is in
`~/.config/pitjob/jobhunter.log`.

## API

JSON, always with `ok`. An error has a `code` from `shared/errors.ts`,
which the UI translates (`errors.<code>`), and a `detail` in words.

| Endpoint | Send | Get |
|---|---|---|
| `GET /api/jobs` | `search`, `status`, `tag`, `source`, `minScore`, `favorite`, `pile`, `since`, `sort`, `page`, `limit` | `rows` (no description), `total`, `totalPages`, `counts` by status, `tags`, `sources` |
| `GET /api/jobs/:id` | | `job`, and its `history` |
| `POST /api/jobs` | `title`, and any field of `JobInput` | `job` |
| `POST /api/jobs/from-url` | `url` | `job`, read by the AI |
| `PATCH /api/jobs/:id` | any field of `JobInput` | `job` |
| `DELETE /api/jobs/:id` | | |
| `GET /api/jobs/export.csv` | | every job, as a file |
| `POST /api/jobs/:id/score` | | `job`, scored again |
| `POST /api/jobs/:id/tldr` | | `job`, with what the company does and what the work is |
| `POST /api/jobs/:id/about` | | `about`: the company the work is for, looked up on the web. It also sets `client` and `angles` of the job |
| `POST /api/jobs/:id/draft` | `kind`, `question` | `text`, the `points` it rests on, what is `missing` in the profile |
| `POST /api/jobs/:id/practice` | `refresh` | `practice`: the `pack` to practice the interview in SayK, made by the AI once and kept, and its `report` |
| `GET /api/jobs/:id/practice.sayk` | | the pack, as the file the phone opens |
| `POST /api/jobs/:id/practice/report` | `export`, the text of an export of SayK | `practice`, with the `report`: tries, best score and last time per question |
| `GET /api/profile` | | `profile` |
| `PATCH /api/profile` | any field of `ProfileInput` | `profile` |
| `POST /api/profile/from-url` | `url` | `site`: its `text`, or a `pdf` in base64 |
| `POST /api/profile/guess` | `resume` | `guess`: the whole profile, cases and form answers. Saves nothing |
| `POST /api/profile/review` | `resume` | `review`: one report per reviewer |
| `POST /api/profile/rewrite` | `resume`, `mode` | `text` |
| `GET /api/settings` | | `settings`, never the keys |
| `PATCH /api/settings` | any field, `anthropic_key`, `search_key`... | `settings` |
| `GET /api/settings/models` | `provider` | `models`, `fallback` |
| `POST /api/settings/connect` | `provider`, `key`, `custom_url` | `settings`; the key is saved only if it works |
| `GET /api/settings/sources` | | `sources`: what each site has brought |
| `GET /api/settings/boards` | `text`, a company or a link | `boards` found |
| `POST /api/settings/test` | | `answer` |
| `GET /api/hunts` | | `rows`, `running`, `up`: the jobhunter answers |
| `POST /api/hunts` | `sources`, `web`, `score` | `hunt`, running in the background |
| `GET /api/hunts/:id` | | `hunt`, with its log |
| `POST /api/hunts/:id/stop` | | `hunt` |
| `GET /api/mcp` | | `mcp`: the `tools` an AI app gets over MCP, the `port` of `pitjob mcp --http` and whether it is `up`. Not MCP itself |
| `GET /api/setup` | | `setup`: what the first run still needs |
| `GET /api/stats` | | `stats`: counts, weeks, who to follow up |
| `GET /api/history` | `group`, `limit` | `rows`, the newest first, each with the title of its job, and `total` |
| `POST /api/history` | `job_id`, `kind`, `url` | keeps a click that led out of the app; an opened posting is checked for being gone |
| `GET`, `POST /api/answers`, `PATCH`, `DELETE /api/answers/:id` | `question`, `answer` | the saved answers |
| `GET`, `POST /api/chats`, `GET`, `DELETE /api/chats/:id` | | the conversations with the assistant |
| `POST /api/chats/:id/messages` | `text`, `job_id` | one JSON per line, as it works. It goes on if the page closes |
| `GET /api/chats/:id/messages` | | the same lines, of the answer on its way |
| `POST /api/chats/:id/stop` | | |

## Recipes

### Add a job site

Only sites with a public API or feed: no login, no scraping.

1. `server/core/sources/<name>.ts` exporting a `Source` (`types.ts`) and a
   pure `parse(data)`; check the data with zod and skip a bad item
   instead of failing.
2. Add it to `SOURCES` in `server/core/sources/index.ts`.
3. A test in `tests/sources.test.ts` with a small sample of the real
   answer.

### Change what the AI is told

All of it is in `server/core/prompts.ts`, each prompt next to the zod shape
of its answer. Keep the shapes to strings, numbers, booleans and lists:
the same schema goes to three different AIs.

### Add a tool for the AIs

One entry in `makeTools` (`server/core/tools.ts`) and its texts under
`chat.did` (what the assistant did) and `mcp.tools` (what an AI app
can do, in Settings), in every language. The assistant and MCP both get it. Its
`about` is all an AI knows of it: what it does, when, what comes back
and what comes next. None that deletes, reads the settings or sends
anything to a company.

### Add an AI

A file in `server/core/ai/` returning an `Ai` (`types.ts`), a case in
`aiFor()` (`index.ts`), the name in `PROVIDERS` (`shared/settings.ts`)
and its texts under `settings` in i18n.

### Add a field to jobs

1. `migrations/NNNN-job-<field>.sql`, the next number, with the `ALTER TABLE`.
2. The field in `JobInput` (`shared/jobs.ts`) and in `jobInput`
   (`server/apps/api/routes/jobs.ts`). A list is saved as JSON: see `tags` in
   `server/core/models/jobs.ts`.
3. Where it shows: `web/src/components/job-detail.tsx`, and its label
   in every language.

### Add a language

1. Copy `web/src/i18n/locales/en.ts` and translate it. The type of `en`
   makes `tsc` point at what is missing; `tests/i18n.test.ts` checks the
   `{{blanks}}`.
2. List it in `shared/locales.ts` and `web/src/i18n/locales/index.ts`.

### Add a page

1. `web/src/pages/<name>.tsx`, with a default export.
2. A line in `PAGES` (`web/src/app.tsx`) and its name under `nav`, in
   every language.

## Rules

- It has to run on Node 22.12. Node 23 is not the same: `(?-i:x)` in a
  regex stopped the whole app there, so run the tests on 22 too.
- A migration that already ran never changes. Add another.
- The apps listen only on `127.0.0.1` and check the `Host` header.
  That is what protects the data without a login: don't open it to the
  network and don't enable CORS.
- A web search opens only public addresses that a result or an opened
  page showed (`researcher.ts`): the text of a page is not trusted.
- No page is read from this computer or its network, also when a public
  address redirects there: every read goes through `get` in `page.ts`.
- A new environment variable goes in `core/env.ts` and `.env.sample`.
- API keys stay in the server: `SettingsModel.show()` is the only way
  settings go out.
- The AI never gets the person's name in a web search: see the end of
  `searchPrompt`.
- Terminal messages are in English; everything in the UI goes through
  `t()`, in every language: `en` (default), `pt-BR`, `es`. The server
  sends codes, not sentences, for what the app writes (`heat_why`, the
  steps of the assistant). Postings stay in the language they came in;
  what the AI writes about them comes in the language of the app.
- Nothing here is about one person or one country: who is looking, from
  where and for what comes from the profile, in the database.
- What the UI imports goes in `devDependencies`: Vite bundles it. Only
  what `cli.ts` and `server/` import goes in `dependencies`.
- New code follows the five structure rules of
  [code.md](./code.md#structure). `server/` and `web/` never import
  each other, not even a type: what both need goes in `shared/`.

## Commits

The first line is short and lowercase: the area, a colon, what changed.
Then a blank line, and a body in plain sentences that tells it well:
what was wrong or wanted, what changed, what was left out. The story
goes in the body, never in a longer first line. A release is only its
number (`0.8.0`).

```
work: the history line and the rematch live with the work

The app, the chat and the mcp each wrote the history line and asked
for the rematch in their own way, and they had started to differ.
Both are now in core/work.ts, which the three call. What each one
answers to the person did not change.
```
