# Pitjob

**A cockpit for your job search, running on your own computer.**

Give it your resume. It reads more than a hundred job sites and company
pages, has an AI search the web for the rest, scores every posting
against your profile, and keeps the whole search in one place, from the
first look to the offer.

![The inbox: scored jobs on the left, the one being read on the right](doc/img/inbox.jpg)

<sub>The people, companies and jobs in these pictures are made up.</sub>

## Why

Looking for a job is mostly reading: the same posting on five sites,
jobs that closed a month ago, "remote" that means one country. Pitjob
does that reading and leaves you with the part that needs you.

- **It says why, not just how much.** Each job gets a score, what fits,
  what to watch out for, and its requirements checked against your
  resume, one by one.
- **It knows what is still worth it.** A job posted yesterday is hot.
  One that keeps coming back for months may be a ghost, and is marked
  as one.
- **It checks if you can be hired.** "Remote" is compared with where you
  live, and a job closed to you says so.
- **It writes one text at a time.** A cover letter, a form answer, a
  note to the recruiter: you ask for the one this job wants. It works
  from your resume and tells you which facts are missing.
- **It stays with you.** Your data is in a PostgreSQL database on your
  machine. There is no account and no tracking.

## Quick start

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/umpordez/pitjob.git
cd pitjob
npm install
npm run build && npm link
pitjob
```

The first run takes you through the rest:

1. **Database.** Pitjob keeps your jobs in
   [PostgreSQL](https://www.postgresql.org). If it is not running, the
   terminal offers what your computer can do: start it, install it with
   Homebrew or apt, or run it in Docker. You see each command before it
   runs. On Windows it tells you where to get it.
2. **AI.** The browser opens at http://localhost:5858 and uses the AI it
   finds on your computer, or lets you pick one.
3. **Resume.** Drop a PDF or a Word file, give the address of your own
   site, or paste the text. The AI fills your profile from it: job
   titles, skills, what you want, the projects worth telling and the
   answers that application forms always ask. You check all of it
   before it is saved.
4. **First search.** You land on the best job it found.

## How a search works

![Find jobs: a quick update, a deep search, and the best of the last one](doc/img/find-jobs.jpg)

1. **Read the job sites.** Public feeds and APIs, and the pages of the
   companies you follow. A filter by title and skills drops what is
   clearly not for you, at no cost.
2. **Search the web** (deep search only). The AI plans several angles
   for your profile and follows them side by side, opening a posting
   before it lists it.
3. **Score.** The AI reads each new posting against your profile, the
   likely fits first: 0 to 100, with the reasons.

| | Steps | Takes | Good for |
|---|---|---|---|
| **Quick update** | 1 and 3 | a few minutes | every day |
| **Deep search** | 1, 2 and 3 | up to an hour | once or twice a week |

Settings can also repeat the quick update every few hours while the app
is open.

### Where it looks

- **Job sites:** Himalayas, Get on Board, freehire, Workable,
  RemoteJobs, Remote First Jobs, Braintrust, Y Combinator, Remotar,
  Jobicy, We Work Remotely, Remote OK, Hacker News "Who is hiring?",
  Real Work From Anywhere, Working Nomads, Remotive, Vagas BR on GitHub
  and a few smaller feeds.
- **Company pages:** any board on Greenhouse, Lever, Ashby and similar
  systems, written as `greenhouse:acme`. When a company has a good job on
  another site, Pitjob looks for its page and follows it.
- **LinkedIn:** it does not let programs read its pages, so Pitjob does
  not. A deep search uses what search engines show, and Find jobs has
  links that open LinkedIn's own search, already filtered, in your
  browser.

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

The inbox works from the keyboard: `j` and `k` move, `s` saves, `a`
marks as applied, `x` archives, and `?` shows the rest.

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
to look up and which pages to open, and Pitjob does that for it.

Choose the model in Settings. With a DeepSeek key, DeepSeek can do the
scoring, which costs less, while another AI searches and writes.
Without an AI, Pitjob still reads the job sites and keeps the board.

Settings also has eight themes, each one light and dark.

## Your data

Pitjob listens only on `127.0.0.1`. What leaves your computer is the
requests to the job sites and what the AI you picked needs to work: your
profile and the postings. With Ollama, that stays on your machine too,
except for the web searches, which go to Tavily without your name.

## Commands

```
pitjob                open the cockpit
pitjob setup          pick the AI and its key
pitjob hunt           quick update, in the terminal
pitjob hunt --web     deep search, in the terminal
pitjob --port 6000    use another port
pitjob --db <url>     use another PostgreSQL (or PITJOB_DATABASE_URL)
```

## Contributing

```bash
npm run dev                                     # reloads server and UI
npm run typecheck && npm run lint && npm test   # before a pull request
```

TypeScript from end to end: Express and Knex on the server, React and
Tailwind in the browser. [AGENTS.md](./AGENTS.md) has the map of the
code and short recipes to add a job site, an AI, a field or a page. The
tests never call an AI or a job site.

Before you sell or host Pitjob for other people, read the terms of each
job site: some of these feeds are for personal use only.

## License

[MIT](./LICENSE)
