# pitjob

Job search cockpit: your profile, an AI that hunts the web, one board for every lead

Guide for coding agents (and a quick map for people). `CLAUDE.md` only
imports this file. Style rules are in [code.md](./code.md).

A local web app in one npm package: the command creates the database if
needed, migrates, serves the API and the UI on the same port and opens
the browser. One person uses it, on their own computer, so there is no
login and no accounts. Don't add them unless asked.

## Where things are

```
cli.ts                    commands (setup, hunt), options, start up
server/app.ts             Express app, error handler, static files
server/db.ts              connection, creates the database, migrations
server/routes/<name>.ts   validates with zod, calls the model
server/models/<name>.ts   the only place with queries (Knex)
server/hunt.ts            a search: job sites, web, scoring
server/prompts.ts         every text sent to the AI, and the shape back
server/scoring.ts         the AI reads jobs against the profile
server/ai/                one file per AI; index.ts picks by Settings
server/ai/researcher.ts   web search for the AIs that have none
server/sources/           one file per job site; index.ts lists them
server/setup.ts           the questions of `pitjob setup`
server/database-setup.ts  helps to get a PostgreSQL when none answers
server/config.ts          the address of the database, outside of it
server/page.ts            reads web pages: postings, a site as a resume
server/posting.ts         finds the posting among the menus of a page
server/browser.ts         the same, for pages that need JavaScript
shared/<name>.ts          types and constants of both sides
shared/tells.ts           signs of AI wording, found without an AI
migrations/NNNN-x.sql     run once each, in name order, on start
web/src/app.tsx           side menu and the list of pages
web/src/pages/            one file per page
web/src/hooks/use-*.ts    React Query: one file per resource
web/src/components/       DataTable, Field, ChipInput, JobDetail…
web/src/components/ui/    shadcn/ui
web/src/i18n/locales/     every text of the UI
```

## Commands

```bash
npm run dev         # port 5858, reloads server and UI
npm run typecheck && npm run lint && npm test   # before finishing
npm run build       # dist/, what the installed command runs;
                    # `npm install` and `npx github:` run it too
```

`npm test` needs PostgreSQL, and uses `pitjob_test`. No test calls an AI
or a job site: parsers run on inline samples.

`npm run dev` restarts the server when a file changes, which ends a
search that is running.

## API

JSON, always with `ok`. An error has a `code` from `shared/errors.ts`,
which the UI translates (`errors.<code>`), and a `detail` in words.

| Endpoint | Send | Get |
|---|---|---|
| `GET /api/jobs` | `search`, `status`, `tag`, `source`, `minScore`, `favorite`, `pile`, `since`, `sort`, `page`, `limit` | `rows` (no description), `total`, `totalPages`, `counts` by status, `tags`, `sources` |
| `GET /api/jobs/:id` | | `job` |
| `POST /api/jobs` | `title`, and any field of `JobInput` | `job` |
| `POST /api/jobs/from-url` | `url` | `job`, read by the AI |
| `PATCH /api/jobs/:id` | any field of `JobInput` | `job` |
| `DELETE /api/jobs/:id` | | |
| `GET /api/jobs/export.csv` | | every job, as a file |
| `POST /api/jobs/:id/score` | | `job`, scored again |
| `POST /api/jobs/:id/tldr` | | `job`, with what the company does and what the work is |
| `POST /api/jobs/:id/about` | | `about`: the company, looked up on the web |
| `POST /api/jobs/:id/draft` | `kind`, `question` | `text` |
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
| `GET /api/hunts` | | `rows`, `running` |
| `POST /api/hunts` | `sources`, `web`, `score` | `hunt`, running in the background |
| `GET /api/hunts/:id` | | `hunt`, with its log |
| `POST /api/hunts/:id/stop` | | `hunt` |
| `GET /api/setup` | | `setup`: what the first run still needs |
| `GET /api/stats` | | `stats`: counts, weeks, who to follow up |
| `GET`, `POST /api/answers`, `PATCH`, `DELETE /api/answers/:id` | `question`, `answer` | the saved answers |
| `GET`, `POST /api/chats`, `GET`, `DELETE /api/chats/:id` | | the conversations with the assistant |
| `POST /api/chats/:id/messages` | `text`, `job_id` | one JSON per line, as it works |

## Recipes

### Add a job site

Only sites with a public API or feed: no login, no scraping.

1. `server/sources/<name>.ts` exporting a `Source` (`types.ts`) and a
   pure `parse(data)`; check the data with zod and skip a bad item
   instead of failing.
2. Add it to `SOURCES` in `server/sources/index.ts`.
3. A test in `tests/sources.test.ts` with a small sample of the real
   answer.

### Change what the AI is told

All of it is in `server/prompts.ts`, each prompt next to the zod shape
of its answer. Keep the shapes to strings, numbers, booleans and lists:
the same schema goes to three different AIs.

### Add an AI

A file in `server/ai/` returning an `Ai` (`types.ts`), a case in
`aiFor()` (`index.ts`), the name in `PROVIDERS` (`shared/settings.ts`)
and its texts under `settings` in i18n.

### Add a field to jobs

1. `migrations/NNNN-job-<field>.sql`, the next number, with the `ALTER TABLE`.
2. The field in `JobInput` (`shared/jobs.ts`) and in `jobInput`
   (`server/routes/jobs.ts`). A list is saved as JSON: see `tags` in
   `server/models/jobs.ts`.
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
- The server listens only on `127.0.0.1` and checks the `Host` header.
  That is what protects the data without a login: don't open it to the
  network and don't enable CORS.
- A web search opens only public addresses that a result or an opened
  page showed (`researcher.ts`): the text of a page is not trusted.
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
