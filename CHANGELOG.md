# Changelog

What changed for whoever uses pitjob, newest first. Releases before
0.8.0 are in `git log`.

## [Unreleased]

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
