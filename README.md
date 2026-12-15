# Jobpit

Job search cockpit: your profile, an AI that hunts the web, one board for every lead

A web app that runs on your computer, with the data in your PostgreSQL.
No login, no cloud: one command opens it in the browser.

## Run it

Needs Node 22.12+ and PostgreSQL running locally.

```bash
npm install
npm run dev     # http://localhost:5858, reloads as you edit
```

The first run creates the database `jobpit` and its tables.

It connects like `psql` does: your system user, on localhost. Another
login or server goes in `--db` or in an environment variable:

```bash
export JOBPIT_DATABASE_URL=postgres://user:password@localhost/jobpit
```

## Use it as a command

```bash
npm run build
npm link                  # once
jobpit          # from any folder: starts and opens the browser
```

| Option | |
|---|---|
| `--port 8080` | Another port |
| `--db <url>` | Another database |
| `--no-open` | Don't open the browser |

After changing the code, `npm run build` again.

To run it with `npx jobpit` on any machine, publish it:
`npm publish` builds and sends the code, never your data. The name has
to be free on npm; change `name` in `package.json` if it isn't.

## What was created

| Path | What it is |
|---|---|
| `cli.ts` | The command: options, database, server, browser |
| `server/` | API (Express): `routes/` check the data, `models/` query it |
| `web/` | The UI (React, Tailwind) |
| `shared/` | Types and statuses used by both |
| `migrations/` | The tables, in `.sql` files that run once each |
| `tests/` | API tests, on the database `jobpit_test` |

Languages: `en` (default).

It comes with one example, `items`: name, status, due date and notes,
with search and filters. [AGENTS.md](./AGENTS.md) shows how to turn it
into what you need.

## Make it yours

| I want to… | Go to |
|---|---|
| Rename items, add a field or a page | [AGENTS.md](./AGENTS.md#recipes) |
| Change the statuses | `shared/items.ts`, then `tsc` shows the rest |
| Change the texts | `web/src/i18n/locales/` |
| Change the colors | `web/src/index.css` |
| Add a language | `umpordez add <code>`; `umpordez add` lists them |
| Get template fixes | `umpordez update .`, files you edited are kept |

## Backup

```bash
pg_dump jobpit > backup.sql
```
