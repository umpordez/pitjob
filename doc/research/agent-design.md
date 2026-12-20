# Agent design: search, scoring and drafts

Research of 2026-12-15, after the first real run, read against `server/prompts.ts`, `server/hunt.ts`,
`server/scoring.ts` and `server/ai/*.ts`. Nothing here is implemented or tested: the prompts in B are proposals and
every number in C is a starting point to check on a real run. Sources marked (S) were read only as a search summary.
Prompt blocks are wrapped at 100 columns to fit the page; re-wrap when pasting.

## A. Diagnosis

### (a) Web search: 11 jobs from 6 angles, workers done in 1-2 minutes

1. **The prompt licenses stopping.** "Search many times" has no number, "up to 12" is a ceiling with no floor, and
   "fewer real ones are worth more than a full list" tells a literal model that 2 is a good answer. Anthropic's
   research-system post says agents "struggle to judge appropriate effort" and that explicit budgets in the prompt
   fixed it (10-15 tool calls per subagent for a comparison) [1]. Their public subagent prompt sets a floor of 5
   calls, a stop near 15 and a cap of 20 [2].
2. **Effort is never set.** `anthropic.ts` sends no `output_config.effort`; Opus 5.5 defaults to `medium`, and lower
   effort means "fewer tool calls" [5]. `claude-code.ts` passes no `--effort` (the installed CLI has the flag).
3. **The worker does the expensive part by hand**: open every posting, confirm it is open, write 250 words. The
   budget goes to 3-4 jobs. Code does this better: `readPage` sees 404/410 and `sources/boards.ts` reads three ATSs.
4. **Angles are one or two sentences.** Short task descriptions made subagents "duplicate work, leave gaps"; each
   needs an objective, an output format, sources to use and boundaries [1].
5. **A posting on an ATS is a lead to a whole board** with a public JSON API [14][15]. Today the slug is thrown away.
6. **Early exclusion.** "Leave out postings that exclude where this person lives" makes the worker drop anything
   unclear. Exclusion belongs to scoring.

Fix: B2 and B3, numbers in C. The worker becomes a lead finder (many URLs, light fields, board slugs, the queries it
tried); code verifies and reads the pages.

### (b) Scoring: 240 jobs, no "go", top 84, scores cluster

1. **One number does five jobs** (eligibility, stack, seniority, pay, red flags) on a 0-100 with no anchors. Wide
   undefined scales cluster; small scales with defined levels track people better: 0-5 beat 0-10 in [8] (S), and
   [9][10] (S) recommend binary or small anchored scales. An audit of LLM resume screeners found cut-offs between 53
   and 73 on 0-100 across models, so thresholds have to be calibrated per profile [6] (S).
2. **Two lines turn missing information into a penalty**: "when the posting does not say, put that in the cons" and
   "do not assume a remote policy it does not state". Most remote postings name no country, so none reaches 85.
3. **Gate and fit are mixed.** A hard "no" and a weak stack match both become a low number, and an unclear gate
   drags a strong fit down to the 70s. The verdict, asked "in line with the score", adds nothing.

Fix (B1): the model extracts facts, gives the gate as yes / unclear / no with the quote, and rates four parts on a
defined 0-4 scale; code computes score and verdict. `unclear` does not lower the score, it adds a line to confirm.
career-ops works the same way: named dimensions with citations to posting lines and a hard "do not apply" line [12] (S).

### (c) Cover letter: a resume summary, too long, volunteers gaps

1. **The prompt feeds the gaps.** `describe(profile)` sends "What rules a job out" and "What a good job looks like"
   to the drafter. That is screening material; the drafter needs a profile without `wants` and `avoid`.
2. **Negative instructions name the thing.** "No apology and no list of what is missing" keeps the gaps in view.
   Anthropic: say what to do instead of what not to do, and give the reason [3].
3. **"Four paragraphs, under 220 words" is a ceiling the model fills**, and nothing says the reader has the resume.
4. **No selection step.** Ask a Manager's first rule: the letter says what the resume cannot, never repeats it [16] (S).

Fix (B4): say who reads it and that the resume is attached, make choosing two requirements the first step, give a
shape with a word range.

### (d) Six jobs per call

Mixed evidence. On open models, moving the same items between random batches flipped 11-22% of decisions (6-15% on
14-32B models); the authors recommend one item per prompt with a cached prefix [7]. A strong hosted model on an easy
filter held ~0.9 accuracy at every batch size [11] (S). Nothing was measured on Opus 5.5 or DeepSeek for this task.
Recommendation: 1 per call on the APIs, 3 on the `claude` CLI where each call pays a start-up cost; then score 30
jobs both ways and count the verdicts that change.

### What Anthropic's prompting docs say that applies here [3][4][5]

- Long inputs first, question last ("up to 30 percent" better): already done, keep it.
- Give the reason behind a rule; say what to do, not what to avoid: applied to every prompt in B.
- 3-5 varied examples in `<examples>` tags: B1 has three; feature D1 adds the person's own.
- Numbered steps when order matters: B1 and B3.
- No "think step by step" and no "write your reasoning": thinking is always on in Opus 5.5, and asking for the
  reasoning in the answer can be refused as `reasoning_extraction`.
- No capitals or MUST (newer models overreact). Effort is the lever for thinking and tool calls, more reliable than
  wording: `high` for search, `low` for scoring, extraction and drafts.
- "Start wide, then narrow" and parallel tool calls for research: in B3.

## B. Replacement prompts

`${describe(profile)}` stays for B1-B3; B4 takes a variant without `wants` and `avoid`. Add `Found on: ${job.source}`
to `posting()` so the scorer knows when a job came from a remote-only board.

### B1. Score

`score` and `verdict` leave the answer and are computed in code. Kept: `n`, `summary`, `pros`, `cons`, `tags`,
`salary`, `location`. New:

| Field | Type | Why |
|---|---|---|
| `eligible` | `'yes' \| 'unclear' \| 'no'` | the gate, apart from fit |
| `eligible_quote` | string | the posting's words, or "" |
| `remote` | `'remote' \| 'hybrid' \| 'onsite' \| 'unclear'` | a fact to filter by |
| `contract` | string | "contractor", "employee", "" |
| `must_have` | string[], max 6 | what the posting requires; reused by D7 |
| `stack`, `role`, `level`, `terms` | number 0-4 | the four parts of fit |

```
fit     = round((stack * 35 + role * 30 + level * 15 + terms * 20) / 4)      // 0..100
score   = eligible === 'no' ? min(fit, 25) : fit
verdict = eligible === 'no' ? 'no' : fit >= 78 ? 'go' : fit >= 55 ? 'maybe' : 'no'
```

```text
You screen job postings for one person, so that they spend their time on the ones worth applying to.
Applying costs them ten minutes; missing a good job costs much more. Today is ${today()}.

${describe(profile)}

${postings}

For each posting, by its n, work in this order.

1. Facts, only from the posting's text:
   - location: where it says the person has to be, or "".
   - remote: "remote", "hybrid", "onsite" or "unclear".
   - contract: "contractor", "employee", or "" when not stated.
   - salary: the pay as stated, or "".
   - must_have: up to 6 things it requires, in its own words.

2. eligible: can this person be hired from where they live?
   - "no": the posting limits the job to a country, region, time zone, work authorization or clearance
     they do not have, or it is on site somewhere else, or it matches "What rules a job out".
   - "yes": it names their country or region, or says anywhere, or the time zone it asks covers theirs.
   - "unclear": it does not say. Most remote postings do not, and many of them hire abroad, so this is
     not a mark against the job.
   eligible_quote: the words of the posting you based this on, or "".

3. Four ratings from 0 to 4, as if eligibility were settled:
   - stack: 4 their main stack is its main stack; 3 most of it, the gap is a secondary tool; 2 about
     half; 1 a little; 0 another stack.
   - role: 4 one of the titles they look for, with the same kind of work; 3 close; 2 half the job is
     something else; 1 far; 0 another trade.
   - level: 4 the seniority asked is theirs or one step below; 2 a clear step above, or far below;
     0 not comparable.
   - terms: how it meets "What a good job looks like" in pay, contract and way of working. 4 states it
     and meets it; 3 meets what it states, the rest unsaid; 2 says nothing; 1 misses on one point;
     0 misses on the main one.
   Use the whole range. A 4 is common for a good match and is not reserved for a perfect one.

4. For the person, written to them as "you":
   - summary: one plain sentence, the reason to apply or to skip.
   - pros, cons: up to 4 short facts each, from the posting. When eligible is "unclear", the first con
     is what to confirm.
   - tags: up to 5, lowercase, one or two words: main stack, kind of contract, region.

<examples>
<example>Remote, "LATAM only", contractor paid in USD, senior, their main stack, pay above what they
ask: eligible "yes"; stack 4, role 4, level 4, terms 4.</example>
<example>"Remote", no country named, their main stack plus one tool they lack, senior, no pay stated:
eligible "unclear"; stack 3, role 4, level 4, terms 2.</example>
<example>Their exact stack and title, "must be authorized to work in the US, no sponsorship":
eligible "no"; stack 4, role 4, level 4, terms 2.</example>
</examples>
```

### B2. Plan

Same shape (`angles: string[]`). `${covered}` is the list of angles built in code (section C).

```text
Plan a web search for job postings that are open now and fit this person. Each angle below goes to a
separate researcher who sees only that angle and the profile, and who will run 15 to 30 searches on it.
Today is ${today()}.

${describe(profile)}

These are already covered, do not repeat them: ${covered}

Give ${count} angles that do not overlap. Each angle is a brief of 4 to 6 lines:
- Goal: which jobs, in one sentence.
- Where: the sites or kinds of site.
- Start with: 4 search queries, written exactly as they would be typed. Short ones, 3 to 6 words plus
  any site: filter. Use the titles and words postings use, and this person's region the ways postings
  write it (the country, "LATAM", "Latin America", "Americas", the UTC range).
- Then: how to widen it when those run dry.
- Not yours: what the other angles cover.

Spread them over different kinds of place: companies that hire contractors in their region, job boards
of their country and language, the remote boards a person does not think of, hiring threads of developer
communities from the last 30 days, recently funded companies that use their stack, and staffing firms
that place people of their region with foreign clients. Aim at where this person has an edge.
```

### B3. Search (lead finder)

New, top level: `queries: string[]` (what was searched, for the log and the next round) and `boards: string[]` (ATS
board addresses of companies seen hiring in the region, so code can read the whole board). Per job the same fields;
`description` shrinks because code reads the page afterwards.

```text
Find job postings that are open now and could fit this person. You are one of several researchers; your
part is the angle below. Your list goes to a program that opens every link, drops the dead ones and
reads the full text, and then to a screener that decides fit. So your job is reach: find many real
postings that others would miss. Today is ${today()}.

${describe(profile)}

<angle>
${angle}
</angle>

How to work:

1. Run at least 15 searches and up to 30. Send several at once when they do not depend on each other.
2. Start with short, broad queries, see what comes back, then narrow: by title, by one skill, by the
   region written another way, by one site. Change one thing per query. When a query with site: returns
   nothing, repeat it with the site's name as a plain word.
3. After each round, look at what you have: which queries gave new postings and which gave repeats.
   Follow the ones that gave. Stop when five searches in a row bring nothing new, or at 30.
4. A page that lists jobs (a board, a careers page, a hiring thread) is a place to open and read, to
   take the postings from it.
5. Open a posting only when the search result does not show the title and the company. The program
   checks that it is still open.

What to return:

- jobs: up to 40. Every posting you found that is for their kind of work and is not plainly closed to
  where they live. When who can be hired is not stated, keep it: the screener decides.
  - url: the posting itself, on the company's site or its applicant system, copied from a result or a
    page you opened.
  - title, company.
  - location, salary: as shown, or "".
  - description: what you saw of the role and of who can be hired, up to 60 words. "" when you only saw
    the title.
  - posted_on: YYYY-MM-DD when shown, or "".
- boards: the address of the job board of each company you saw hiring for their region, when it is on
  Greenhouse, Lever, Ashby or Workable.
- queries: the searches you ran, in order.

Leave out postings that say they are older than 45 days, and these, already known:

${known}

Every url comes from a search result or a page you opened: a made-up link wastes a check and can hide a
real job. Search by role, stack and region only, without this person's name, email, phone or employers,
because queries are sent to outside services.
```

### B4. Drafts

Same `{ text }`, plus `missing: string[]`: facts the text needed and the profile lacks (a number, a date, the pay
asked). It replaces both invention and bracket placeholders; the UI shows it under the draft. `resume` is unchanged.

```text
You write for a person applying to a job. They will paste your text as it is. The reader is a recruiter
or an engineering manager with many applications open and the resume attached to this one: they give it
about thirty seconds and they are looking for a reason to talk to this person. Repeating the resume
gives them none.

${describeForDraft(profile)}

How they write: ${profile.voice || 'plain and direct'}

<posting>
${posting(job, 10000)}
</posting>

${DRAFTS[kind](question)}

Before writing, choose from the posting the two things it most needs that this person has done. Write
only about those, each with the concrete case from their resume: what they built or ran, with what, and
what came of it. Everything else in the resume stays in the resume.

- Write about what they have. A requirement they lack is simply not a subject of this text.
- Facts come from the profile. When the text needs one that is not there, write the sentence without it
  and name it in "missing".
- The language of the posting, first person, the plain words of someone describing their own work. A
  sentence that any applicant could sign is cut.
- Ready to paste: plain text, no subject line, no brackets.
- Before you answer, count the words and cut to the limit.
```

```text
cover:   Write the cover letter: 110 to 160 words, three short paragraphs. First: the role and the
         strongest reason they fit, in one or two sentences, with no greeting formula before it. Second:
         the two things you chose, with their cases. Third: one line on the practical side this posting
         cares about (time zone overlap, contract, start date) when the profile has it, and a plain
         sign-off with their name.

answer:  The application form asks:

         ${question}

         Write the answer. The first sentence answers the question. Then one concrete case when the
         question asks about experience. 40 to 120 words unless the question asks for more. A question
         about pay, notice, location or authorization gets the fact from the profile in one sentence.

message: Write a message to the recruiter or hiring manager of this job. About: ${question}
         40 to 75 words. One line on who they are in terms of this role, one proof, and one ask that
         can be answered in a line.
```

#### Later changes, after reading six real letters (December 2026)

What the first version of B4 wrote, every time:

1. **"I'm applying for the X role."** The cover asked for "the role and the strongest reason they fit", so the
   first line named the role. The form already knows it. Now the letter starts from what the company makes or
   needs.
2. **The angles were not used.** A job with three good angles got a letter about another app. The choice of
   what to write about now starts from `<angles>`.
3. **The choice was invisible.** "Choose two things" had nowhere to go, so the model chose while writing.
   `points` comes before `text` in the answer: the choice is made first, and the person sees what the text
   rests on.
4. **A tool with no case**, like "I use X every day", closing a paragraph. A skill with no case behind it
   stays in the resume.
5. **Nothing to check.** A reader can open one address in ten seconds, so a letter or a message gives one,
   when the profile has it.
6. **"Why this company" answered with the stack.** It now has an order (a fact of the company, the case that
   meets it, what they would work on) and says what to do when the company is not known.

### B5. Page extraction

New: `is_open: boolean`, used by the verification pass (C) and by feature D2.

```text
${source}

It should be one job posting. Take from it, in the posting's own words:

- is_job: false when the page is a list of jobs, a company page, a login wall or an error.
- is_open: false when it says the position is closed, filled, expired or no longer accepting
  applications. True otherwise.
- title, company.
- location: where it says the person has to be, with any country, region, time zone or work
  authorization limit. "" when not stated.
- salary: as stated, with currency and period, or "".
- description: the whole posting as plain text with its section titles, without menus, footers, cookie
  notices and other jobs. Copy, do not summarize: a screener reads this next and needs the exact wording
  on requirements and on who can be hired.
- posted_on: YYYY-MM-DD, or "".
```

## C. Orchestration

| What | Now | Proposed |
|---|---|---|
| Angles | 8, all planned | 10: 4 built in code + 6 planned |
| Workers at once | 3 | 3; try 4 if no rate limit shows |
| Searches per worker | unstated | 15 minimum, 30 cap (`max_uses: 30` on the API tool) |
| Jobs per worker | up to 12, read in full | up to 40 leads, light fields |
| Effort, search | default (`medium` on Opus 5.5) | `high` (`output_config.effort`, CLI `--effort`) |
| Effort, score / page / draft | default | `low`; move up if quality drops |
| `max_tokens`, search | 16000 | 32000 (thinking counts toward it) |
| Rounds | 1 | 2: repeat angles that gave 3+ new jobs, passing their `queries` as already tried |
| Verification | by the model | in code, below |
| Score batch | 6 | 1 on the APIs, 3 on the CLI |
| Score order | as stored | `relevance()` descending, so the 240 limit cuts the weakest |

**The four fixed angles** are ATS sweeps built from the profile with no AI, one per family:
`site:boards.greenhouse.io OR site:job-boards.greenhouse.io`, `site:jobs.lever.co`, `site:jobs.ashbyhq.com`,
`site:apply.workable.com`, each crossed with the top 3 titles and the region words of the profile (the
country and its region, then the continent, the time zone, `remote` alone). Job seekers report these queries working on Google [13]
(S); whether the engine behind the search tool honours `site:` is untested, hence step 2 of B3.

**Verification pass**, in code, after each worker returns:
1. Normalize the URL (drop query string and fragment, keep the ATS job id); dedupe by URL and by the existing
   `sameAs(title, company)`.
2. Greenhouse, Lever, Ashby: take the slug and call the board API already in `sources/boards.ts`. Job id present:
   open, and the API gives full text and date. Board answers without the id: closed, drop.
3. Other URLs: `readPage`. 404/410: drop. With text: B5 on the cheap model, drop `is_job` or `is_open` false. No text
   (JavaScript page): keep, flagged unverified, with the worker's short description.
4. Slugs from `boards` and from step 2 are offered as boards to follow (D3).
5. Log per worker: searches run, leads, verified, new. Under 15 searches or 0 verified means the prompt needs work.

**Cost.** [1] reports multi-agent research at about 15x the tokens of a chat, with token use explaining 80% of
quality in their eval. 10 workers x 30 searches is 300 searches, $3 a run at $10 per 1,000 [5b], plus tokens. Keep
the web search manual, as it is.

**Calibrate before trusting it.** Label 30 scored jobs by hand as go / maybe / no, run B1, and move the 78/55
thresholds and the weights until the verdicts agree. [1] started its evals with about 20 cases.

## D. New features, ranked by value over effort

1. **Learning from the board (high / low).** The data exists: `status`, `favorite`. Take up to 3 jobs the person
   applied to or starred and 3 they archived despite a high score, and add them to B1 inside `<examples>` as "they
   applied to this" / "they passed on this", with title, facts and the four ratings. Newest first, at most 6. Show
   which examples are in use and let the person remove one, because this narrows taste over time.
2. **Still open? (high / low).** A daily pass over `saved` and `applied`: the ATS API check of C for the three
   systems, `readPage` + B5 `is_open` for the rest. Mark the closed ones. No web search, so it fits in `watch()`.
3. **Follow the board (high / low).** Every ATS slug seen in a web hunt becomes a suggested entry of
   `settings.boards`. One click and that company is read on every automatic run, for free: the expensive web search
   turns into a one-time discovery step.
4. **Ghost and repost signals (medium / low).** No AI: days since `posted_on`, the same title and company seen before
   under another id, open for more than 30 days. Greenhouse estimated 18-22% of its postings were not meant to be
   filled and a third of Indeed ads were over 30 days old [17] (S). Show it as a line ("open 62 days, third time
   posted"), not as a penalty: an old ad is not proof.
5. **Scam check (medium / low).** Code: the posting's domain against the company's own, a free-mail contact, a link
   shortener. B1 raises a con when the text asks for payment, equipment bought up front, bank or document data
   before an interview, or contact only by chat app, the FTC's signs [18] (S). For a remote contractor add the fake
   client that asks for repository access or to run their code as a "test".
6. **Company brief (medium / medium).** One web call for a `saved` job: what the company sells, size and funding,
   stack from its engineering blog or repos, where its people are, recent layoffs or hiring, how it hires abroad
   (entity, EOR, contractor). Six short fields, each with a source link. It gives the letter one true specific line.
7. **Interview prep (medium / low).** From posting and resume, no web: 8 likely questions (4 technical from
   `must_have`, 2 on the gaps between resume and posting, 2 on logistics), each with the case from the resume that
   answers it, and 3 questions to ask them. This is where the gaps the letter leaves out get handled.
8. **Follow-up drafts (medium / low).** A new kind in `DRAFTS`: 7 days after `applied_on` with no change, offer a
   40-60 word follow-up that adds one new fact. Vendor data says one follow-up lifts replies [19] (S): weak evidence.
9. **Pay estimate (low / medium).** With no salary in the posting: a web call for the company's other postings with
   pay, public level data and the same title in the region; return a range, the basis and a confidence. Often wrong
   for contractors abroad, so label it an estimate and keep it out of the score.

## Sources

Read: [1]-[5b], [7] (abstract). The rest (S) are search summaries only.

1. Anthropic, How we built our multi-agent research system: https://www.anthropic.com/engineering/multi-agent-research-system
2. Anthropic cookbook, research subagent prompt: https://github.com/anthropics/anthropic-cookbook/blob/main/patterns/agents/prompts/research_subagent.md
3. Claude docs, Prompting best practices: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices
4. Claude docs, Prompting Claude Opus 5.5: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5
5. Claude docs, Effort: https://platform.claude.com/docs/en/build-with-claude/effort
5b. Claude docs, Web search tool: https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool
6. Can AI Judge You? An Empirical Audit of Deployment Readiness in LLM-assisted Hiring Systems: https://arxiv.org/pdf/2611.20140 ; FAIRE: https://arxiv.org/pdf/2504.01420 ; Promise and Pitfalls of LLMs in Hiring Decisions: https://arxiv.org/abs/2507.02087
7. Judged in Company: In-Context Batching Makes LLM Verdicts Depend on Other Items: https://arxiv.org/abs/2610.40241
8. Grading Scale Impact on LLM-as-a-Judge: https://arxiv.org/abs/2601.03444
9. LangChain, LLM-as-a-judge: https://www.langchain.com/articles/llm-as-a-judge
10. Arize, binary vs score evals: https://arize.com/blog/testing-binary-vs-score-llm-evals-on-the-latest-models/
11. VLDB 2026 NOVAS workshop, batched semantic filters: https://www.vldb.org/2026/Workshops/VLDB-Workshops-2026/NOVAS/NOVAS26_23.pdf
12. career-ops: https://github.com/santifer/career-ops ; deep research repos: https://github.com/langchain-ai/open_deep_research , https://github.com/assafelovic/gpt-researcher
13. ATS `site:` queries: https://dev.to/xuho/find-hidden-remote-jobs-with-this-google-search-trick-53jk , https://zapier.com/blog/google-search-operators-job-hunt/
14. Greenhouse Job Board API: https://developers.greenhouse.io/job-board.html
15. Ashby public job posting API: https://developers.ashbyhq.com/docs/public-job-posting-api
16. Ask a Manager on cover letters: https://askamanager.org/2018/11/you-need-to-write-a-better-cover-letter.html , https://askamanager.org/2012/08/how-can-i-write-shorter-cover-letters.html
17. Ghost jobs: https://www.kickresume.com/en/press/ghost-jobs-study/ , https://www.entrepreneur.com/business-news/ghost-job-listings-on-the-rise-how-to-spot-avoid-experts/485494
18. FTC, How to spot a job scam: https://consumer.ftc.gov/consumer-alerts/2025/09/how-spot-job-scam
19. Outreach length and follow-ups, vendor data: https://pin.com/blog/cold-email-templates-recruiters , https://daily.dev/blog/write-emails-developers-respond-to/

Gaps: no hiring-manager survey on cover-letter length for engineers turned up, so the 110-160 words of B4 is a
judgement from [16] and [19], not a measured figure. The OpenAI deep research write-up was not read. No paper testing
"extract facts, then score" as a pipeline for job matching was found; B1 rests on the general judge literature.
