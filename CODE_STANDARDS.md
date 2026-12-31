# Code standards

One idea is behind all of these: whoever opens a file for the first
time understands it from top to bottom. Less code, fewer branches,
clear names.

## The shape

**A contract for each kind of thing.** When there are several of the
same kind, they extend one abstract class. The base does what is common,
and each one says only what is its own. The base is the
`base-*.ts` of the folder.

| To add | Extend | It says |
|---|---|---|
| A job site | `JobSite`, or `RssSite` for a feed | `pageUrls`, `parse` |
| A company board | `CompanyBoard`, or `BoardWithPages` | `listUrl`, `parse` |
| An AI | `AiEngine`, or `ChatEngine` | `answer`, `search`, `models` |
| A web search | `SearchApi` | `bodyFor`, `parse` |

A whole job site is this:

```ts
export class RemoteOk extends JobSite {
    readonly id = 'remoteok';
    readonly label = 'Remote OK';
    readonly url = 'https://remoteok.com';

    protected pageUrls(): string[] {
        return ['https://remoteok.com/api'];
    }

    parse(data: unknown): FoundJob[] {
        return valid(job, data).map(found => ({ ... }));
    }
}
```

**No function declared inside another.** The ones that share variables
are methods of a class, and the variables are its fields. The ones that
share nothing are functions of the file. A short callback stays where it
is used, and so does a handler in a React component.

```ts
// no
async function research(question) {
    const found = [];
    async function search(query) { found.push(...); }
    async function open(url) { found.push(...); }
    ...
}

// yes
class Researcher {
    private readonly findings: Findings;

    async run() { ... }
    private async search(query) { ... }
    private async open(url) { ... }
}
```

**A name says what it is, alone.** Whoever reads `this.maxJobs` in a class
far from the base knows what it is: not `most`, `wait` or `kept`, but
`maxJobs`, `pauseBetweenPages` and `slowCalls`. A limit starts with
`MAX_` or `MIN_` and says of what: `MAX_NOTE_CHARS`, not `SHORT`.

**Each `if` has to earn its place.** Before writing one, see if it can
be a default in the base class, a value in a table, or an empty list.
Never ask from outside what the thing itself knows: each integration
gives its own name, its own key and its own text without the key.

**No clever regex.** Words to look for in a text are a list in
`core/parser/words/`, found with `Phrases` (`phrases.ts`), and the
small text functions are in `clean.ts`, both in `shared/parser/`. A
regex is for the shape of something, as a tag or an amount.

**Less code.** Reuse what exists before writing a helper, and add an
abstraction at the second use, not before. A class with one method and
no state is a function.

## TypeScript

- Strict, no `any`: `unknown`, then narrow. `interface` for objects,
  explicit return types on exported functions.
- Data from outside goes through zod.
- No `!`: narrow the value, give it a default, or take the one row a
  query must return with `first()` (`core/util.ts`), which throws. An
  item read by index may be missing, and `tsc` says so.
- A promise is awaited, caught or marked `void`.
- Never ignore an error: log it with
  `console.error('[area] what failed', err)`, or don't catch it.

## Imports

Same folder or one level up inside the same part: `./` and `../`.
Anything farther uses an alias, never `../../`:

| Alias | Is | In |
|---|---|---|
| `#core/`, `#apps/` | the folders of `server/` | the server |
| `#shared/` | `shared/` | the server |
| `@/` | `ui/web/src/` | the UI |
| `@shared/` | `shared/` | the UI |

## Names and files

- Files in kebab-case, classes and components in PascalCase, variables
  and functions in camelCase, database columns in snake_case.
- A feature is one name in each layer: `shared/<name>.ts`,
  `server/core/models/<name>.ts`, `server/apps/api/routes/<name>.ts`,
  `ui/web/src/hooks/use-<name>.ts`, `ui/web/src/pages/<name>.tsx`. A new
  one with parts of its own gets a folder: `ui/web/src/<feature>/`,
  `server/core/<feature>/`.
- A name or a folder carries a file's constraints:
  `ui/web/src/components/ui/` is shadcn/ui as it came,
  `ui/web/src/i18n/locales/` has texts only and the default language
  defines the keys, `server/tests/*.test.ts` runs in `node:test` and
  never ships.

## Database

- Every table has `id` (UUID), `utc_created_on`, `utc_updated_on`.
- Values go as parameters, never glued into the SQL.
- Only `core/models/` has queries. A migration that already ran never
  changes: add another.

## Format

- 4 spaces, semicolons, LF, single quotes, no trailing commas. 80
  columns (100 in JSX); break a long condition before the operator.
- Always braces on `if`, `else`, `for` and `while`.
- No comments in code. What a line cannot say goes in a name or in the
  commit.
- No em dash or en dash anywhere, and no hyphen joining two parts of a
  sentence: a comma, a colon or a new sentence. A regex or a test that
  needs one writes `\u2014` or `\u2013`.

`npm run check` refuses most of what breaks these.
