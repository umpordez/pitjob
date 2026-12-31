# pitjob

A job search that runs on your own computer. It reads the job sites,
an AI scores each job against your resume, and the code checks what
it said.

Rules for coding agents. `CLAUDE.md` only imports this file. What
pitjob is, how it is made, the map of the folders and how to run and
release it are in [README.md](./README.md): read "Working on the code"
there first. One person uses it, on their own computer, so there is no
login and no accounts. Don't add them unless asked.

## Commands

`server/` and `ui/web/` each have a `package.json` with what they use.
The one in the root has no dependencies: it is what npm publishes, and
its commands call the other two. `./install.sh` installs both and
`./dev.sh` starts everything. The rest runs in the root:

```bash
npm run dev         # port 5858, reloads server and UI
npm run check       # before finishing: types, lint and tests, of both
npm run build       # server/dist/, what the installed command runs
```

`npm test` needs PostgreSQL, and uses `pitjob_test`. No test calls an AI
or a job site: parsers run on inline samples. `npm run dev` restarts
both apps on a change, and that stops a search: to keep one going, run
`npm run dev:site` and `npm run dev:jobhunter` apart.

## Code

- 4 spaces, semicolons, LF, single quotes, no trailing commas. 80
  columns (100 in JSX); break a long condition before the operator.
- Always braces on `if`, `else`, `for` and `while`.
- Less code: reuse what exists before writing a helper, and add an
  abstraction at the second use, not before.
- Strict TypeScript, no `any`: `unknown`, then narrow. `interface` for
  objects, explicit return types on exported functions. Import with
  the alias, never `../../`. Data from outside goes through zod.
- No `!`: narrow the value, give it a default, or take the one row a
  query must return with `first()` (`core/util.ts`), which throws. An
  item read by index may be missing, and `tsc` says so. A promise is
  awaited, caught or marked `void`; lint refuses the rest.
- No em dash or en dash anywhere, and no hyphen joining two parts of
  a sentence: a comma, a colon or a new sentence. Lint refuses the two
  characters (`local/no-dashes`); a regex or a test that needs one
  writes `\u2014` or `\u2013`.
- Never ignore an error: log it with
  `console.error('[area] what failed', err)`, or don't catch it.
- Files in kebab-case, database columns in snake_case, variables and
  functions in camelCase.
- Every table has `id` (UUID), `utc_created_on`, `utc_updated_on`.
  Values go as parameters, never glued into the SQL.
- A feature is one name in each layer: `server/shared/<name>.ts`,
  `server/core/models/<name>.ts`, `server/apps/api/routes/<name>.ts`,
  `ui/web/src/hooks/use-<name>.ts`, `ui/web/src/pages/<name>.tsx`. A new one
  with parts of its own gets a folder: `ui/web/src/<feature>/`,
  `server/core/<feature>/`.
- A name or a folder carries a file's constraints:
  `ui/web/src/components/ui/` is shadcn/ui as it came,
  `ui/web/src/i18n/locales/` has texts only and the default language
  defines the keys, `server/tests/*.test.ts` runs in `node:test` and never
  ships.

## API

JSON, always with `ok`. An error has a `code` from `server/shared/errors.ts`,
which the UI translates (`errors.<code>`), and a `detail` in words.

| Endpoint | Send | Get |
|---|---|---|
| `GET /api/jobs` | `search`, `status`, `tag`, `source`, `minScore`, `favorite` (with no `status`, not the rejected or archived), `pile`, `since`, `posting` (`open` or `closed`), `sort`, `page`, `limit` | `rows` (no description), `total`, `totalPages`, `counts` by status, `tags`, `sources` |
| `GET /api/jobs/:id` | | `job`, and its `history`, the `original` it is a duplicate of, or the ones of the `same` employer it may be |
| `POST /api/jobs` | `title`, and any field of `JobInput` | `job` |
| `POST /api/jobs/from-url` | `url` | `job`, read by the AI |
| `GET /api/jobs/:id/interview` | | `interview`: the `steps` of the company, from Hiring Without Whiteboards, or `null` |
| `PATCH /api/jobs/:id` | any field of `JobInput` | `job`, and the ids of its `versions`: other postings of the same job, which leave the inbox once it is applied to |
| `DELETE /api/jobs/:id` | | |
| `GET /api/jobs/export.csv` | | every job, as a file |
| `POST /api/jobs/:id/duplicate` | `of`, the id of the original | `job`, archived and tied to the original. It does not count as an application. Any other status undoes it |
| `POST /api/jobs/:id/closed` | `closed` | `job`, marked by hand as closed or open, and kept in its history. A search does not open it again, only a new posting of it |
| `POST /api/jobs/:id/score` | | `job`, scored again |
| `POST /api/jobs/:id/tldr` | | `job`, with what the company does and what the work is |
| `POST /api/jobs/:id/about` | | `about`: the company the work is for, looked up on the web. It also sets `client` and `angles` of the job |
| `POST /api/jobs/:id/draft` | `kind`, `question` | `text`, the `points` it rests on, what is `missing` in the profile |
| `POST /api/jobs/:id/practice` | `refresh` | `practice`: the `pack` to practice the interview in SayK, made by the AI once and kept, and its `report` |
| `GET /api/jobs/:id/practice.json` | | the pack, as the file the phone opens |
| `POST /api/jobs/:id/practice/report` | `export`, the text of an export of SayK | `practice`, with the `report`: tries, best score and last time per question |
| `POST /api/practice/set` | `want`, `text`, `job_id`, `parts` | `set`: questions, words, phrases, sprint lines, mistakes and sounds to train in SayK, made by the AI. Saves nothing |
| `POST /api/practice/request` | the same | `text`: a request to paste in any assistant, whose answer SayK imports. Calls no AI |
| `POST /api/replies/read` | `text`, what a company wrote back | `reply`, read by the AI, the `matches` among the jobs and the `best` one. Saves nothing |
| `POST /api/replies` | `kind`, `summary`, `message`, dates, and `job_id`, or the `title` and `company` of a job that is not here | `job`, moved, with the reply in its history, and after a rejection the `next` ones to apply to |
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
| `GET /api/settings/agencies` | | `agencies` that post in bulk, whose jobs lose points, and which are `kept` out of that |
| `GET /api/settings/boards` | `text`, a company or a link | `boards` found |
| `POST /api/settings/test` | | `answer` |
| `GET /api/hunts` | | `rows`, `running`, `up`: the jobhunter answers |
| `POST /api/hunts` | `sources`, `web`, `score` | `hunt`, running in the background |
| `GET /api/hunts/:id` | | `hunt`, with its log |
| `POST /api/hunts/:id/stop` | | `hunt` |
| `GET /api/mcp` | | `mcp`: the `command` and `args` an AI app runs, with the paths of this computer and the `--db` of the site, the `tools` it gets over MCP, the `port` of `pitjob mcp --http` and whether it is `up`. Not MCP itself |
| `GET /api/setup` | | `setup`: what the first run still needs |
| `GET /api/stats` | | `stats`: counts and weeks |
| `GET /api/history` | `group`, `limit` | `rows`, the newest first, each with the title of its job, and `total` |
| `POST /api/history` | `job_id`, `kind`, `url` | keeps a click that led out of the app; an opened posting is checked for being gone |
| `GET /api/audit` | `kind` (`request` or `ai`), `search`, `limit` | `rows`, the newest first, and `total`: what went out to the sites and to the AIs. Only in dev mode, as the two below |
| `GET /api/audit/:id` | | `entry`, with the whole `request` and `response` |
| `DELETE /api/audit` | | |
| `GET`, `POST /api/answers`, `PATCH`, `DELETE /api/answers/:id` | `question`, `answer` | the saved answers |
| `GET`, `POST /api/chats`, `GET`, `DELETE /api/chats/:id` | | the conversations with the assistant |
| `POST /api/chats/:id/messages` | `text`, `job_id` | one JSON per line, as it works. It goes on if the page closes |
| `GET /api/chats/:id/messages` | | the same lines, of the answer on its way |
| `POST /api/chats/:id/stop` | | |

## Recipes

### Add a job site

Only sites with a public API or feed: no login, no scraping.

1. `server/core/job-sources/sites/<name>.ts` exporting a `Source`
   (`../types.ts`) and a pure `parse(data)`; check the data with zod
   and skip a bad item instead of failing.
2. Add it to `SOURCES` in `server/core/job-sources/sites/index.ts`.
3. A test in `server/tests/sources.test.ts` with a small sample of the real
   answer.

### Change what the AI is told

All of it is in `server/core/prompts/`. The words are in `texts/`, one
`.txt` for each thing the AI is asked, read again at every question: a
change needs no restart and no build. What goes with each one is in the
`.ts` of its name: the zod shape of its answer, the values, if it
searches the web. In a text:

- `{{name}}` is a value, and one that is missing is an error.
- `{{#name}}...{{/name}}` stays only when there is a value, and
  `{{^name}}...{{/name}}` only when there is none.
- `{{shared/ai-wording}}` is the text of another file.

A new prompt is a text, a file that returns the whole question, a line
in `index.ts` and one in `server/tests/prompts.test.ts`. Keep the shapes to
strings, numbers, booleans and lists: the same schema goes to three
different AIs.

### Add a tool for the AIs

One entry in `makeTools` (`server/core/tools.ts`) and its texts under
`chat.did` (what the assistant did) and `mcp.tools` (what an AI app
can do, in Settings), in every language. The assistant and MCP both get it. Its
`about` is all an AI knows of it: what it does, when, what comes back
and what comes next. None that deletes, reads the settings or sends
anything to a company.

### Add an AI

A class in `server/core/ai/engines/` that extends `AiEngine`
(`engine.ts`), or `ChatEngine` when it speaks the API of OpenAI, a line
in `engines/index.ts`, the name in `PROVIDERS`, and in `KEYED` when it
takes a key (`server/shared/settings.ts`), and its texts under
`settings` in i18n. It asks inside `logged()`, which writes the model
and the tokens to the console.

### Add a field to jobs

1. `server/migrations/NNNN-job-<field>.sql`, the next number, with the
   `ALTER TABLE`.
2. The field in `JobInput` (`server/shared/jobs.ts`) and in `jobInput`
   (`server/apps/api/routes/jobs.ts`). A list is saved as JSON: see `tags` in
   `server/core/models/jobs.ts`.
3. Where it shows: `ui/web/src/components/job-detail.tsx`, and its label
   in every language.

### Add a language

1. Copy `ui/web/src/i18n/locales/en.ts` and translate it. The type of `en`
   makes `tsc` point at what is missing; `server/tests/i18n.test.ts` checks the
   `{{blanks}}`.
2. List it in `server/shared/locales.ts` and `ui/web/src/i18n/locales/index.ts`.

### Add a page

1. `ui/web/src/pages/<name>.tsx`, with a default export.
2. A line in `PAGES` (`ui/web/src/app.tsx`) and its name under `nav`, in
   every language.

## Rules

- It has to run on Node 22.12. Node 23 is not the same: `(?-i:x)` in a
  regex stopped the whole app there, so run the tests on 22 too.
- A migration that already ran never changes. Add another.
- The apps listen only on `127.0.0.1` and check the `Host` and the
  `Origin` of every request, and take a body only as JSON (`makeApp`
  in `apps/shared/http.ts`). That is what protects the data without a
  login: don't open it to the network, don't enable CORS, and don't
  add a route outside `makeApp`.
- `makeApp` logs one line per request (`apps/shared/request-log.ts`):
  never a body, a header or a key, and for `mcp` and `tunnel` only the
  path, since the query of `/authorize` is private.
- Only `pitjob tunnel` is reached from outside. There every call to
  `/mcp` needs a token (`apps/mcp/door.ts`), also when the `Host` says
  localhost: a tunnel can send any `Host`. With `--via openai` nothing
  listens, and OpenAI says who gets in.
- Every request to a site goes through `request` (`core/web/request.ts`),
  which logs it under the name of who is asked (`askingAs`). In dev mode
  it is also kept in `audit`, as the prompts are. What has a key gives
  the `clean` that takes it out of the text: `AiEngine.clean` for an AI,
  the third argument of `request` for the rest. Each one is one event,
  written when it ends, named in `shared/audit.ts` (`JobScore`) and kept
  as `JobScoreSucceeded` or `JobScoreFailed`.
- The pages run no script written in the HTML: the policy in
  `servePages` (`apps/api/app.ts`) refuses it. A script is a file.
- A web search opens only public addresses that a result or an opened
  page showed (`ai/web-search/researcher.ts`): the text of a page is
  not trusted.
- No page is read from this computer or its network, also when a public
  address redirects there or a public name resolves there: every read
  goes through `get` in `core/web/page.ts`.
- Text from outside (a posting, a page, the result of a tool) goes into
  a prompt through `sealed` (`core/prompts/parts.ts`), so it cannot
  close the tag it is in.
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
- What the UI imports goes in `ui/web/package.json`: Vite bundles it.
  What the server imports goes in `server/package.json`, and the build
  puts it inside `dist/cli.js`. The root gets no dependencies. A package
  that reads its own files from disk does not survive that: run the
  built one. `vite` is in both, and has to be the same version:
  `npm run dev` serves the UI with it.
- `server/` and `ui/web/` never import each other, not even a type.
  The exception is `server/shared/`, for what both need: it imports
  only its own files and zod, and the UI reads it as `@shared/`. Lint
  checks it.
- An app in `server/apps/` never imports another app, only `core/` and
  `apps/shared/`; `core/` never imports an app; only `core/models/`
  has queries. Lint does not check these borders yet.
- `core/ai/`, `core/job-sources/` and `core/prompts/` are used from
  outside only through their `index.ts`. Lint checks it; tests may
  open any file.
- No comments in code. Lint refuses them. What a line cannot say goes
  in a name or in the commit body.
- Markdown is `README.md`, `CHANGELOG.md`, `ROADMAP.md`, `STORE.md`,
  `AGENTS.md`, `CLAUDE.md`. Never create another, and never write
  documentation unless the owner asks: say it in the reply or the
  commit.

## Commits

The first line is short and lowercase: the area, a colon, what changed.
Most commits are only that line. A body is for the reason, when the diff
does not show it: one to three short lines. It never retells the diff,
the tests or what was left alone.
A release is only its number (`0.8.0`), after its entry in
`CHANGELOG.md`.

```
jobs: JobLeads is a paid site

It charges to show where to apply, and freehire.me links to it.
```
