# Changelog

What changed for whoever uses pitjob, newest first. Releases before
0.8.0 are in `git log`.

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
