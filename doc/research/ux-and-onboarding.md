# pitjob: UX and onboarding research

Researched 2026-12-15. Recommendations first, evidence inline, sources at the end.

Source quality: Reddit could not be fetched or searched from this environment, so "what users say"
comes from Trustpilot, one large HN thread, GitHub READMEs, Huntr's published dataset, and vendor or
competitor blogs. Vendor blogs are marked (vendor). Lines tagged **Rec** are my recommendation, not
a finding.

## 0. The ten things to build, in order

1. **First-run wizard that ends on a scored job, not on a settings page** (section 1).
2. **Inbox triage with single-key verdicts, auto-advance and undo**; "New" is a queue that empties (2).
3. **Score with visible reasons and hard blockers**; never a bare number (2, 5).
4. **Posting snapshot at discovery time** (full text + fetch date + URL), stored locally (4).
5. **Dedupe and repost detection** across sources (2).
6. **Follow-up date auto-set on "applied"**, plus a "Today" strip of things that are due (3).
7. **Staleness: age badge, liveness check, auto-archive** (2).
8. **Answer bank** for repeated application questions (4).
9. **Small funnel stats**: applications/week, response rate by source and by resume version (3).
10. **CSV/JSON export and a one-file backup** (4).

Everything else in this document is detail on those ten.

## 1. First-run wizard

### What the evidence says

- The activation moment should be one real, action-tied result in the first session, ideally within
  5-10 minutes; measure the wizard by what happens after it, not by completion [W1].
- Ask only what the current step needs; optional configuration belongs in Settings after activation.
  Prefer default-heavy steps the user accepts or overrides [W1].
- Skip must never land the user in an empty product; use soft skip (partially set up, with callouts)
  and auto-resume at the step they left [W1].
- Empty states need an instruction, a call to action and ideally a sample [W2].
- Waits over 10 s need a percent-done or "item 3 of 50" indicator with a rough estimate, and a way to
  stop; looped spinners only for 2-10 s [W3].
- Agent work: show the plan as a checklist, tick steps off, stream partial results as they are found,
  keep it in a background panel so the user can do something else, and report failed steps per
  component rather than one red banner [W4][W5].
- Status lines should read "verb + specific item + constraint", e.g. "Scanning Greenhouse boards for
  remote backend roles above 120k" [W5].
- career-ops collects CV, profile and target roles conversationally on first launch: "Nothing to
  configure by hand" [O1]. job-buddy ships a demo mode with 18 seeded jobs so the UI is never empty
  [O2]. Resume-Matcher has no wizard: it drops the user in the app and expects them to find Settings
  to configure a provider [O3]; that is the thing to avoid.

### Rec: the wizard, four screens, about 3 minutes of user time

**Step 0 (silent preflight, no screen unless it fails).** Detect: AI provider key/CLI present and
working (one cheap test call), timezone and locale, browser language, currency from locale, existing
data (if a database already has jobs, skip the wizard). Only show a screen for what is missing, with
the exact fix. Do not make "configure the AI" step 1 when it already works.

**Step 1: Resume.** One large paste box plus file drop (PDF/DOCX/MD). Nothing else on screen.
Start parsing on paste, do not wait for a Next click. Secondary link: "Try with a sample profile"
(soft skip into demo data, clearly labelled and deletable in one click).

**Step 2: Confirm what we understood (prefilled, editable chips).** Extracted from the resume:
target titles (3-5 suggestions), seniority, top skills, years of experience, location, languages.
Then ask only the four things a resume cannot tell you, because they drive hard filters:
- Remote / hybrid / onsite, and where (country or timezone range).
- Minimum salary and currency (optional, marked "used only to filter").
- Work authorization / sponsorship needed (yes/no). career-ops treats an explicit no-sponsorship
  posting as a hard blocker [O1]; LazyApply users report bots defaulting visa questions to "yes"
  [A1], so this must be the user's own answer.
- Deal-breakers as free text ("no crypto, no agencies, no on-call").
Every field has a default; "Looks right" is the primary button.

**Step 3: First hunt, live.** Pre-check a sensible source set; "Start" is the only decision. Then:
- Plan checklist with counts: `Searching 6 sources` > `Found 143` > `Deduped to 97` >
  `Scoring 12 of 97` [W3][W4].
- **Stream scored jobs into a list under the log as each one finishes**, highest first. Score the
  most promising candidates first (cheap title/keyword prefilter decides order) so a strong match
  appears within the first minute.
- As soon as 3 jobs are scored, show "Open your first matches" without stopping the run. The run
  continues in a persistent header indicator [W4].
- Cancel is always available; cancelling keeps what was already scored [W3][W4].

**Step 4: Guided first triage (not a tour).** Open the top job in the real Jobs view with a three-key
hint visible: `s` save, `x` dismiss, `j/k` move. After three verdicts the hint collapses to a `?`
link. This teaches the core loop on real data instead of explaining features [W1][W6].

**Skip entirely in the wizard:** tags, pipeline customisation, cover-letter tone, scheduling, resume
review, theme, shortcuts reference, account/profile photo, any "tell us about yourself" survey.
Surface each one contextually the first time it is relevant (progressive disclosure [W2]).

**After the wizard:** a 4-item checklist on the Jobs page that disappears when done or dismissed:
triage 10 jobs, save 1, mark 1 applied, schedule the next hunt. Wizard is re-enterable from Settings
and resumes at the step where the user left [W1].

## 2. Triage UX for hundreds of scored jobs

### Evidence

- Volume hurts: in Huntr's Q1 2026 data, users sending 11-20 applications got a 9.25% interview rate
  per application versus 2.58% for 100+; tailored resumes 4.23% versus 2.07% untailored (self
  reported, directional) [D1]. The tool should push the user toward fewer, better applications.
- career-ops advises against applying below 4.0/5 and says so explicitly; the user can override [O1].
- job-buddy computes the verdict in code, not in the model: each requirement is checked, 90% covered
  is GO, 75% is GO with caveats; rules first, AI optional [O2]. Resume-Matcher states "the scores
  are plain code" and are deterministic [O3].
- Criticism of match scores (competitor blogs, so weigh accordingly): Jobscan's rate is a simulation,
  chasing it leads to keyword stuffing, recruiters never see it, and it ignores measurable results [S1].
- Ghost/stale jobs: 93% of 559 surveyed job seekers say they have applied to, or suspect they applied
  to, a fake or never-filled posting [D1]. Practical signals: real posting age from the `datetime`
  attribute rather than "posted 4 days ago" text (30 and 60 days as thresholds), and repost detection
  by text similarity within the same company (under 5% character difference; 10% gave false
  positives, 2% missed reposts) [G1]. career-ops runs a liveness check to drop expired postings and
  labels reposts "a possible sign", not proof [O1].
- Auto-appliers apply to the same posting on several boards and users get rejections for roles they
  never wanted [A2]; same-company repeat applications correlate with lower interview rate (6.07% for
  one application, 1.91% for 8+) [D1].
- HN commenters want a short note visible in the list, not just name/role/stage, and value being able
  to "get an overview quickly" [H1].
- Shortcuts should be shown where the user works, never looked up; Superhuman's triage is three
  mnemonic keys, with a reported learning curve when there are too many [W6].

### Rec: row content (one line, fixed columns, scannable)

`[score] Title - Company | location/remote | salary if known | age | source | reason chip | flags`

- **Score** as a number with a colour band, plus a one-line reason: "Strong: 8y Node, remote LATAM ok.
  Gap: no Kubernetes". The reason line is the most valuable pixel in the row.
- **Blocker flags** rendered as red chips, not folded into the score: no sponsorship, onsite only,
  below salary floor, wrong seniority, language requirement.
- **Trust flags**: `repost`, `45d old`, `agency`, `already applied at company`, `seen on 3 sources`.
- User note preview (first 60 chars) when a note exists [H1].
- Not in the row: full description, company logo, tag clouds, long skill lists.

### Rec: inbox-zero model

- Statuses split into **Inbox** (new, unjudged) and everything else. Inbox is a queue that goes to
  zero; show the count and "Inbox empty. Next hunt in 6h" when done.
- Three verdicts only at triage time: **Save** (`s`), **Dismiss** (`x`), **Later** (`l`, snoozes 3
  days). Everything else happens later in the pipeline.
- **Auto-advance** to the next job after a verdict; **undo** with `z` (toast, 10 s). No confirm dialogs.
- **Dismiss with reason** on `X` (shift): wrong seniority / location / salary / stack / company. One
  keypress each. Feed reasons back: "You dismissed 14 jobs for 'onsite'. Add as hard filter?"
- Default sort: score desc within "new since last visit", then the rest. Default filter hides
  blockers and anything under a threshold (start at 60), with a visible "42 hidden: show" link so
  nothing is silently dropped.
- **Bulk**: `shift+j/k` range select, `x` on the selection, "Dismiss all below 50", "Dismiss all from
  this company", "Dismiss all older than 30 days".
- Keys: `j/k` move, `enter`/`o` open posting, `s x l z`, `t` tag, `n` note, `/` search, `?` help,
  `g i`/`g p` jump to Inbox/Pipeline, `cmd+k` palette. Show the key on each button's tooltip [W6].

### Rec: dedupe and staleness

- Dedupe key: normalised company + normalised title + location, then description similarity
  (shingle hash prefilter, then edit distance; treat under 5% difference as the same posting) [G1].
  Keep one row with a "seen on: LinkedIn, Greenhouse, Indeed" list and prefer the company ATS link as
  the apply URL.
- Repost: same company and near-identical text with a new ID after the old one disappeared. Show
  "reposted, first seen 2026-09-02", as a hint only [O1][G1].
- Age: store `posted_at` and `first_seen_at`; badge at 30 days, auto-move unjudged Inbox items to
  "Stale" at 45 days (reversible) [G1].
- Liveness: re-fetch saved/unapplied jobs on each hunt; mark "closed" when the page 404s or says the
  role is filled; never delete, the snapshot stays [O1].
- Already-applied guard: warn when a new job is at a company with an application in the last 90 days.

## 3. Pipeline and tracking

### Evidence

- The spreadsheet that survives has about eight columns: company, role, source, date applied, resume
  version, status, follow-up date, notes. Templates with 14-17 columns get filled for the first rows
  and then stay blank. Skip date found, deadline, rejection reason and colour coding; salary only once
  it has been discussed. Notes is "the column with the most value" [T1].
- Trackers are abandoned around application 30 because logging feels like overhead; backfilled data is
  unreliable [T1]. Competitor roundups say the same: manual entry and stale statuses kill trackers,
  and Teal's structured detail "requires more manual upkeep" (vendor) [T2][T3].
- Six statuses are enough: applied, screening, interview, offer, rejected, ghosted [T1].
- Follow-up: default 7 days after applying [T1]; 1 week for referrals, 2 weeks for cold applications;
  thank-you within 24 h of an interview; stop after two unanswered nudges (career-site advice, old
  survey data) [F1].
- Metrics that matter: conversion by source, by resume version and by role type, reviewed after about
  30 applications; weekly target of 5-10 high-fit applications [T1]. Huntr's dataset shows source
  matters (roughly 3% LinkedIn/Indeed, 5% Wellfound, 7% via Google) and median application to first
  interview is about 6 days [D1].
- HN: people liked Sankey funnel charts; many still say "I just use a spreadsheet and that is good
  enough", so the bar is beating a spreadsheet on effort [H1].
- job-buddy never changes status automatically: a detected reply only suggests a move, the user
  accepts, and a note is added with the date [O2].
- JobSync and Huntr carry contacts, interviews, tasks, timeline, question bank and daily goals
  [O4][T2]; these exist in every "full" tracker and are the usual source of clutter.

### Rec: fields

**Always present, mostly auto-filled (zero typing):** company, title, source, URL, snapshot, score and
reasons, date applied (set by the status change), resume version used, cover letter used, status,
**next action + due date**, notes.

**Optional, hidden until used (an "Add" menu, not empty inputs):** one contact (name, role, email or
profile link), salary discussed, interview rounds as a simple dated list (type, date, note), offer
details, rejection stage.

**Cut:** deadline, priority stars, excitement rating, company size/industry forms, per-stage
checklists, time tracking, separate contacts CRM, separate tasks module, map view, document hub.

### Rec: board behaviour

- Columns: Saved, Applied, Screening, Interview, Offer, Closed. "Closed" holds rejected, ghosted and
  withdrawn as a sub-reason so the board stays six columns.
- Moving to Applied sets `applied_at`, pins the resume/cover-letter version, and sets a follow-up in 7
  days (14 if cold, user default in Settings).
- Card shows: title, company, days in stage, next action with due date (red when overdue).
- Auto-suggest "Mark as ghosted?" at 21 days with no activity; never move it silently [O2].
- **Today strip** above the board: overdue follow-ups, interviews in the next 48 h, saved jobs older
  than 7 days ("apply or drop"). This is the reminder system; no notifications infrastructure needed.
- Saved column gets a soft cap warning at about 15 ("you have 15 saved and unapplied") to stop hoarding.

### Rec: stats (one small panel, not a dashboard page)

- Applications this week against a self-set target (default 5) [T1].
- Funnel counts: applied > response > interview > offer, with response rate.
- Response rate by source and by resume version, shown only after 20+ applications, with the sample
  size next to each number.
- Median days to first response; count of applications awaiting reply beyond 14 days.
- Skip: streaks, gamified goals, time-in-app, charts of score distribution, AI token graphs.

## 4. Cheap, loved, local features

1. **Posting snapshot.** Save cleaned text, raw HTML and fetch date when the job is first seen. Huntr
   sells exactly this: "never lose job details after job listings are taken down" [T4]. Needed for
   interview prep weeks later and for dedupe. AIHawk's README also records what each page said [O5].
2. **"Why this job" block** in the detail panel: matched requirements, gaps, blockers, with the
   quoted sentence from the posting as evidence for each ("Show work") [W5][O2].
3. **Answer bank.** Store question and answer pairs (work authorization, salary expectation, "why us",
   notice period, links). Simplify reuses saved answers for similar questions [T5]; JobSync has a
   question bank [O4]. Fuzzy-match on a new question, let the AI draft only from existing answers and
   the resume, and save each final answer back.
4. **Follow-up reminders with a draft** generated from the snapshot and notes. Draft only, never sent:
   career-ops, "Drafts only. There is no mail transport anywhere in this codebase" [O1].
5. **Export/backup**: CSV of the pipeline, JSON of everything, one-click backup file. Asked for
   directly on HN ("can data be exported"), alongside self-hosting and privacy worries about handing a
   stranger "some of the most sensitive data of your life" [H1]. Local-first is a selling point: say it
   on the first screen.
6. **Duplicate and repost flags** (section 2).
7. **Dismiss-reason learning**: turn repeated manual dismissals into suggested filters.
8. **Score calibration view**: scores of jobs the user saved versus dismissed, to tune the threshold.
   career-ops has a `calibrate` mode that checks scores against real outcomes [O1].
9. **Resume tailoring that cannot invent**: list missing keywords and separate those already present
   in the master resume, so they can be added "without inventing experience" [O3]; career-ops: "It
   reformulates your CV; it must never fabricate it" [O1].
10. **Interview prep sheet** per job from snapshot + resume + notes (STAR stories) [O1][O3].
11. **Hunt run history**: per source, items read versus jobs found, so a broken scraper is visible
    [O2].
12. **Paste a URL or raw text to add a job manually**; replaces a browser extension for a local app.

## 5. Anti-patterns

- **Auto-apply.** LazyApply sits at 2.1/5 on Trustpilot (110 reviews, 58% one-star): "typically fails
  (90% of the time), leaving you to apply manually", filters "pulled up senior position roles and
  on-site only roles", visa and veteran questions defaulted to "yes" [A1]. Recruiter side: 67% of 2,000+
  hiring managers said AI-generated applications slowed hiring (Robert Half, via a vendor blog) [A2];
  LinkedIn prohibits automation and can suspend accounts [A2]. Sonara's original service shut down in
  2024 and users lost their history [A2]. career-ops' stance is the one to copy: "you press Submit",
  "Signal over volume" [O1].
- **Opaque or inflated scores.** A number without reasons invites distrust and keyword gaming [S1].
  Keep the scale honest (most jobs should not be 85+), show evidence, keep blockers separate from fit,
  keep the same input giving the same score, and say when a score rests on a thin posting.
- **Too many fields and statuses.** Extra columns stay blank and distort the data [T1].
- **Data entry as the price of tracking.** If logging an application takes more than one keypress,
  the tracker dies around application 30 [T1][T3].
- **Silent automation.** No status changes, deletions or sends without the user accepting [O1][O2].
- **Volume metrics as the hero number.** "Jobs applied" encourages the behaviour that lowers the
  interview rate [D1]. Lead with response rate and follow-ups due.
- **Wizard as feature tour**, or a skip button that lands in an empty app [W1].
- **Spinner with no count, no cancel, no partial results** for a multi-minute hunt [W3][W4].
- **One red failure banner** when 5 of 6 sources worked; report per source [W5].
- **Deleting dismissed or closed jobs.** Keep them hidden; they are needed for dedupe and for
  "already seen" checks.
- **Subscription-product habits** (credits, upsell modals, gated keyword lists): billing is the top
  complaint across Teal, Huntr, Simplify and Careerflow reviews [T3]. Irrelevant locally, but do not
  copy the UI patterns that come with them.

## Sources

- [W1] Onboarding wizard design rules: https://tessl.io/registry/skills/github/rampstackco/claude-skills/onboarding-wizard-design
- [W2] Appcues onboarding guide (vendor): https://www.appcues.com/blog/user-onboarding-guide
- [W3] NN/g, progress indicators: https://www.nngroup.com/articles/progress-indicators/
- [W4] Non-blocking AI, async UX patterns: https://tianpan.co/blog/2026-05-05-non-blocking-ai-async-ux-patterns-agents
- [W5] Smashing Magazine, interface patterns for AI transparency: https://smashingmagazine.com/2026/05/practical-interface-patterns-ai-transparency/
- [W6] Knock, designing keyboard shortcuts: https://knock.app/blog/how-to-design-great-keyboard-shortcuts ; Superhuman triage: https://help.superhuman.com/article/502-triage
- [O1] career-ops README: https://github.com/santifer/career-ops
- [O2] job-buddy README: https://github.com/danielbscholtz/job-buddy
- [O3] Resume-Matcher README: https://github.com/srbhr/Resume-Matcher
- [O4] JobSync README: https://github.com/Gsync/jobsync
- [O5] AIHawk README: https://github.com/feder-cr/Jobs_Applier_AI_Agent_AIHawk
- [D1] Huntr job search trends Q1 2026 (vendor dataset, self-reported): https://huntr.co/research/job-search-trends-q1-2026
- [G1] Detecting ghost jobs, developer guide: https://dev.to/ktg0215/how-to-detect-ghost-jobs-in-2026-a-developers-guide-3ckd
- [H1] HN, Show HN job application tracker (130 comments): https://news.ycombinator.com/item?id=37792507
- [T1] Job tracker spreadsheet columns: https://mirrai.careers/insights/job-tracker-spreadsheet
- [T2] Huntr vs Teal (vendor): https://huntr.co/blog/huntr-vs-teal
- [T3] Tracker roundup with review counts (vendor, ranks itself first): https://resumly.ai/best/best-job-application-trackers
- [T4] Huntr job clipper (vendor): https://huntr.co/product/job-clipper
- [T5] Simplify review (competitor blog): https://www.adzuna.co.uk/blog/simplify-jobs-review-alternatives-2025/
- [S1] Jobscan limitations (competitor blog): https://jobshinobi.com/blog/jobscan-resume-scanner-limitations
- [F1] Follow-up timing: https://www.monster.com/career-advice/article/job-application-process-following-up ; https://www.coursera.org/articles/how-to-follow-up-with-recruiter
- [A1] LazyApply on Trustpilot: https://www.trustpilot.com/review/lazyapply.com
- [A2] Do AI auto-apply bots work (vendor): https://www.hiration.com/blog/ai-auto-apply-bots/
