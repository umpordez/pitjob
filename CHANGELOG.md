# Changelog

What changed for whoever uses pitjob, newest first. Releases before
0.8.0 are in `git log`.

## 0.31.0 (2027-01-01)

- A new look: neutral greys with a soft blue, and a letter that is
  easier to read for hours. The other themes keep their colors.
- Less to read: a job shows only what the posting says, the list warns
  only when there is something to check, and the research on a company
  opens with a click.
- Sort by oldest, and the jobs with no date go to the end of both
  orders.

## 0.30.0 (2027-01-01)

- The deep search finds more, in 15 to 30 minutes instead of up to an
  hour, and uses less AI. It skips the jobs you already have before
  checking them.
- A job found on the web whose page cannot be checked only comes in with
  its original, or with a recent date. LinkedIn ones still come in.
- A link that goes through the home page of the site counts as a closed
  job.
- One broken job in a list no longer stops a search from reading the
  rest.
- The terminal says each web search and page Claude Code opens.

## 0.29.0 (2026-12-31)

- A job opens on the right of the page you are in, also in
  Applications, History and the page of a search.
- Long lists have numbered pages, kept in the address: back and forward
  work.
- A job on a site that charges to apply gets no score until its
  original is found.
- The keyboard shortcuts are gone, except Esc and the one that opens Ask
  AI.
- The chat page does not break when you scroll to its end.
- On a Mac or Linux, one command downloads the executable for your
  system. It is in the README.

## 0.28.0 (2026-12-31)

- Each search has a page: click one in Past searches and see every job
  it brought, with what the AI said of each, the sites and the log.
- A job opens with what the AI thinks of it, and a button there scores
  it, or scores it again.
- A job that only names another country loses 8 points, and does not
  stop at 77 anymore. Score the ones you have again to see it.
- A remote job says so, and "Confirm location" is now "Check it takes
  your country".
- A search in the Inbox finds a company however its name is written,
  puts it first, and says in which other folders it is.
- Jobs with no date get one, and the last day to apply, from the page
  of the posting.
- What a posting says is read better: "Europe" and "Golang" were
  missed. The first start reads the jobs you have once more, in about
  half a minute.
- Letters and answers for a form are always in English.
- Ask AI in another job starts a new conversation.
- Every page uses the whole width.
- Dev mode, in Settings, adds Audit to the menu: each request to a site
  and each question to an AI, without the keys.
- Scoring the last job of a list does not say there are no jobs.

## 0.27.0 (2026-12-30)

- Letters and answers show the whole career: the years, the main job and
  the kinds of things built, and not one small project in detail. One is
  told only when the form asks for an example.
- What you ask of a text in the chat ("shorter", "no side projects")
  reaches the AI that writes it.
- The Inbox starts with the likely jobs: fresh, open to where you live,
  with nothing required that you lack, and from a company you have not
  applied to. The score of each job is the same.
- Search every morning: turn it on in Settings, and the first search of
  the day, from 6 on, reads the job sites and the web on its own.
- The web search also looks for companies that hire directly in your
  region, and for startups.
- Companies on Rippling and SmartRecruiters can be followed.
- The same job under "Acme (Globex)" and "Globex (Acme)" is one job.
- Agencies that post a lot can keep their score, in Settings.
- Reminders are gone: the star is enough.

## 0.26.0 (2026-12-29)

- One way to keep a job: the star. It is in every line of the lists and
  at the top of the job, or press F. The job stays where it is, and
  Favorites in the menu has them all. What you had saved is now a
  favorite in the Inbox, and no clean-up archives a favorite.
- An application marked by mistake goes back to the Inbox with one
  click, and no longer counts as sent.
- Fresher jobs: a job found on the web gets its date from the page of
  the posting, and one older than 45 days is left out. The AI that
  searches aims at the last 7 days.
- A new job site: jobdata, with jobs from the career pages of
  companies.
- Jobs marked as inactive leave the Inbox and its first week.
- JobLeads is treated as a site that charges: pitjob looks for the
  original posting, and archives the job when there is none.
- "What to talk about" starts from what the posting asks for.

## 0.25.1 (2026-12-28)

- Moving a job is one click: Saved, Applied, Interview, Offer, Rejected
  and Archived are buttons at the top of it, and each line of
  Applications has its likely next step. Undo is still there.
- When a job gets to an interview, it asks when the next step is. A
  reminder is one click too: tomorrow, in 3, 7 or 14 days, or a date.
- "I got a reply" is also at the top of the job, and has buttons in
  place of the lists.
- In the chat, a text to paste (a letter, a message, the answer to a
  form) comes in a card of its own, with a button that copies only it.
  The assistant writes in the way your profile says you do, and after a
  change it gives the whole text again.
- It installs faster: pitjob is now one package, with all it needs
  inside.
- The code is in new folders, and the texts the AI gets are one file
  each. pitjob works the same.
- The README has new pictures.

## 0.25.0 (2026-12-28)

- Applications shows the time you marked each one as sent, not only the
  day. Latest first puts your favorites on top, then the newest.
- In the Inbox, good jobs in their first week come before the older
  ones, whatever the score. Saved jobs in their first week come right
  after your favorites.
- An agency that posts in bulk, 40 jobs or more in 60 days, loses 18
  points in each. The ones you already have are lowered the next time
  the AI scores a job. Any other agency can now lose its place among
  the good ones too.
- A job whose location names only other countries matches less, so the
  AI spends less time on jobs that cannot hire you. Neighbors in Latin
  America and in Europe lose fewer points.
- Two new job sites: 4 Day Week, and Norte Remoto, with jobs open to
  Latin America.
- Profile has a video where you introduce yourself, like one from Loom.
  Letters and messages give its link, and you copy it with one click
  when you apply. How you write has buttons for the tone.
- The first setup has a new step for the video and the tone.

## 0.24.1 (2026-12-25)

- The executables are made in a simpler way. They work the same.

## 0.24.0 (2026-12-25)

- pitjob runs without Node.js: each release on GitHub now has an
  executable for Windows, Mac and Linux. Download, open the file and
  run it. It still needs PostgreSQL, and helps you get it.

## 0.23.0 (2026-12-24)

- In ChatGPT, Claude and other AI apps that show cards, a practice for
  SayK now comes in a card with Download and Copy, so the AI does not
  have to write the file again. If the app blocks the download, copy
  the text and paste it in SayK, in Import practice.
- After updating, restart pitjob and its tunnel, and refresh pitjob in
  the settings of the AI app, so it finds the card.

## 0.22.0 (2026-12-24)

- The practice for SayK is made in less than half the time: 31 seconds
  in our test, where it took 84. ChatGPT and other AI apps should get
  it in one go, instead of stopping halfway.
- Its questions are closer to the job and to what you have done.
- The file for SayK is now a `.json`, no longer a `.sayk`. In SayK,
  choose it in Import practice. An AI app that cannot attach the file
  gives you the text to copy and paste there.

## 0.21.0 (2026-12-24)

- Some sites show a job and charge for the link to apply, like Hidden
  Jobs and FlexJobs. After a web search, pitjob looks for the original
  posting, on the site of the company or its job board, and puts it in
  place of the paid link. A new job whose original is not found goes to
  Archived. The ones you already have are looked up too, in the next
  web search.
- When you opened a posting is now next to the name of the company, no
  longer between the buttons.

## 0.20.0 (2026-12-24)

- Jobs show until when you can apply, when the posting says it: in the
  list, in Applications and in the page of the job. It turns yellow in
  the last three days, and red once the day has passed. The jobs you
  already have are read too, the first time this version opens.
- The day is also in the spreadsheet, and the assistant and the AI apps
  know it.

## 0.19.1 (2026-12-24)

- ChatGPT, Claude and other AI apps no longer give up on what takes
  long, like a practice for SayK: pitjob answers in 40 seconds at most
  and the app waits for the rest with the new `wait_for`.

## 0.19.0 (2026-12-23)

- Mark a job as a duplicate of another one. It leaves Applications, is
  kept in Archived with a link to the original, and no longer counts as
  one more application.
- Applications shows the jobs you may have applied to twice, with a
  filter for them. The same posting is noticed also when its title
  changes from one site to another.

## 0.18.0 (2026-12-23)

- Find a job in Applications: a search by title, company, skill, place
  or note, filters (favorites, with a reminder, no answer, inactive
  posting, states the pay) and the order you want. They are still
  there when you come back from a job.
- The words for SayK come with their meaning, an example you could say
  and how they sound, in the practice of an interview and as a part of
  their own in "Train in SayK".
- Some of the sentences are about you: your name, your role and what
  you build, from your profile.
- The file for SayK has a new format, the same for an interview and
  for anything else you train, and it needs a SayK that reads it. The
  practices you have were converted, with what you practiced. Their
  words have no meaning yet: "Make another" writes it, and starts the
  count again.

## 0.17.2 (2026-12-23)

- Applications has one line per job, grouped by stage, so many of them
  fit on the screen. The bar with the stages stays in sight: click one
  to go to it, or drop a job there to move it.

## 0.17.1 (2026-12-23)

- When you apply to a job, the same job posted elsewhere leaves the
  inbox with it, also when it is found later. Undo brings all of them
  back, and the AI does not take them as jobs you did not like.

## 0.17.0 (2026-12-23)

- The notes to prepare for an interview start with how it goes, when
  the steps of the company are known: what to have ready for each one,
  and the questions they make likely. The practice for SayK follows the
  same steps. What the posting says comes first.
- The steps of a company show also when it changed its address since it
  joined the list.

## 0.16.0 (2026-12-23)

- A job shows how its company interviews, when it is one of the over
  700 in Hiring Without Whiteboards: a take home, a talk, pairing. The
  list is read once a day.

## 0.15.1 (2026-12-23)

- A job that is gone from InHire is marked as inactive by itself. Its
  page still opens there, so pitjob did not notice.

## 0.15.0 (2026-12-23)

- Mark a job as inactive when its posting is gone and pitjob did not
  notice. It is not the same as dismissing it: the job stays where it
  is, and the AI does not take it as one you did not like. If it opens
  again, mark it as active.
- Filter the jobs by active and inactive. What you marked is also in
  History, with a filter of its own.

## 0.14.0 (2026-12-23)

- A closed job is seen in more cases: when its page still opens but
  says the job is closed, in English, Portuguese or Spanish, and when
  the site itself is gone. What a web search finds is checked before it
  comes in, and links are now checked while pitjob is open, not only at
  the end of a search. Sites that refuse programs, like LinkedIn, still
  cannot be checked.
- A job posted over a year ago stays out of the inbox. The next search
  archives the ones you have there. What you saved or applied to stays
  where it is.
- Follow companies on Teamtailor and Manatal, by name or by link. Six
  that hire in Latin America join the starting list.
- Get on Board now brings the remote jobs open only to some countries,
  when yours is one of them, and Himalayas is searched for your
  country.
- Jobs from Workable show the day they were published. They showed the
  day they were created, which can be months before.
- Guides has only links that are current: out went the old ones, and in
  came the coding interview with an AI, taxes in Brazil for who works
  for a company abroad, and the fake recruiters whose coding test
  steals passwords.

## 0.13.0 (2026-12-23)

- `pitjob` starts its two apps, the site and the jobhunter, side by
  side, and the terminal shows what both do. The site used to start the
  jobhunter hidden, with its log in a file.
- Ctrl+C now stops both, and the search that is running with them. What
  it found is kept. To close the site and let a search go on, run
  `pitjob site` and `pitjob jobhunter` apart, as before.
- The jobhunter logs each step of a search: every site it reads, how
  many jobs came, what failed.

## 0.12.1 (2026-12-23)

- The terminal now shows one line for each request to the site, the
  jobhunter, `pitjob mcp --http` and `pitjob tunnel`: what was asked,
  how it ended and how long it took, also when it was refused. For your
  AI apps it has only the path or the name of the tool, never what was
  sent. Health checks and the files of a page show only when they fail,
  or with `DEBUG=1`.
- A request with a broken body no longer leaves a piece of that body in
  the terminal.

## 0.12.0 (2026-12-23)

- Train in SayK with any assistant: copy a request filled with the job
  or the text, your resume and your saved answers, paste it in ChatGPT,
  Claude or another, and SayK imports what it answers. It works with no
  AI set up in pitjob, and your AI app over MCP can write it too.
- Before you download or copy a practice, open each part and leave out
  what you do not want. The practice of a whole interview can now be
  copied too, and each saved answer has its own button in Answers.
- An interview made for SayK could have a sample answer too short for
  it, and then SayK refused the whole file. Those are left out. A file
  you already have that SayK refuses needs "Make another".

## 0.11.0 (2026-12-23)

- `pitjob tunnel`: use your pitjob from ChatGPT and claude.ai in the
  browser, on macOS and Linux, with nothing to install and no port open
  at home. It asks which way the first time. For ChatGPT, the tunnel of
  OpenAI, with no public address. For any app, your own server over
  `ssh`, or Pinggy and localhost.run to try it now. Where there is a
  public address there is always a login: the app gets in only with the
  code your terminal shows, and only reads unless you check the box to
  let it change things. `--forget` disconnects every app.
- `pitjob mcp --read-only`: your AI app only reads what is saved.

## 0.10.1 (2026-12-23)

- A search was leaving good jobs unread. A posting that names only one
  or two technologies, all yours, counted less than one that names
  none, and "Fullstack" or "NodeJS" in a title did not count as "Full
  Stack" or "Node.js". Both are fixed, and the next search reads the
  jobs that were left out.
- Less text on the screen: the lines that only repeated what a title or
  a button already says are gone, in the Inbox and on most pages.

## 0.10.0 (2026-12-23)

- "Train in SayK", next to every text pitjob writes and your saved
  answers: the AI turns it into questions, sentences, Sprint lines,
  mistakes and sounds to practice out loud on your phone. Pick only the
  parts you want, then download the file or copy it. The assistant and
  your AI app can do it too. It needs SayK 0.1.2.

## 0.9.0 (2026-12-23)

- "I got a reply", in Applications and in the notes of each job: paste
  what the company wrote and the AI says what it is, finds the job, also
  one you never marked as sent, and proposes where it goes. You check
  it and save. An interview brings a reminder and an answer to send, a
  rejection brings the best jobs still in your Inbox. The message stays
  with the job. The assistant and your AI app can do it too, and
  Applications shows how long companies take to answer.
- `pitjob mcp` now runs on the official MCP SDK, and speaks the version
  of July 2026 and the ones before it, so new and old AI apps connect.
  It tells the app which tools only read, which write over something
  and which go out to the web, so it knows when to ask you first.
- What `pitjob mcp --help` gives to paste also works when pitjob runs
  from its source code: it failed in an app opened from another folder.
- An AI app cannot save a job from a link that carries your name or
  your email.
- Guides, a new page in the menu: where to start in pitjob, how to
  practice the interview (SayK included), guides on working for a
  company abroad, where else to look and communities. It shows what
  is in your language, in English, and what is for Brazil if you live
  there.
- A new job site, ProgramaThor, for who lives in Brazil, and three more
  Vagas BR repositories on GitHub: DevOps, data science and Python.
- A good remote job whose only place is a country where you do not live
  is shown as a "maybe", with what to confirm, below the ones that say
  they hire where you are. The same kind of posting used to come out as
  a "go" or as a "no". It is a "no" only when the posting rules you
  out, which includes a list of countries or states without yours. Jobs
  that already have a score keep it until you score them again.
- What to paste in your AI app now comes with the whole paths of your
  computer, in `pitjob mcp --help` and in Settings. The short
  `"command": "pitjob"` was not found by an app opened from the Dock,
  like Claude Desktop with Node from nvm, and neither was `npx`.
- Settings puts the `--db` of the site in what you copy, so the AI app
  reads the same database you see. Before, it could open another one
  and find no jobs.
- `pitjob mcp --http` says what is wrong with the database and stops,
  where it used to start and fail on every request. A `--db` that is
  not an address is said to be that, not "PostgreSQL is not answering".
- An AI app that asks for a search with no resume in pitjob is told
  what to do next. Claude Code as the AI of pitjob is found also when
  the AI app that runs `pitjob mcp` has a short PATH.
- The README and Settings say which apps work (Claude, Cursor, Codex
  and others on your computer) and which cannot reach it (ChatGPT and
  claude.ai in the browser), with things to ask.
- A page of another site, open in your browser, can no longer ask
  pitjob for anything: every request says where it comes from, and a
  body is taken only as JSON. Before, it could stop a search, start a
  chat or spend a call to your AI, though never read your data.
- A link whose name leads to this computer or to your network is not
  read any more, also after a redirect.
- The pages of the app run only the scripts of pitjob, and cannot be
  shown inside another site.
- A posting cannot pass for the end of itself in what the AI reads, and
  a link that is not `http` or `https` is not shown as one.
- An API key that an AI repeats in its error is cut out before the
  error is shown or logged.
- A job site that answers without end is given up on at 30 MB.
- An empty score, an empty cell and a range of pay are written with a
  plain hyphen. The README is a third shorter: what `--help`, `doctor`
  and the app already say is no longer repeated there, and its pictures
  show the app as it is now.

## 0.8.1 (2026-12-22)

- The app, the assistant and an AI app over MCP now write the same
  line in the history of a job and ask for the same rematch: they had
  started to differ.
- Nothing else changes in what it does. The code has no comments any
  more (lint refuses them), and the documentation is this file,
  `README.md` and `AGENTS.md`.

## 0.8.0 (2026-12-22)

- `pitjob mcp`: pitjob for the AI app you already use (Claude, ChatGPT,
  Cursor, Gemini), over stdio or at an address with `--http`. It gets
  the tools of the assistant and four more: read and change the
  profile, read the answers, keep a text in a job.
- Practice in SayK: the interview of a job as a file to practice out
  loud on the phone, and what was practiced read back, in the Apply
  tab.
- Settings has "Your AI app": what to paste, if the address is on and
  what the AI app can do. A pack made and a practice loaded show in
  the history.
