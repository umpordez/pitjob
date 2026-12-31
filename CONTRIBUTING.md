# Contributing

Thanks for helping. Fixes, new job sites, translations and bug reports
are all welcome, in English or Portuguese.

## Report a bug

[Open an issue](https://github.com/umpordez/pitjob/issues) with what you
did, what you expected and what `npx pitjob doctor` says. Take your
resume, your keys and your name out of anything you paste.

## Run it

You need Node.js 22.12 or newer and PostgreSQL.

```bash
git clone https://github.com/umpordez/pitjob.git
cd pitjob
./install.sh
./dev.sh
```

It opens at http://localhost:5858 and reloads as you save. Turn on dev
mode in Settings to see every request and every prompt in Audit.

## Good places to start

| You want to | Read |
|---|---|
| Add a job site | [Add a job site](./AGENTS.md#add-a-job-site) |
| Add a system companies hire on | [Add a company board](./AGENTS.md#add-a-company-board) |
| Add an AI | [Add an AI](./AGENTS.md#add-an-ai) |
| Improve what the AI is told | [Change what the AI is told](./AGENTS.md#change-what-the-ai-is-told) |
| Translate the app | [Add a language](./AGENTS.md#add-a-language) |

For something bigger, open an issue first, so nobody works for nothing.

pitjob is for one person on their own computer. Accounts, scraping and
sites that need a login are out.

## Send it

1. Make a branch, and keep the pull request about one thing.
2. Follow the [code standards](./CODE_STANDARDS.md). The folders are in
   the [README](./README.md#how-it-is-made).
3. Add a test. No test calls a real site or an AI: use a small sample of
   the answer.
4. Run `npm run check`: types, lint and tests. It uses a database of its
   own, `pitjob_test`.
5. Name the commit by the area, a colon and what changed:
   `jobs: JobLeads is a paid site`.

By contributing you agree that your code is under the
[MIT license](./LICENSE).
