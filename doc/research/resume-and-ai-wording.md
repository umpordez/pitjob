# Resume review and AI-wording research

Researched 2026-12-15. Web sources, 2024-2026 preferred. Evidence labels used throughout:
**[S]** study or primary documentation, **[V]** vendor/career-blog (has a commercial interest), **[P]** single practitioner, **[I]** my inference, not sourced.

Overall caveat: most resume advice online is vendor content. The primary evidence is thin: one eye-tracking study, a 25-recruiter interview study, a few labor-economics papers, ATS vendor docs, and corpus studies of LLM vocabulary. Treat the rubrics as informed consensus, not measured fact.

---

## A. What screeners look for

### First screen
- Initial screen is seconds, not minutes: ~6 s (Ladders 2012, 30 recruiters) and 7.4 s (Ladders 2018). Attention goes to name, current and previous title/company, dates of both, education; the rest is a keyword scan. Layouts with clear section and job headers, bold titles and bullets did best; multi-column clutter and long sentences did worst. [S, old, small] https://www.hrdive.com/news/eye-tracking-study-shows-recruiters-look-at-resumes-for-74-seconds/541582/ , https://www.bu.edu/com/files/2018/10/TheLadders-EyeTracking-StudyC2.pdf
- Recruiters compare the resume against the job description and the hiring manager's list; hiring managers read more flexibly. A resume that does not show a clear fit for *this* role is rejected by omission. [P, Orosz] https://www.freecodecamp.org/news/how-to-write-a-developer-resume-recruiters-will-read/
- What 25 US recruiters said they value (share mentioning): clear skimmable structure 92%, relevant experience and skills 88%, natural keyword use 76%, short bullets 72%, simple consistent formatting 68%, one to two pages 64%, measurable achievements 52%. Turn-offs: graphics-heavy design 20%, 7-8 page resumes 8%, oldest-first ordering 8%. [V, n=25] https://enhancv.com/blog/does-ats-reject-resumes/

### Content rules (Orosz, after reviewing 200+ developer resumes) [P]
https://threadreaderapp.com/thread/1266449238126399491 , https://www.freecodecamp.org/news/how-to-write-a-developer-resume-recruiters-will-read/
- Page one must make these findable: languages/technologies, titles and companies, dates (they signal years of experience), location.
- Results and specific contribution, not duties ("Company X, worked on System X" is the anti-pattern).
- Bullet formula (Google XYZ): "Accomplished {impact} as measured by {number} by doing {specific contribution}". Wording need not match literally. Active verbs, not "-ing" forms. Technologies at the end of the bullet.
- Metrics that count for engineers: team size, latency/SLA before and after, coverage before and after, revenue, users, installs, tickets.
- No photo, birth date, marital status (also for EU roles). Avoid Europass.
- Cut old or irrelevant material (15-year-old projects, early internships). No tiny fonts to force one page.
- Do not list weak skills ("novice in X"). Any listed skill is fair game in the interview.
- Links only if they help; link the one or two best things, not a homepage; a half-built portfolio is worse than none (also https://wellfound.com/blog/stop-overthinking-ai-what-recruiters-actually-see-when-you-apply [P]).
- Use the date format of the target country. Fix spelling; a misspelled email has cost a candidate the job (Wellfound).
- Keep a master resume; per posting, trim and reorder rather than rewrite.

### Length, summary, skills
- Length: one to two pages is the recruiter consensus (64% in the Enhancv interviews); two pages is normal for 10+ years. No source supports a hard one-page rule for seniors. [V]
- Summary: optional; if present, 2-3 factual lines (role, years, domain, stack, location/time zone). It must not read like a cover letter. Generic summaries are the top-cited AI tell (section B). [P] https://relocateme.substack.com/p/how-to-prepare-a-strong-tech-resume
- Skills: one grouped list on page one, ordered by relevance to the posting, no self-rating bars. [P, Orosz]

### Senior / staff specifics [V, converging advice, no hard data]
https://www.techinterview.org/post/3233474617/staff-principal-engineer-resume/ , https://www.designgurus.io/answers/detail/staff-resume-bullet-formula
- Staff resumes fail when they are "senior bullets, but more". Readers look for scope: systems owned, scale, decisions other teams followed, multi-quarter work, cross-team influence, mentoring.
- Bullet shape: verb + scope + team/business impact + metric. Put the widest-scope bullet first in each role.
- Every number must survive ten minutes of questions from a staff engineer.

### Applying from abroad as a remote contractor [mostly I; sources are nearshore vendors]
- What US buyers say they screen on: time-zone overlap (LATAM is 0-3 h from US zones), English proficiency, prior work with US-facing teams, async/distributed experience. [V] https://www.revelo.com/blog/timezone-overlap-why-it-matters-remote-teams , https://www.deel.com/blog/hire-developers-in-latin-america/
- Location line: city, country plus offset and overlap, e.g. "Sao Paulo, Brazil (UTC-3), 9am-5pm ET overlap". Name the time zone in the summary too. [V] https://resumeworded.com/blog/remote-job-resume-post
- Work authorization: keep it to one line and use identical wording on the resume and in form answers. [V] https://slategit.com/blog/work-authorization-line-resume-international-students For a contractor abroad the honest framing is engagement model, not US work rights: "Independent contractor based in Brazil; invoices through own company; no visa or sponsorship needed". Never answer "authorized to work in the US" as yes if it is not true: that knockout question is the one real automatic filter (one recruiter estimated it removes ~30% of technical applicants). [I + V] https://enhancv.com/blog/does-ats-reject-resumes/
- English: state a level ("English: fluent, daily use with US teams since 2016") and back it with evidence in the bullets (US clients, written docs, talks). No source found with data on how to phrase it. [I]
- Mark remote roles "(Remote)" next to the title with the employer's country, so US-facing experience is visible in the title scan. [V] https://novoresume.com/career-blog/remote-job-resume
- Recruiters report fraud filters: keep LinkedIn consistent with the resume, avoid VPNs that misstate location. [P] Wellfound link above.

---

## B. Signs of AI-written text

### Best sources
1. Wikipedia, "Signs of AI writing" (WikiProject AI Cleanup, ~15k words, updated through 2026). [S, field guide] https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing
2. Kobak et al., excess vocabulary in 15M PubMed abstracts: 379 excess style words in 2024 (66% verbs, 14% adjectives); frequency ratios delves 28.0, underscores 13.8, showcasing 10.7; large gaps for potential, findings, crucial; also across, additionally, comprehensive, enhancing, exhibited, insights, notably, particularly, within, intricate. Corpus-level only: it cannot flag an individual text. [S] https://arxiv.org/html/2406.07016v5
3. Juzek and Ward, "Why does ChatGPT delve so much?": 21 focal words: delve(s/d/ing), showcasing, showcases, boasts, underscore(s/ing), comprehending, intricacies, intricate, surpassing, surpasses, garnered, emphasizing, realm, groundbreaking, advancements, aligns. [S] https://arxiv.org/html/2412.11385v1
4. Pangram, per-10k-word rates, human vs AI: markdown 12x, AI phrases 12x ("delve into" 45x, "In today's fast-paced world" 35x, "crucial to note that" 22x, "navigate the tapestry of" 18x), em dashes 10x (OpenAI 9x, Anthropic 7x, Gemini 3 Pro 0.7x), bullet lists 9x, triads 4x, "not just X but Y" 3x, arrows and unusual Unicode 3x. [V, detector vendor with data] https://www.pangram.com/signs-of-ai-writing
5. Enhancv, signs of an AI-generated resume (resume-specific list). [V] https://enhancv.com/blog/signs-of-ai-generated-resume/

### Wikipedia's categories that transfer to resumes
- Inflated significance: "stands/serves as", "is a testament", "plays a crucial/pivotal/vital/key role", "underscores/highlights the importance", "evolving landscape", "setting the stage for".
- Trailing "-ing" analysis: ", highlighting/underscoring/emphasizing/ensuring/reflecting/contributing to/fostering/enhancing/showcasing ...". In a resume this is the "..., ensuring scalability and reliability" tail.
- Copula avoidance: "serves as / functions as / represents / boasts / features / offers" where "is" or "has" would do.
- Negative parallelism: "not only ... but also", "it's not just X, it's Y", "it's not X, it's Y", "no X, no Y, just Z", "not X, but Y", "Y rather than X".
- Rule of three: "adjective, adjective, adjective" and "short phrase, short phrase, and short phrase".
- Vocabulary by era. 2023 to mid-2024: additionally, boasts, bolstered, crucial, delve, emphasizing, enduring, garner, intricate, interplay, key, landscape, meticulously, pivotal, underscore, tapestry, testament, valuable, vibrant. Mid-2024 to mid-2025: align with, enhance, fostering, highlighting, showcasing. Mid-2026 onward (page marks this as weakly sourced): challenge, clearer, dependable, echoed, foster, leverage, matters, multifaceted, practical, prioritize, quietly, steady.
- Formatting: title case headings, heavy bold, inline-header lists ("**Label:** text"), emoji bullets, curly quotes.
- Chat leakage: "I hope this helps", "Certainly!", "Would you like...", "let me know", "here is a ...", placeholders like "[Your Name]", "2025-XX-XX"; letter boilerplate "I hope this message finds you well. I am writing to...".
- Em dash: more frequent than in non-professional human writing, used where a comma, parenthesis or colon would do; only meaningful with other signs. Newer models were tuned away from it.
- Wikipedia's own warnings: signs are descriptive; no single sign proves anything; humans are poor detectors; fixing only the surface signs just makes text harder to detect. NOT reliable indicators: perfect grammar, formal prose, "bland" prose, transition words in isolation.

### The signs are moving (matters for a static regex list)
- A Graphite comparison of 10k articles from a late-2026 model against 10k human ones found em dashes down 99% versus its predecessor (now below the human rate), and new markers instead: dependable 23x, clearer 14x, matters 13x, quietly 11x, practical 11x; "matters because" 146x, "especially valuable" 136x, "this matters" 116x, "builds trust" 83x; plus more commas, longer words, formulaic closers. English only. [V, reported by Fast Company Brasil] https://fastcompanybrasil.com/ia/evite-essas-tres-frases-se-voce-nao-quer-escrever-como-ia/
- Implication: version the word list, keep the em dash rule (old drafts and older models still produce it, and recruiters have learned it), and expect "plain, short, comma-heavy, 'this matters'" prose to be the next tell.

### Resume-specific tells [V, Enhancv + recruiter quotes]
- Every bullet the same shape: power verb + task + percentage. Predictable rhythm.
- Abstract adjectives in place of named tools, projects, obstacles ("missing contextual anchors").
- Perfect mirroring of the job ad that adds no new information.
- Mismatch of voice between resume, cover letter and LinkedIn.
- Career history that is too smooth.
- Random bolding of amounts or job-ad keywords; em dashes.
- Recruiter quote: "I'm seeing a big uptick in the exact same format that I know is coming from ChatGPT."
- Buzzwords named: spearheaded, orchestrated, leveraged, synergy, foster, transformative, deep dive, vibrant, results-oriented professional, game-changer, driven by a passion for, seamlessly, cutting-edge, dynamic, empower, strategic visionary, multifaceted, unwavering commitment, thought leader, at the intersection of.

### How recruiters react (surveys disagree; all vendor-run)
- TopResume, 600 US hiring managers, May 2025: about 1 in 5 would reject an AI-generated resume or cover letter; 33.5% say they spot one in under 20 s; 40% accept only light use such as proofreading. https://topresume.com/career-advice/ai-in-hiring-survey
- CV Genius, 625 hiring managers: 80% dislike AI-generated applications, 74% say they can spot them, 57% less likely to hire. (Source of the "74% / 57%" figures repeated in Brazilian press.) https://www.blackenterprise.com/hiring-managers-reject-ai-generated-job-applications/amp/
- Zety, 500 HR managers: 58% consider AI use ethical; 26% less likely to interview heavy users. https://zety.com/blog/hr-and-ai-recruitment
- Greenhouse 2026 report (via Enhancv): 91% of US hiring managers have caught or suspected AI-driven misrepresentation.
- Academic: on Freelancer.com, after an AI cover-letter tool launched, the link between letter tailoring and callbacks fell 51%; employers shifted to other signals. [S] https://arxiv.org/html/2509.25054v1 . Tilburg field experiments: LLMs raise letter quality but not interview invitations; recruiters told about LLM use value good human-written letters more. [S] https://research.tilburguniversity.edu/en/publications/labor-market-signals-the-role-of-large-language-models-2/
- Reading: generic polish no longer signals anything; specific, checkable detail is what still carries signal. Stated tolerance is for editing, not for generation.

---

## C. Prompting an LLM to review or rewrite without inventing facts

- Measured failure modes in resume rewriting ("Grounded Optimization", arXiv 2607.01457, 25 synthetic resumes, 3 LLMs): content fabrication, anachronistic technology injection (a tool that did not exist in that job's years), cross-domain terminology contamination, structural mutation (roles, dates, order changed). Undefended baselines: 2.48 to 5.36 detected hallucinations per resume; with layered defenses 0.04 to 0.24. Prompt-level grounding alone reached zero only at low temperature on a strong model; otherwise deterministic checks were needed. [S, preliminary] https://arxiv.org/abs/2607.01457
- ResumeFlow scores "content preservation" by token overlap and embeddings; that cannot see an invented number. [S] https://arxiv.org/pdf/2402.06221
- A practitioner's tailoring tool "added metrics and sometimes hallucinated skills entirely" until an LLM-judge loop was added. [P] https://dev.to/azeezroheem/improving-ai-resume-matching-with-prompt-iteration-737-to-83710-411p
- Anthropic's hallucination guidance: allow "I don't have enough information"; extract word-for-word quotes first and reason only from them; after drafting, find a supporting quote for each claim and retract claims with none; restrict to the provided document. [S] https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations
- LLM-as-judge is the faithfulness metric best correlated with human judgement. [S] https://arxiv.org/pdf/2501.00269

---

## D. Tailoring honestly

Works:
- Start from a master resume; cut, reorder bullets and skills so the posting's priorities come first; add true examples that match stated requirements. [P, Orosz]
- Use the posting's own terms for things you really did (exact job title, "PostgreSQL" vs "Postgres"). Greenhouse highlights "exact" and "similar" keyword matches for the reviewer. [S] https://support.greenhouse.io/hc/en-us/articles/41396009937307-Talent-Matching
- Evidence next to each must-have: Ashby's AI marks each employer criterion meets / does not meet / undecided with a citation to a resume line, and employers are told to split compound requirements into separate checks. So one clear line per requirement beats a keyword cloud. [V citing Ashby docs] https://enhancv.com/blog/how-does-ashby-work/
- Apply early: 52% of recruiters said it helps; some pause postings at ~500 applicants. [V]

Backfires:
- White-text keywords or hidden prompts: parsing strips formatting, so the text shows; recruiters read it as gaming and disqualify. [V, P] https://builtin.com/articles/hidden-ai-prompts-in-resume , https://fortune.com/2024/12/05/job-applicants-white-font-hack-hr-applications/
- Pasting the job description, or a skills list with every keyword: semantic matching makes exact stuffing pointless, and each listed skill can be probed. "Perfect alignment with the ad and no original information" is itself an AI tell. [V]
- Claiming skills or metrics you cannot defend in ten minutes of questions.
- Many near-identical tailored applications in one session (interview rate reported falling from ~4% to 0.2% after 50+). [P, via Enhancv]

---

# Deliverable 1. Reviewer rubrics (paste into prompts)

Shared preamble for all three:
```
You review one resume for one target (role, seniority, market). Report only problems you can point at.
Each finding must contain a "quote" copied character-for-character from the resume (max 25 words).
If the problem is an omission, set quote to "" and name the section where the missing item belongs.
Never invent facts, numbers, employers, tools or dates. In "fix", when a fact is missing, write a
placeholder in [brackets] and say what the candidate must supply, e.g. "[p95 latency before/after]".
No generic advice. A finding that would apply unchanged to any resume is invalid: drop it.
Severity: high = likely causes a reject in the first screen; medium = weakens a real strength;
low = polish. At most 12 findings, ordered by severity. If the resume is fine on a check, say nothing.
```

### Recruiter (non-technical, 10-second screen, checks fit against the posting)
1. Can I state target role, seniority and years of experience from the top third of page one, without reading bullets?
2. Is the location line complete: city, country, UTC offset, overlap hours with the employer's time zone?
3. Is the engagement and authorization status stated in one line, true, and worded the same way it will be answered in forms (contractor abroad, no sponsorship needed)?
4. Is the English level stated and supported by evidence in the experience (US clients, docs, talks)?
5. Is experience in reverse chronological order with company, title and month/year dates on one scannable line per role? Any unexplained gap over 6 months or overlapping dates?
6. Do the titles show progression, and does the most recent title match or map clearly to the posting's title?
7. Are the posting's must-have skills present using the posting's own terms, each backed by a bullet and not only by the skills list?
8. Is the length one to two pages, with the last 5-7 years getting most of the space and older roles compressed?
9. Does the summary (if any) contain facts only: role, years, domain, stack, location? Flag any sentence that could sit on another candidate's resume.
10. Is the layout parse-safe: single reading order, standard section names (Experience, Skills, Education), contact details in the body not the page header, text not images?
11. Are email, phone with country code, LinkedIn and GitHub present, spelled correctly, and consistent with each other?
12. Anything that should not be there for a US/international reader: photo, age, marital status, ID numbers, full street address?
13. Any typo, mixed date format, mixed language, or inconsistent tense?
14. Does anything read as machine-generated or as a mirror of the job ad (identical bullet shapes, buzzword summary)? Quote it.

### Hiring manager (senior engineer, decides whether to spend an hour interviewing)
1. For each role: can I tell what the system was, its scale (users, RPS, data size, money), and what this person personally owned versus what the team did?
2. Does each bullet state an outcome and how it was measured? Flag duty statements ("responsible for", "worked on", "participated in").
3. Is every number plausible, with a unit, a baseline and a time frame? Flag percentages with no base, round numbers with no source, and any metric the candidate could not defend for ten minutes.
4. Is the technical decision visible: what was chosen, over what alternative, under what constraint? Flag bullets that name a technology without saying what was done with it.
5. Does scope grow across roles (feature, service, system, multiple teams)? For staff-level targets: is there evidence of cross-team influence, technical direction others followed, multi-quarter work, mentoring?
6. Is the widest-scope, most relevant bullet first in each role, and are there no more than about 5 bullets per recent role?
7. Is the skills section consistent with the experience? Flag skills with no supporting bullet, tools that are dated for the claimed period, and laundry lists.
8. Are verbs honest for the described work? Flag inflation ("architected" for a config change, "led" with no team size, "spearheaded").
9. Is there evidence of working in production: incidents, on-call, migrations, deprecations, cost, reliability numbers?
10. Is there evidence of remote and async work with US or international teams (written design docs, reviews, overlap hours)?
11. Does anything contradict itself (dates versus years claimed, title versus scope, stack versus era)?
12. Do the links hold up: is each linked repo or article something worth two minutes, and is it clear what to look at?
13. Which three questions would I ask first in the interview? If a bullet invites a question the resume makes hard to answer well, flag it.
14. What is missing for this posting's top three requirements? Name the requirement and where evidence should appear.

### Editor (plain-language line editor; does not judge career content)
1. Can any word, clause or bullet be deleted with no loss of fact? Quote the removable part.
2. Does each bullet start with a past-tense verb (present for the current role) and hold one idea in at most two lines?
3. Are bullet shapes varied? Flag three or more consecutive bullets with the same skeleton (verb + object + ", resulting in N%").
4. Flag trailing "-ing" tails that add no fact (", ensuring scalability", ", enhancing collaboration", ", driving innovation").
5. Flag AI-associated vocabulary and stock phrases (see detector list); propose the plain word.
6. Flag adjectives and adverbs that assert quality instead of showing it (robust, seamless, scalable, significantly, successfully) unless a number or named mechanism follows.
7. Flag triads used for rhythm ("fast, reliable, and scalable") where the items are not three separate facts.
8. Flag "not only X but also Y", "it's not X, it's Y", "from X to Y" ranges that are not real ranges.
9. Punctuation: em dashes, semicolons, colon-led labels inside bullets ("Impact: ..."), curly quotes, arrows, emoji, mid-sentence bold.
10. Consistency: tense, person (no "I" or "we" unless used throughout), serial comma, capitalization of technologies (PostgreSQL, JavaScript, macOS), number format, date format, hyphenation.
11. Flag nominalizations and passive voice that hide the actor ("implementation of X was carried out").
12. Flag jargon or internal names a reader outside the company cannot decode.
13. Flag anything that reads as translated (false cognates, Portuguese word order, "actual" for "current").
14. Does the fix keep the candidate's own words where they were already plain? Do not replace a plain word with a fancier one.

---

# Deliverable 2. Detector list

Scoring advice: no single hit means anything (Wikipedia, Pangram). Score by density per 100 words and by co-occurrence; show hits as "worth a look", never as "AI detected". Tier A = strong (corpus study or 2+ independent lists); B = supported by one list or by consensus; **FP** = high false-positive risk in technical resumes, so count only when repeated or when no number/mechanism follows in the same bullet.

## English (about 85 entries)

**Verbs**
A: delve, underscore, showcase, foster, garner, bolster, boast, spearhead, orchestrate, embark, navigate (figurative), elevate, harness, unlock, empower, revolutionize, cultivate, champion
B / **FP**: leverage, streamline, enhance, optimize, facilitate, align (with), drive (results/innovation), ensure, utilize, pioneer

**Adjectives and adverbs**
A: pivotal, crucial, intricate, vibrant, meticulous(ly), seamless(ly), groundbreaking, transformative, multifaceted, cutting-edge, unwavering, dynamic, invaluable, noteworthy, ever-evolving, holistic, visionary
B / **FP**: robust, comprehensive, scalable, innovative, key, critical, strategic, significant(ly), effective(ly), efficient(ly), successfully, notably, particularly
New (2026 models, single source): dependable, practical, quietly, steady, clearer

**Nouns**
A: tapestry, landscape (figurative), realm, testament, synergy, intricacies, interplay, game-changer, thought leader, cornerstone, journey (figurative)
B / **FP**: insights, advancements, stakeholders, best practices, solutions, initiatives, ecosystem, deep dive

**Phrases**
A: "plays a (crucial|pivotal|vital|key) role", "a testament to", "stands as", "serves as", "at the intersection of", "in today's (fast-paced|digital|ever-evolving) world", "proven track record", "results-(driven|oriented)", "passion for", "passionate about", "driven by a passion", "commitment to excellence", "unwavering commitment", "wealth of experience", "attention to detail", "navigating the complexities of", "the evolving landscape", "valuable insights", "align(s|ed) with", "cross-functional collaboration" (**FP**), "end-to-end" (**FP**), "it's (important|worth|crucial) to note", "this matters because" (new)

**Openers** (summary, cover letter, answers)
A: "(Results-driven|Dynamic|Innovative|Seasoned|Highly motivated|Passionate|Accomplished) <role> with N+ years", "I am writing to express my (interest|enthusiasm)", "I hope this (message|email) finds you well", "I am (excited|thrilled) to apply", "As a <role> with", "With over N years of experience", "Certainly!", "Here's a", "Additionally,", "Moreover,", "Furthermore,"

**Closers**
A: "I am confident that my (skills|experience)", "I look forward to the opportunity to", "Thank you for (your time and consideration|considering my application)", "I would welcome the (chance|opportunity) to discuss", "make a meaningful (impact|contribution)", "In (summary|conclusion),", "Overall,", "eager to (contribute|bring)", "I hope this helps", "let me know if"

**Structures (JS regex, flags `gi` unless noted)**
```
em dash (any, spaced or not)        /\s?[—–]\s?/g                       count per 100 words; >=1 in a resume bullet is worth flagging
double hyphen as dash               /\s--\s/g
not only / but also                 /\bnot (only|just|merely)\b[^.;\n]{1,80}\bbut( also)?\b/
it's not X, it's Y                  /\b(it'?s|this is|that'?s|is) not (just |merely |about )?[^.,;\n]{1,60}[,;] ?(it'?s|but|it is)\b/
no X, no Y, just Z                  /\bno [^,.\n]{1,30}, no [^,.\n]{1,30}[,.] (just|only)\b/
more than just                      /\bmore than (just|simply)\b/
trailing -ing tail                  /,\s(ensuring|enabling|resulting in|leading to|driving|enhancing|improving|fostering|highlighting|showcasing|demonstrating|contributing to|allowing|reflecting|underscoring|emphasizing)\b/
triad                               /\b[\w-]+, [\w-]+,? and [\w-]+\b/   FP: real lists of technologies; flag only when >=2 per 100 words or items are adjectives/abstract nouns
adjective triad                     /\b\w+(ive|ous|able|ful|ent|ant|ic), \w+(ive|ous|able|ful|ent|ant|ic),? and \w+/
false range                         /\bfrom [^,.\n]{3,40} to [^,.\n]{3,40}\b/   FP: "from 4s to 300ms" is good; skip when digits present
colon label inside a bullet         /^\s*[-*•]?\s*\*{0,2}[A-Z][\w &/-]{2,30}:\*{0,2}\s/m
markdown bold leak                  /\*\*[^*\n]+\*\*/
whether you're                      /\bwhether (you'?re|you are|it'?s)\b/
ability to                          /\b(proven|demonstrated|strong) ability to\b/
copula avoidance                    /\b(serves?|stands?|functions?|acts?) as (a|an|the)\b/
uniform bullet shape (code, not regex): tokenize each bullet's first word and ending; flag when >=70% of bullets in a role end in ", <-ing> ..." or "by N%" or share the same first-word suffix and the length std-dev is under ~3 words
curly quotes, arrows, emoji         /[“”‘’→✅🚀✔]/g                      low weight; word processors also produce curly quotes
```

## Brazilian Portuguese (about 45 entries)

Sourcing is thinner than English: no corpus study of PT-BR was found. Tier A = named in a Brazilian source; Tier C = calque of a Tier-A English marker, plausible but not independently sourced. Sources: Exame https://exame.com/tecnologia/examelab/como-saber-se-um-texto-foi-feito-por-inteligencia-artificial/ ; IA Ed Praxis https://iaedpraxis101.substack.com/p/texto-chocho-como-identificar-a-escrita ; Undetectable (vendor) https://undetectable.ai/blog/br/?p=13687 ; resume cliche guides https://www.napratica.org.br/as-melhores-e-piores-expressoes-para-colocar-no-curriculo/ , https://www.vagas.com.br/blog/ . Detectors perform poorly on Portuguese (high false positives): https://sol.sbc.org.br/index.php/wics/article/download/35937/35724

**Conectivos e aberturas (A)**: "além disso", "por conseguinte", "em suma", "concluindo", "em conclusão", "diante do exposto", "vale ressaltar (que)", "é importante notar que", "é importante observar que", "com isso dito", "por outro lado" (**FP**), "como resultado" (**FP**), "outro fator importante a ser considerado", "vamos dar uma olhada mais de perto", "espero que esta mensagem o encontre bem"
**Palavras (A)**: crucial, fundamental (**FP**), insight(s), mergulhar (figurado), meticuloso, dinâmico, inovador, transformador, envolvente, fascinante, disruptivo, poderoso, eficiente (**FP**)
**Frases feitas (A)**: "desempenha um papel (crucial|fundamental)", "destaca a importância de", "ressalta a necessidade de", "é por isso que ... é tão importante"
**Clichês de currículo (A, anteriores à IA mas amplificados por ela)**: proativo, motivado, "orientado a/para resultados", "foco em resultados", "pensar fora da caixa", "perfil dinâmico", "apaixonado por" , "sólida experiência", "vasta experiência"
**Calques (C)**: alavancar, impulsionar, fomentar, potencializar, robusto (**FP**), abrangente, "soluções inovadoras", "de ponta", "cenário em constante evolução", "no mundo acelerado de hoje", "um testemunho de", "histórico comprovado", "navegar pelas complexidades", "garantindo (escalabilidade|qualidade)" como cauda de gerúndio
**Estruturas (A, Exame)**:
```
não é X, é Y            /\bnão (é|se trata) (apenas |só |somente )?[^.,;\n]{1,60}[,;] ?(é|mas|e sim)\b/i
não apenas / mas também /\bnão (apenas|só|somente)\b[^.;\n]{1,80}\bmas (também|sim)\b/i
trio                    /\b[\wÀ-ú-]+, [\wÀ-ú-]+ e [\wÀ-ú-]+\b/        mesma ressalva de FP do inglês
cauda de gerúndio       /,\s(garantindo|assegurando|permitindo|resultando em|promovendo|impulsionando|contribuindo para|otimizando|demonstrando|destacando)\b/i
travessão               /\s[—–]\s/                                    FP maior em PT: o travessão é pontuação normal de aposto e diálogo
vírgula antes de "e" em enumeração  /, [\wÀ-ú-]+, e [\wÀ-ú-]+/i       (vírgula de Oxford, decalque do inglês)
Maiúsculas De Título    /^(?:[A-ZÀ-Ú][\wà-ú]+ ){3,}/m
```

---

# Deliverable 3. Prompt-design recommendations

Reviewers
1. Make the quote verifiable in code: after the model answers, check `resume.includes(quote)` (after whitespace and quote-mark normalization). Drop or retry findings whose quote is not found. This is the cheapest guard against hallucinated findings.
2. Two-step inside one call: "First list the exact quotes you will comment on. Then write findings that reference only those quotes." (Anthropic quote-grounding.)
3. Give each reviewer a persona with a goal and a time budget, plus the target posting or market. A reviewer with no target produces generic advice.
4. Ban generic output explicitly, with a test: "If this finding would be true of most resumes, delete it." Add 2-3 bad examples ("add more metrics", "use action verbs") and 2-3 good ones.
5. Require the fix to be the rewritten text itself, not advice. Missing facts become `[bracketed questions]` for the candidate; the UI can turn those into a form.
6. Allow "no findings" and cap the count. A forced quota produces invented problems.
7. Forbid praise and summaries; they dilute findings. Ask for severity with a stated criterion (first-screen reject / weakens a strength / polish).
8. Keep the three reviewers disjoint: tell each what is out of scope ("editor: do not comment on career content") to cut duplicates, then dedupe by overlapping quote spans in code.
9. Pass the deterministic detector's hits to the editor as input ("these spans matched; confirm or dismiss each") so the model explains them instead of rediscovering them.
10. Run at low temperature; for high-severity findings, a second pass asking "is this quote really in the text and does the problem follow from it?" removes most false ones (best-of-N / self-verification).
11. Tell the reviewer the candidate's context once (where they live, kind of contract, target markets, seniority) so it stops flagging intentional choices.

Rewrites ("remove AI wording", "tighten")
1. State the invariant first: "Every number, date, employer, title, tool name and proper noun in the output must appear in the input. Add none. Remove none unless asked."
2. Enforce it in code: extract numbers, dates and capitalized or technical tokens from input and output; any token new in the output fails the rewrite. Also check section count, role count and order are unchanged (the paper's "structural invariant").
3. Check anachronisms deterministically if a tool-release table is available (tool named in a role that ended before the tool existed).
4. No verb inflation: "Do not replace a verb with a stronger one. 'Helped migrate' must not become 'led the migration'." Give a short ladder of forbidden upgrades (helped > led, used > architected, fixed > re-engineered).
5. Keep voice: "Change the fewest words that fix the problem. Keep the candidate's sentence order and their plain words. Do not make it sound more professional." Show the diff in the UI and reject rewrites whose edit distance is above a threshold for "remove AI wording".
6. Replacement rule for flagged words: prefer deletion, then a plain word, then a concrete fact already in the same bullet. Never swap one flagged word for a synonym from the same list (delve > dive into).
7. Do not let the fix create a new tell: no em dashes, no triads, no "-ing" tails, no "not only", vary bullet length. Run the detector on the output and retry if the hit count did not go down.
8. "Tighten" needs a budget and a floor: "cut at least 15% of words; never cut a number, a named system or a scope statement".
9. Keyword tailoring is a separate, explicit mode: only reorder and re-term facts already present; list posting requirements with no evidence as gaps for the user, never fill them.
10. Evaluator pass (LLM judge) with one question: "List every claim in the rewrite not supported by the original. Quote both." Any hit blocks the rewrite.
11. Return rewrites per bullet with the original alongside, so the user accepts or rejects each one. Whole-document rewrites are where structure mutates.
12. Language: rewrite in the language of the input; never translate silently; for PT-BR use the PT list and do not import English punctuation habits.

---

# Deliverable 4. ATS facts vs myths

| Claim | Verdict | Source |
|---|---|---|
| "75% of resumes are rejected by the ATS before a human sees them" | Myth. No research behind it; traced to a 2012 vendor pitch (Preptel). In interviews, 92% of 25 recruiters said their ATS does not auto-reject on content or format. | https://enhancv.com/blog/does-ats-reject-resumes/ , https://blog.theinterviewguys.com/?p=1967 [V, small n] |
| The ATS never rejects automatically | Also wrong. Knockout questions (work authorization, location, required degree) do reject, and all recruiters with the feature use it. 2 of 25 had score-threshold auto-reject configured (Bullhorn, BambooHR). | same Enhancv study |
| Greenhouse scores and rejects by keyword | Greenhouse Talent Matching compares the parsed resume to an employer calibration (4-6 weighted skills, optional years, industries, titles), sorts into Strong / Good / Partial / Limited / Needs manual review, highlights exact and similar keyword matches, and "does not automatically advance or reject candidates". | https://support.greenhouse.io/hc/en-us/articles/41396009937307-Talent-Matching [S] |
| Ashby ranks candidates with AI | Ashby's AI marks each employer-defined criterion as meets / does not meet / undecided with a citation to the resume; no ranking or numeric score; a human decides; recruiters see the original file. | https://enhancv.com/blog/how-does-ashby-work/ [V citing Ashby docs] |
| Workday grades candidates | Workday HiredScore assigns an A-D grade with a rationale; recruiters describe using rankings to order review, not to skip it. | https://www.metaview.ai/resources/blog/ai-resume-screening-tools [V], Enhancv study |
| Recruiters rely on the match score | 44% have a fit score; 36% use it as a guide and still check; 8% use it decisively; 56% ignore it or lack it. | Enhancv study |
| Rejection is usually the software | It is usually volume and timing: 2,000+ applicants for remote engineering roles; postings paused at ~500; first-come review is common. | Enhancv study; https://news.clearancejobs.com/2026/07/29/recruiters-reveal-ats-doesnt-kill-your-resume-its-overwhelming-volume/ |
| Two-column layouts get rejected | Not rejected, but reading order can scramble: a sidebar interleaved into work history in one extraction test (score 100 > 85). Vendors disagree (Enhancv says fine, Jobscan says avoid). Single column is the safe choice. | https://atsverification.com/blog/ats-parsing-benchmark-2026/ , https://www.jobscan.co/blog/resume-tables-columns-ats/ [V, one parser] |
| Contact details in the page header are fine | Risky: repeated headers extracted the email three times and some parsers skip headers as boilerplate. Put contact details in the body. | atsverification link above |
| Creative section names are fine | Minor risk: non-standard headings triggered a parse warning. Use Experience, Skills, Education. | same |
| Em dashes or curly quotes break parsing | No effect in the same test. | same |
| The real parsing failure is rejection | It is corruption: titles attached to the wrong employer, shifted dates. Check by pasting the PDF text into a plain editor and reading the order. | https://dev.to/resumefast/how-ats-resume-parsers-actually-work-a-developers-perspective-5bbc [P] |
| White text with keywords beats the ATS | Backfires: hidden text becomes visible after parsing and recruiters disqualify for it. | https://builtin.com/articles/hidden-ai-prompts-in-resume , https://www.cnbc.com/2023/09/26/tiktok-white-font-resume-trend-drives-recruiter-nuts-its-not-going-to-work.html |
| You need an exact keyword match | Matching is increasingly semantic ("similar keyword matches" in Greenhouse; Ashby "reads like a recruiter"). Use the posting's terms where true; stuffing adds nothing. | Greenhouse doc; Ashby via Enhancv |
| Recruiters read the whole resume | First pass is 6-7.4 s on titles, companies, dates, education. | https://www.hrdive.com/news/eye-tracking-study-shows-recruiters-look-at-resumes-for-74-seconds/541582/ [S] |

## Gaps and weak spots
- No independent, per-vendor parsing benchmark (Greenhouse, Lever, Ashby, Workday) was found; Lever-specific facts are missing entirely.
- No data on how US recruiters read location, authorization or English lines from LATAM contractors; that section is inference plus vendor marketing.
- No corpus study of LLM-overused words in Brazilian Portuguese; the PT list rests on journalism, one educator's newsletter, a vendor blog and calques.
- Recruiter-reaction surveys are vendor-run and disagree (20% to 57% "would reject").
- The Wikipedia page's mid-2026 vocabulary and the Graphite numbers come from single sources and describe a moving target; re-check the list every few months.
- Orosz's book (The Tech Resume Inside Out) was not read directly; his points come from his free article and thread.
