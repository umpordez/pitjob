# Code standards

## Style

- 4 spaces, semicolons, LF, single quotes, no trailing commas.
- 80 columns (100 in JSX). Break long conditions before the operator:

```ts
if (
    role !== 'owner'
    && role !== 'manager'
) {
    return;
}
```

- **Always braces** on `if`, `else`, `for` and `while`.
- **Less code.** Reuse what exists before writing a new helper. Add an
  abstraction when there is a second use, not before.
- **Comments say why**, not what. No commented-out code.

## Structure

Five rules about where code lives and what it says. They are the
direction for new code and for code you are changing anyway: nothing
is moved, renamed or stripped only to fit them.

1. **One folder per feature.** What belongs to a feature lives
   together, so a person or an agent changing it reads one place.
   Here a feature crosses the two sides, so today it is one name in
   each layer: `shared/<name>.ts`, `server/core/models/<name>.ts`,
   `server/apps/api/routes/<name>.ts`, `web/src/hooks/use-<name>.ts`,
   `web/src/pages/<name>.tsx`. What comes in many of a kind already
   has a folder with one file each: `server/core/sources/` (a job
   site), `server/core/ai/` (an AI), `server/apps/<app>/` (a process).
   On one side, a new feature with parts of its own gets a folder:
   `web/src/<feature>/` for its page, hook and components,
   `server/core/<feature>/` for its logic.
2. **Imports have borders, and a tool keeps them.** The borders that
   hold today: an app in `server/apps/` never imports another app,
   only `core/` and `apps/shared/`; `core/` never imports an app;
   only `core/models/` has queries. Lint does not check them here
   yet; the template's `no-restricted-imports` covers the sides (rule
   4), and the apps are the next entry to write. Until then a new
   border is written here and in `AGENTS.md`.
3. **The code says what it does.** A name, a smaller function or a
   type comes before a comment. What is left to write is the why the
   code cannot say: a limit of a library, an order that matters, a
   decision. That comment stays, as the Style rule says.
4. **Sides never import each other, not even a type.** The sides are
   `server/` (with `cli.ts`) and `web/`. What both need lives in
   `shared/`, which imports neither: only its own files and zod.
5. **A file's name carries its constraints.** When a file lives under
   rules the rest of the code does not, its name or its folder says
   so before the file is opened. The next file that needs a name of
   its own gets it, and a row here.

| Name or folder | What it tells |
|---|---|
| `shared/` | imported by both sides, imports neither: types, constants, zod |
| `server/core/models/` | the only place with queries |
| `server/core/sources/<site>.ts` | one job site; `index.ts` lists them |
| `server/core/ai/<name>.ts` | one AI; `index.ts` picks one |
| `server/apps/<app>/` | one process: imports no other app |
| `migrations/NNNN-x.sql` | ran somewhere already: never edited, only added |
| `tests/*.test.ts` | runs in `node:test`, never ships |
| `web/src/hooks/use-*.ts` | React Query, one file per resource |
| `web/src/components/ui/` | shadcn/ui as it came |
| `web/src/i18n/locales/` | texts only; the default language defines the keys |

## Names

| What | How | Example |
|---|---|---|
| Files | kebab-case | `fetch-api.ts`, `use-user.tsx` |
| Migrations | number first | `0002-companies.sql` |
| Database columns | snake_case | `utc_created_on` |
| Variables and functions | camelCase | `accountRole` |

## TypeScript

- Strict. No `any`: use `unknown` and narrow it.
- `interface` for objects; explicit return types on exported functions.
- Import with the alias, never `../../`.
- Data from outside goes through zod before use.

## Errors

Never ignore one. Log it, or don't catch it:

```ts
// bad
try { await remove(key); } catch {}

// good
try {
    await remove(key);
} catch (err) {
    logger.error('{files} remove failed', err);
}
```

There is no `logger` here: use `console.error('[area] what failed', err)`.

## Languages

Code, comments and logs in English. Everything a person reads goes
through `t()` and exists in every file of `i18n/locales/`.

## Database

- Never edit a migration that already ran: add another file.
- Every table: `id` (UUID), `utc_created_on`, `utc_updated_on`.
- Values always as parameters, never glued into the SQL.
