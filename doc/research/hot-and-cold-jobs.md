# Hot and cold jobs: which posting is worth applying to today

2026-12-15. Measured on remote software engineering jobs.
Labels: **study** (data and a stated method), **official**, **vendor** (sells hiring software or services; data not
checkable), **opinion**. (S) means only a search summary or someone else's report of it was read. **Measured** is our
own count on public ATS APIs today. **Judgement** has no data behind it.

## What matters most

1. **New beats everything, but an old ad on a company board is normal.** The median engineering job open today on 49
   boards is about 60 days old, so "over 30 days = ghost" would flag two thirds or more of them.
2. **No source proves an applicant's odds by day.** What is solid is where the crowd goes: 45% of applications in the
   first 48 hours. The "8 times more likely within 96 hours" figure is a vendor's, not a controlled result.
3. **The dates do not mean the same thing.** Greenhouse `updated_at` is worthless (median 6 days against 52 for
   `first_published`), Ashby's is the *last* publication, Lever's is when the record was *created*.
4. **One field is close to proof of a talent pool:** Greenhouse `internal_job_id: null`, documented.
   8 of 8 measured were talent pools. It is precise, not complete: other pools carry an id and only the title tells.
5. **Our own history is the best signal, and it is not kept yet.** First seen, last seen and the *earliest* date per
   posting give real closing times and expose renewed dates. The code as it stands can also close open jobs (section 4).

## 1. Timing

| Finding | Source |
|---|---|
| Dice.com, 2012-2017, tech jobs: 45% of applications go to postings under 48 hours old, 60% under 96 hours. "Developer": 50% and 64% | study, https://docs.iza.org/dp16903.pdf |
| Same data: postings stay up a median of 7 days, a quarter 2.9 days or less, 26% over two weeks. Clients pay per slot there, so they take ads down; other boards do not | study, same |
| Filling the job takes about 40 days (US information sector, 2012-2017): four times as long as the ad | study, same |
| "Phantom" ads of filled jobs make older ads less likely to be real; seekers then crowd *too much* on new ones | study (model), https://www.iza.org/publications/dp/13704 (S) |
| Facebook Jobs experiment: the longer an ad is up, the fewer apply after the first days; a low applicant count attracts applicants. It measures who applies, not who is hired | study, https://www.bu.edu/articles/2025/looking-for-jobs-on-indeed-or-linkedin |
| 6,600 hires: 27% had applied within 2 days, 50% within a week, 75% within three weeks. No baseline: many *apply* early too | vendor (StartWire), https://www.ere.net/articles/speed-the-hidden-driver-of-candidate-quality |
| "8 times more interviews within 96 hours, then -28% a day" | vendor (TalentWorks), https://www.businessinsider.nl/the-hidden-power-of-applying-quickly-to-your-dream-job (S) |
| Startups under 25 people: 42 days to hire with a recruiter, 62 without | vendor data (Ashby, 32K hires), https://www.ashbyhq.com/talent-trends-report/reports/startup-hiring |
| January 2026: searches up to 31% above early December, postings never above it | study (Indeed Hiring Lab), https://hiringlab.indeed.com/2026/02/19/february-2026-labor-market-update-new-year-same-resolutions/ |

Put together: 60% of applications come in four days and 50% of hires from week one (different data sets), so early
applicants are many, not clearly favoured. The case for speed is being read before the pile and before the ad closes, not a
proven multiplier. A job 8-30 days old is usually still being filled. And apply in December: in January the
crowd grows and, last year, the ads did not. No study of how fast *remote* postings close was found.

## 2. Ghost jobs

| Finding | Source |
|---|---|
| Up to 21% of ads, from Glassdoor interview reviews read by a model. A keyword search on the same data gave 1.6%, so the number depends on the method. 14.5% at 1-50 employees, 24.8% at 1,001-5,000 | study (preprint), https://arxiv.org/abs/2410.21771 |
| 18-22% of postings on Greenhouse; nearly 70% of its clients posted at least one in Q2 2024, 15% do it regularly | vendor, https://www.entrepreneur.com/business-news/ghost-job-listings-on-the-rise-how-to-spot-avoid-experts/485494 |
| 22,000 jobs on Ashby: 82% of 2024's were filled; 97.5% interviewed someone (companies of 50+). "Not filled" is not "ghost" | vendor data, https://www.ashbyhq.com/talent-trends-report/reports/ghost-jobs |
| 96,902 Indeed ads, Sep 2026: 34% over 30 days old, 43% in technology. Exact reposts 0.1%; "urgent hiring" with no closing date 0.1% | vendor, https://www.kickresume.com/en/press/ghost-jobs-study/ |
| Why they are posted: look open to talent 67%, look like growth 66% | vendor survey, https://www.resumebuilder.com/ghost-jobs/ (S) |

**Signals.** None has been tested against known ghost jobs in anything found. So:

- *Says it is a pool* (title, text, or the null field): strong, because the company says so.
- *Age*: theory supports it, but it is weak alone (measured, below).
- *Reposts*: plausible and rare. Not proof: Greenhouse has a built-in "unpublish and republish on a recurring cycle"
  rule (official, https://support.greenhouse.io/hc/en-us/articles/28141871338139), and a fallen-through hire looks the same.
- *Many identical locations*: **do not penalize**. Elastic and Sezzle list one job under up to 11 ids, one per country.
  231 of 1,558 engineering jobs measured share company and title with 4 or more others. Collapse them into one.
- *No team or manager named*: no evidence, and most postings name none. Not used.
- *Layoffs, hiring freeze*: reasonable (opinion), but not in our data. Keep it for the AI company brief.
- *Salary shown*: required by law in many places, so it says little about intent. Not used.

**Laws.**
- **Ontario, in force since 2026-01-01**: employers of 25+ must say whether the ad is for an existing vacancy. Work
  outside its jurisdiction and general recruitment campaigns are excluded. Official text
  https://www.ontario.ca/laws/regulation/r24476 (refused our reader); read through a law firm,
  https://www.littler.com/news-analysis/asap/canada-new-ontario-job-posting-requirements-force-january-1-2026
- **New York S8877**: not a law yet. Passed June 2, 2026, delivered to the governor December 8. It would require one of
  three sentences ("This position is for a current vacancy...") from employers of 100+, effective at once. Official,
  https://www.nysenate.gov/legislation/bills/2025/S8877 ; text summary (press)
  https://www.hrdive.com/news/new-york-passed-bill-aimed-at-halting-ghost-jobs/822620/ . Check again in January.
- **New Jersey** S2136, in committee in May 2026 (https://www.billtrack50.com/billdetail/1930127, S). **California** AB
  1251, held in committee (https://calmatters.digitaldemocracy.org/bills/ca_202520260ab1251, S).

The sentence "for an existing vacancy" is thus a statement by the employer under a legal duty in one place. It was in 78
of 4,791 jobs measured (Airbnb, Twilio, Webflow, Ashby). A small plus; its absence means nothing.

## 3. Urgency and demand

| Signal | Evidence |
|---|---|
| "Start immediately", "início imediato" | No independent study. Indeed sells "urgently hiring" labels and says they hire faster (vendor, https://www.indeed.com/lead/urgent-job-postings-on-the-rise, S). Rare: 4 of 4,791 measured. Judgement |
| Backfill, leave cover | None found. The seat and budget existed: judgement. The bare word is a trap: data engineers "backfill" tables, and Airbnb writes "does not replace or backfill" |
| Several openings | None found. "Multiple positions available" also shows up in what look like US legal-notice ads (seen at Stripe), so that phrase is left out |
| Recently funded | **Evidence against.** About 3,000 startups: postings grew 58% after a raise and 51% in quarters with no raise; 28% of rounds had no posting within 90 days; the median first one came 62 days later. Vendor, https://www.employbl.com/blog/post-raise-hiring-spike-control-group (S). Weight 0 |
| Founder posts, first engineer | No response data. Faster replies when the ad has an email: one commenter (opinion, https://news.ycombinator.com/item?id=8103609, S). Judgement: a short chain of decision. But small firms without a recruiter are slower (section 1) |

## 4. What the ATS APIs expose

| Field | What it really is | Use |
|---|---|---|
| Greenhouse `first_published` | When first made live; "regardless of whether the job is later turned off, the First Published date will not change" (official, 2018 note on the product: https://support.greenhouse.io/hc/en-us/articles/360020723272-Release-Notes-2018-Dec-21, S). The API page shows it without a definition: https://docs.greenhouse.io/job-board.html | Best date there is |
| Greenhouse `updated_at` | Any edit. Measured on 4,331 jobs of all roles, 14 boards: median 6 days against 52; at Dropbox all 81 jobs carried one same day | Never as age |
| Greenhouse `internal_job_id` | "Prospect posts include a null value" (official, same page) | Talent pool |
| Greenhouse `application_deadline` | Can be the next automatic unpublish, and moves by itself each cycle (official, article above). 2 jobs had it | Not urgency |
| Ashby `publishedAt` | "when the job was **last** published" (official, https://developers.ashbyhq.com/docs/public-job-posting-api). Republishing can reset it | Age is *at least* this |
| Lever `createdAt` | Not in the docs (official, https://github.com/lever/postings-api). By its name, when the record was created, maybe long before going live. Palantir: median 537 days | Upper limit; trust `first_seen` |
| Recruitee `published_at` | Publication; behaviour on republish not found. Open today without a token, but the docs announce authentication with a 2027-02-10 deadline (https://docs.recruitee.com/reference/authentication-1, S) | As Ashby |
| Feeds, web search | The copy's date | Age is *at least* this |

**Measured** on 2026-12-15: 4,791 open jobs on 26 Greenhouse, 14 Ashby and 9 Lever boards asked for, most of them
hiring remotely; 1,558 are engineering.

| Age of open engineering jobs | 0-2 d | 3-7 | 8-14 | 15-30 | 31-60 | 61-90 | 91+ |
|---|---|---|---|---|---|---|---|
| Greenhouse (1,112) | 1% | 9% | 6% | 12% | 23% | 18% | 32% |
| Ashby (348) | 3% | 7% | 8% | 16% | 18% | 11% | 37% |

Old ads pile up in any one-day count, so this does not say how long a job lasts. Only our own history will.

### What to keep

A table of sightings apart from `jobs`, written for **every** item a board returns, before any filter:

```
sightings(source, external_id, key, title, location, posted_first, posted_last,
          first_seen, last_seen, missed, returns, watched)
key = company|title as sameAs() makes it, plus the location
```

- **Closed**: absent from 2 successful reads at least 12 hours apart. A failed read never counts.
- **Repost**: new `external_id` with the same `key` on the same source, first seen *after* the old one was closed, within
  180 days. Both open at once are locations or seats, not a repost.
- **Returned**: the same id came back after being closed. `returns + 1`; same weight as a repost.
- **Bumped**: the same id, never closed, and its posted date moved forward 7 days or more. Keep `posted_first`.
- **Watched**: the board had been read in the 3 days before `first_seen`. Then `first_seen` is the real day it went up,
  which solves Lever. On the first read of a board nothing is watched.

**In the code** (working tree of 2026-12-15, where `JobModel.seen()` and migration 0007 are being written; not changed here):
1. `boards.ts` marks boards `complete` but still cuts them with `.slice(0, 300)`, and `seen()` closes what is missing: at
   Stripe (736 jobs) and Anthropic (717) open jobs past 300 can be **marked closed**. Remove the cut, or filter after `seen()`.
2. `seen()` closes after one miss and overwrites `posted_on` with the newer date: a renewed Ashby ad turns "new".
   Keep the earliest date too; that is what the age rules read.
3. Drop the `?? found.updated_at` fallback, and read `internal_job_id`, which is not parsed today.

## 5. Where there is less competition

- **Remote is the crowd.** LinkedIn US, March 2026: 9% of paid postings, 37% of applications (vendor data,
  https://economicgraph.linkedin.com/content/dam/me/economicgraph/en-us/PDF/us-monthly-insights-april-2026.pdf). That is
  about 6 times the applications per posting of other jobs (our arithmetic).
- **The company's own site converts better.** 13% of applicants and 27% of hires, against 61% and 43% for job boards
  (vendor, small US businesses, https://www.jobscore.com/articles/recruiting-benchmarks/). About 3 times per applicant,
  partly because those who go there are more interested. It does not prove that changing the link changes the odds.
- **Small companies: little difference.** 298 applications per hire under 25 people, 339 at 100-300 (vendor data, Ashby
  startups, above). They do show fewer ghost signs (14.5% against 24.8%, section 2).
- **Staffing firms** posted two thirds of the ads on Dice (study, section 1): expect the same job several times.
- **Region-limited roles (LATAM, Brazil): no data found.** A smaller pool is logic, not evidence. Judgement.

## 6. Scams

- Paying to get the job, buying kits or training, a check to deposit and send part back, an unasked message from a chat
  app, big money for little work (official, https://consumer.ftc.gov/articles/job-scams).
- Fee for registration, exams or course; photo of documents, bank data or digital signature; recruiter with no
  corporate email; pay far above market (Brazilian bank federation,
  https://agenciabrasil.ebc.com.br/geral/noticia/2026-05/febraban-alerta-para-golpe-do-falso-emprego).
- **Aimed at developers:** a fake recruiter asks you to clone and run a repository; opening it in VS Code and trusting the
  author is enough, or a page shows a false error and a command to paste. Use a throwaway virtual machine (vendor
  security research, https://microsoft.com/en-us/security/blog/2026/03/11/contagious-interview-malware-delivered-through-fake-developer-job-interviews).

WhatsApp alone is not a sign in Brazil (judgement), so it takes two soft signs. These regexes matched **0** of 4,791
real jobs: no false alarms, but no test on real scams either. Most scams arrive by message, not on an ATS.

## 7. The rules

Pure function, no AI. **Age** = days since the earliest of `posted_first` and `first_seen`; for Lever, since `first_seen`
when watched. Start at **50** and add.

| # | Rule | Points | Line to show | Basis |
|---|---|---|---|---|
| A1 | 0-2 days | +30 | Posted {n} days ago: most people apply in the first two | data for the cut, judgement for the points |
| A2 | 3-7 days | +20 | Up for {n} days: still in its first week | data (median ad life 7 days) |
| A3 | 8-14 days | +5 | Up for {n} days: probably interviewing | judgement |
| A4 | 15-30 days | 0 | Up for {n} days: hiring takes about 40 | data |
| A5 | 31-60 days | -15 | Open {n} days: past the usual time to hire | data for the cut (40 days), rounded |
| A6 | 61-90 days | -25 | Open {n} days: the first wave is long gone | judgement |
| A7 | over 90 days | -35 | Open {n} days | judgement |
| A8 | no date | -5 | No date: we first saw it {n} days ago | judgement |
| A9 | date from a feed or the web | half of A1-A3 | The date is the job board's, it may be older | official for Ashby's meaning, judgement here |
| A10 | Lever, not watched, over 30 days | -15 at most | Lever tells when it was created, not published | measured |
| D1 | link to the company's own ATS | +5 | Straight to the company | vendor data |
| D2 | names the region of the profile | +10 | Open to where you live: smaller pool | judgement |
| D3 | `URGENT`, only up to 14 days | +10 | Says it starts right away | judgement |
| D4 | `BACKFILL` | +10 | Replaces someone: the seat already exists | judgement |
| D5 | `FIRST_TITLE` in title or `FIRST` | +10 | You would talk to whoever decides | judgement |
| D6 | `SEVERAL` | +5 | More than one opening | judgement |
| D7 | 3+ different engineering titles new at the company in 14 days, watched | +5 | {company} opened {n} engineering jobs in two weeks | judgement |
| D8 | `EXISTING` | +5 | States that the vacancy exists | law (Ontario), points judgement |
| N1 | `hirer = agency` | -10 | Staffing firm: the client may not be named | judgement |
| N2 | 1 repost or return | -5 | Posted again: first on {date} | judgement |
| N3 | 2 or more in 180 days | -15 | Posted {n} times since {date} | judgement |

D1-D8 together add at most **+20**, so wording cannot make an old ad hot.

**Levels, in this order:**

1. **Closed** (not a level, hide it): see section 4.
2. **Ghost risk**, any one of: Greenhouse `internal_job_id` null; `POOL_TITLE` in the title; `NOT_OPEN` in the text; over
   180 days on a trusted date (Greenhouse, Ashby, Recruitee, or watched).
   Or **two** of: over 90 days on a trusted date; 2+ reposts; bumped date; `ALWAYS` in the text; `URGENT` and over 30
   days; agency and over 30 days.
   Lines: "The company says it is a talent pool", "Open {n} days", "Posted {n} times", "The date was renewed, up since
   {date}", "Says it is always hiring", "Urgent for {n} days".
3. **Hot**: 75 or more, 14 days or less, no scam warning.
4. **Warm**: 50 or more.
5. **Cold**: the rest.

Only the pool signs rest on evidence. 90, 180 and "two of" are judgement, set so that age alone does not condemn a job
before six months. Say "ghost *risk*", and never hide or archive by it.

**Scam warning**, apart from heat: `PAY_TO_WORK` alone, or two of `CHAT_ONLY`, `FREE_MAIL`, `SHORT_LINK`, `ID_FIRST`,
`RUN_REPO`, `EASY_MONEY`. Line: "Check before answering: {what matched}". It blocks "hot".

**Tried on the 1,558 engineering jobs** (posted date only, no history yet): 150 (10%) hot, 343 (22%) warm, 803 (52%) cold, 262 (17%) ghost risk. Every hot one was 7
days old or less; on a direct board that is exactly A1 or A2 plus D1. It checks that the split is usable, not that the
levels predict a reply. Heat says *when*, `match` and `score` say *whether*: order by score, then heat.

```js
const POOL_TITLE = /\b(?:talent (?:pool|community|pipeline|bank|network)|general (?:application|interest)|open application|future (?:opportunit(?:y|ies)|openings?|roles?)|expressions? of interest|speculative application|evergreen|always hiring)\b|banco de (?:talentos|curr[íi]culos)|candidatura espont[âa]nea|cadastro (?:de )?reserva|vagas? futuras?/i;
const NOT_OPEN = /\b(?:not (?:for |tied to )?(?:an? )?(?:current|existing|active) (?:vacancy|opening)|future opportunity that may not|proactively building (?:our|a) pipeline|building (?:our|a) talent (?:pool|pipeline)|join(?:ing)? our talent (?:pool|community)|this is an evergreen|anticipate (?:beginning )?(?:formal )?hiring (?:next|later|in))\b|n[ãa]o (?:se trata de|[ée]) uma vaga (?:aberta|imediata)|para (?:futuras (?:vagas|oportunidades)|oportunidades futuras)|forma[çc][ãa]o de banco/i;
const ALWAYS = /\b(?:we(?:'re|’re| are) always (?:hiring|recruiting|on the lookout)|always hiring|(?:ongoing|rolling|continuous) recruitment)\b|estamos sempre (?:em busca|contratando|procurando)/i;
const EXISTING = /\b(?:for|fill) an? (?:(?:active|current|open), )?(?:existing|current|active) (?:vacancy|opening|position)\b/i;
const URGENT = /\b(?:start(?:ing)? (?:immediately|asap|as soon as possible|right away)|immediate (?:start|hire|joiners?|availability)|available (?:to start )?immediately|urgently hiring|urgent (?:hire|hiring need|role)|hiring (?:urgently|immediately|asap))\b|(?:in[íi]cio|come[çc]o|contrata[çc][ãa]o) imediat[oa]|vaga urgente|contrata-se com urg[êe]ncia|disponibilidade (?:para in[íi]cio )?imediata/i;
const BACKFILL = /\b(?:this (?:role |position )?is a (?:backfill|replacement)|backfill (?:role|position|hire|for a)|replacement (?:hire|role|position)|(?:maternity|paternity|parental)(?: leave)? cover)\b|(?:vaga|posi[çc][ãa]o) de substitui[çc][ãa]o|em substitui[çc][ãa]o a/i;
const FIRST_TITLE = /\b(?:founding|first|1st)\b.*\b(?:engineer|developer|hire)\b|primeir[oa] (?:engenheir|desenvolvedor|dev\b)/i;
const FIRST = /\b(?:(?:as|be|become|hiring|for) (?:our|the|a) (?:founding|first|second|1st|2nd) (?:[\w-]+ ){0,2}(?:engineer|developer|technical hire|engineering hire)|(?:report(?:ing|s)?|work(?:ing)?) directly (?:to|with) (?:the |our )?(?:co-?founders?|founders?|ceo|cto))\b|(?:direto|diretamente) (?:com|ao|aos) (?:o |os )?(?:fundador(?:es)?|s[óo]cios?|cto|ceo)/i;
const SEVERAL = /\b(?:multiple|several|two|three|four|[2-9]) (?:open )?(?:openings|vacancies|seats)\b|hiring for (?:multiple|several|two|three) (?:positions|roles)|\(x[2-9]\)|\b(?:v[áa]rias|duas|tr[êe]s|[2-9]) vagas\b/i;
const PAY_TO_WORK = /\b(?:pay (?:an?|the) (?:\w+ ){0,2}(?:registration|application|training|onboarding|processing) fee|refundable (?:deposit|fee)|deposit (?:the|a|this) che(?:ck|que)|(?:buy|purchase) (?:your |the )?(?:own )?equipment.{0,60}reimburs)|(?:pagar|pagamento d[ea]|cobramos).{0,20}taxa|taxa de (?:inscri[çc][ãa]o|libera[çc][ãa]o|cadastro)/i;
const CHAT_ONLY = /\b(?:t\.me|wa\.me|chat\.whatsapp\.com)\/|\b(?:contact|message|reach|text|dm|apply|interview)\b.{0,30}\b(?:telegram|whatsapp)\b|(?:chame|envie|mande|contato|candidat).{0,30}\b(?:whats ?app|zap|telegram)\b/i;
const FREE_MAIL = /[\w.+-]+@(?:gmail|googlemail|outlook|hotmail|yahoo|proton(?:mail)?|icloud|bol|uol)\.(?:com(?:\.br)?|me)\b/i;
const SHORT_LINK = /\b(?:bit\.ly|tinyurl\.com|t\.ly|cutt\.ly|rb\.gy|is\.gd|shorturl\.at)\//i;
const ID_FIRST = /\b(?:send|provide|submit|upload)\b.{0,40}\b(?:passport|bank (?:account|details)|social security|id card|driver'?s licen[cs]e)\b|(?:envi(?:e|ar)|mand(?:e|ar)).{0,40}(?:foto d[eo] (?:documento|rg|cnh)|dados banc[áa]rios)/i;
const RUN_REPO = /\b(?:clone|download|install|run) (?:the|this|our) (?:repo(?:sitory)?|project|app|package)\b.{0,60}\b(?:before|prior to|test|assessment|interview|apply)\b/i;
const EASY_MONEY = /\b(?:no experience (?:needed|required|necessary)|earn (?:up to )?\$\s?\d[\d,]* (?:per|a) (?:day|week))\b|renda extra|ganhe at[ée]/i;
```

Run them on title + text with whitespace collapsed. In the trial, `POOL_TITLE` on the title was right in every case read;
on the body it was not ("future roles", "building a pipeline" are ordinary words), hence the two separate patterns.

**Check it with their own data.** After 30 applications compare replies by age band and source kind; after 3 weeks of
sightings use the real days-to-close instead of Dice's 7. Then move the points.

## Not found

Interview odds by hours since posting from a controlled study; close times of remote postings; anything on applicants to
LATAM-only roles; reply rates on Hacker News; any test of ghost signals against known ghost jobs.
