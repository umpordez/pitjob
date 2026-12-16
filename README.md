# pitjob

**Find a job without reading 500 postings a day.**

You give it your resume. It reads around 120 job sites and company pages,
an AI gives each job a score and says why, and you keep track of
everything in one place. It runs on your own computer: no account, no
tracking.

![The inbox: scored jobs on the left, the one being read on the right](doc/img/inbox.jpg)

<sub>The people, companies and jobs in these pictures are made up.</sub>

## How to use

You need [Node.js](https://nodejs.org) 22.12 or newer. Then, in the
terminal:

```bash
npx pitjob
```

That is it. The first time, it walks you through the setup:

1. **Database.** Your jobs are saved in PostgreSQL. If you don't have
   it, the terminal helps you: it can start it, install it (Homebrew or
   apt) or run it in Docker. It shows you the command before running it.
   On Windows it tells you where to download it.
2. **AI.** Your browser opens at http://localhost:5858. If you have
   Claude Code, or a key like `ANTHROPIC_API_KEY`, it finds it on its
   own. If not, you pick one. You can also go without an AI, just with no
   scores.
3. **Resume.** Drop a PDF or Word file, type the address of your site, or
   paste the text. The AI fills your profile, you check it and fix what
   is wrong.
4. **First search.** About ten minutes. When it ends you are on the best
   job it found. You don't have to wait: "See the jobs now" is right
   there.

Next time, run the same command and it opens where you left off.

### Every day

1. **Find jobs**, then **Quick update**. It brings only what is new.
2. Open the **Inbox** and start with "Good fit". Read why it fits and
   what to watch out for. `j` and `k` move, `s` saves, `x` archives, `?`
   shows the other keys.
3. Going to apply? The **Apply** tab of the job writes the cover letter,
   or the answer to a question of the form, from your resume. Read it
   before you send it.
4. Press `a` when you applied. From there it lives in **Applications**,
   which also tells you who to follow up with.

### If something goes wrong

| It says | Do this |
|---|---|
| PostgreSQL is not answering | Run it in a terminal, not from a script, and pick one of the options |
| Port 5858 is in use | It is probably already open. If not, use `--port 6000` |
| pitjob does not know you yet | Open it once and give it your resume, then `hunt` works |
| A job site failed | Nothing to do: the others go on, and it tries again next time |

## What it does for you

- **It says why, not just a number.** What fits, what to watch out for,
  and each requirement checked against your resume.
- **It knows what is still worth it.** A job from yesterday is hot. One
  that keeps coming back for months may be a ghost, and it says so.
- **It checks if they can hire you.** "Remote" many times means one
  country. If you can't be hired from where you live, it tells you.
- **It writes one text at a time**, the one this job asks for, and tells
  you which facts are missing.

## How a search works

![Find jobs: a quick update, a deep search, and the best of the last one](doc/img/find-jobs.jpg)

1. **Read the job sites** and the pages of the companies you follow. What
   is clearly not for you is dropped here, for free.
2. **Search the web.** Only in the deep search. The AI looks for jobs
   that are not on those sites, and opens each one before adding it.
3. **Score.** The AI reads the new jobs against your profile and gives
   them 0 to 100. Between two that fit the same, the one straight from
   the company goes before a staffing firm, and the one that says what it
   pays before the one that does not.

| | Steps | Takes | When |
|---|---|---|---|
| **Quick update** | 1 and 3 | a few minutes, the first one about ten | every day |
| **Deep search** | 1, 2 and 3 | up to an hour | once or twice a week |

In Settings you can make the quick update run again every few hours, while
the app is open.

### Where it looks

- **Job sites:** Himalayas, Get on Board, freehire, Workable,
  RemoteJobs, Remote First Jobs, Braintrust, Y Combinator, Remotar,
  Jobicy, We Work Remotely, Remote OK, Hacker News "Who is hiring?",
  Real Work From Anywhere, Working Nomads, Remotive, Vagas BR on GitHub
  and a few smaller feeds.
- **Company pages:** it starts with 99 that hire remotely, and you can
  add any company on Greenhouse, Lever, Ashby, Workable, Recruitee or Gem
  in Settings, by its name or by a link. When a company has a good job on
  another site, pitjob looks for its page and follows it.
- **LinkedIn:** it does not let programs read its pages, so pitjob does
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
to look up and which pages to open, and pitjob does that for it.

Choose the model in Settings. With a DeepSeek key, DeepSeek can do the
scoring, which costs less, while another AI searches and writes.
Without an AI, pitjob still reads the job sites and keeps the board.

Settings also has eight themes, each one light and dark.

## Languages

The app speaks English, Portuguese and Spanish. It starts in the language
of your browser, and you change it in the corner of the menu or in
Settings. The jobs are another story: pitjob brings them in whatever
language they were posted.

## Your data

pitjob listens only on `127.0.0.1`. What leaves your computer is the
requests to the job sites and what the AI you picked needs to work: your
profile and the postings. With Ollama, that stays on your machine too,
except for the web searches, which go to Tavily without your name.

## Commands

These also go after the `npx` command, like
`npx pitjob hunt`. To type just `pitjob`, install it:

```bash
npm install -g pitjob
```

```
pitjob                open the app
pitjob setup          pick the AI and its key
pitjob hunt           quick update, in the terminal
pitjob hunt --web     deep search, in the terminal
pitjob --port 6000    use another port
pitjob --db <url>     use another PostgreSQL (or PITJOB_DATABASE_URL)
```

## Working on the code

```bash
git clone https://github.com/umpordez/pitjob.git
cd pitjob
npm install                                     # builds it too
npm run dev                                     # reloads server and UI
npm run typecheck && npm run lint && npm test   # before a pull request
```

TypeScript from end to end: Express and Knex on the server, React and
Tailwind in the browser. [AGENTS.md](./AGENTS.md) has the map of the
code and short recipes to add a job site, an AI, a field or a page. The
tests never call an AI or a job site.

Before you sell or host pitjob for other people, read the terms of each
job site: some of these feeds are for personal use only.

## License

[MIT](./LICENSE)
