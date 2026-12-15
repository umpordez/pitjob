# Jobpit

A cockpit for a job search, on your own computer. You give it your
resume and what you are looking for; it reads the job sites, has an AI
search the web, scores every posting against your profile, and keeps
all of it on one board.

```bash
nvm use            # Node 26
npm install
npm run build && npm link
jobpit             # asks which AI to use, opens http://localhost:5858
```

The data lives in a PostgreSQL database named `jobpit` on localhost,
created on the first run. Nothing leaves the computer except what goes
to the job sites and to the AI you picked.

## What is in it

| Page | For |
|---|---|
| Jobs | Every posting, best fit first. Filters, tags, notes, the AI's verdict, and drafts: cover letter, form answers, a message to the recruiter, the resume reworked for that job |
| Pipeline | Saved, applied, interview, offer, rejected: drag a card to move it |
| Hunt | Start a search, watch it work, see what each site gave |
| Profile | Your resume and what a good job looks like. The AI reads all of it |
| Resume | Three reviewers (recruiter, hiring engineer, editor) and rewrites that take out what reads as written by an AI |
| Settings | Which AI, its key, which sites, which career pages to watch |

## The AI

| Choice | Needs | Searches the web |
|---|---|---|
| Claude Code | the `claude` command, signed in | yes |
| Claude API | a key, or `ANTHROPIC_API_KEY` | yes |
| ChatGPT | a key, or `OPENAI_API_KEY` | no |
| Gemini | a key, or `GEMINI_API_KEY` | no |
| DeepSeek | a key, or `DEEPSEEK_API_KEY` | no |
| Another one | the address of an OpenAI-style API (OpenRouter, Groq, Ollama) | no |

The model is picked in Settings, from the list the provider gives.

`jobpit setup` asks again. With Claude and a DeepSeek key, scoring can go
to DeepSeek, which costs less, while Claude searches and writes.

Without an AI the app still reads the job sites and keeps the board; it
only has no scores, no web search and no drafts.

## A search

1. **Job sites**: public feeds and APIs (Himalayas, Jobicy, We Work
   Remotely, Remote OK, Hacker News "Who is hiring?", Working Nomads,
   Remotive, Real Work From Anywhere, Vagas BR on GitHub) and the career
   pages listed in Settings (`greenhouse:acme`, `lever:acme`,
   `ashby:acme`). No login, no scraping. A cheap filter by title and
   skills drops what is clearly not for you.
2. **Web**: the AI plans eight angles for your profile and runs them side
   by side, opening each posting before it lists it.
3. **Score**: the AI reads each new posting against your profile: 0 to
   100, go / maybe / no, why, and tags. Up to 240 per search, the most
   likely fits first; the rest waits for the next one.

`jobpit hunt` runs the same search in the terminal (`--web` adds step 2),
and Settings can repeat steps 1 and 3 every few hours while the app is
open.

## Commands

```
jobpit                open the cockpit
jobpit setup          pick the AI and its key
jobpit hunt [--web]   search now, without the browser
jobpit --port 6000    another port
jobpit --db <url>     another PostgreSQL (or JOBPIT_DATABASE_URL)
```

## Working on it

```bash
npm run dev          # port 5858, reloads server and UI
npm run typecheck && npm run lint && npm test
```

[AGENTS.md](./AGENTS.md) has the map of the code and how to add a job
site, a page or a field. Made with
[umpordez](https://github.com/umpordez/cli) (`--preset local-web`).
