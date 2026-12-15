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
