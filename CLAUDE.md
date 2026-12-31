# CLAUDE.md: rules for the builder

## What this project is
The owner's personal website, bhavyabhati.com. Right now it is one home page. The work here is the **projects
section**: a place where a visitor can use, inspect and understand the owner's two portfolio projects,
agent-ops-harness and spec-rl.

The site is plain files with no server. A visitor cannot run the real systems. They click through **recordings of
real runs**, and everything they see is backed by real exported data.

The full plan is in `docs/PLAN.md`. Tasks are in `docs/tasks/`, one file per task.

## How we work
- A separate planner chat writes the tasks. You build them.
- Do one task at a time. Build only what the task asks for. If you think the task is wrong or missing something, say
  so before building.
- Stop when the task's "Done when" checks pass, then write the report described at the bottom of this file.
- At the end of every task, add a section to `docs/BUILD_LOG.md`, and update `docs/SETUP.md` if a setup step changed.

## The live site
- The site is hosted by GitHub Pages from the `main` branch. **Anything on `main` is live within a minute.**
- Never commit to `main` directly. Work on a branch named for the task, for example `task-001`.
- Do not push and do not merge into `main` unless the owner says **"publish"** in this chat. When he does, merge the
  task branch into `main` and push, then open the live page and check it.
- Never delete or change the `CNAME` file. It connects the domain.
- The home page `index.html` is live and in use. Change it only when a task says so.

## The data is the source of truth
- The site's data lives in `data/harness/` and `data/spec-rl/`. They are copies of the `site_export/` folders of the
  two project repos, made by `scripts/sync_data.py`.
- **Every number, record and quote on the site comes from those files.** Never type a number into a page by hand. If
  the data does not have what a page needs, stop and report. The planner asks the project's builder for it.
- Never edit a file in `data/` by hand. Never edit the two project repos. They are read-only from here.
- Every number a visitor sees can show where it comes from (the file and the task).
- A recording is labelled as a recording. Where a model in a recording is scripted, the page says so.
- Show what really happened, including what went badly. No hype, and nothing staged.

## What must never be on the site
- A key, a token, a password, a webhook address, or the value of any setting.
- A path on the owner's computer, or his user name.
- Text copied from a real vendor's docs page. Vendor name, a link and our own findings only.
- A link to the two code repos. They are private. The site shows data and explanations, not code, unless the owner
  says otherwise.
- The owner's email or phone number.
- Trackers, analytics or any third-party script. Fonts may load from `cdn.jsdelivr.net`. Nothing else loads from
  another site.

## Stack
- Plain HTML, CSS and JavaScript (ES modules). No framework, no build step, no package the site needs at run time.
- Charts and diagrams are drawn in SVG or canvas by small code in this repo.
- Python with `uv` only for the helper scripts and the tests. `pytest` and Playwright for the tests.
- Keep the code small, readable and boring. The owner must be able to explain every file. He knows Python well. Front
  end work is less familiar to him, so when you use something he may not know, explain it in a few simple sentences.

## Design
- The owner wants the site to look professional and current, and to show that he works at the front of this field.
  The design direction is chosen in task 001 and written into `docs/DESIGN.md`. Follow it after that.
- It must work on a phone, by keyboard, and with reduced motion. Text must be readable against its background.
- A link to another website opens in a new tab. A link inside this site opens in the same tab.
- Writing on the site: plain, short sentences, first person ("I"), no em dashes, no hype words.

## Checking your own work (you do this, not the owner)
- Open every page you changed in a real browser with Playwright, at a desktop width and a phone width. Take
  screenshots and look at them. The browser console must show no errors.
- Click through every control you built. A control that does nothing is a bug.
- Run the tests for the part you changed while building, and the full suite once, at the end, before the commit.
- Report every check you did and what it showed. Put the screenshots in the report.

## Local preview
- Pages load their data with `fetch`, which does not work from a file opened by double-click. Use the local server:
  `uv run python scripts/serve.py` on port **8300**.
- Before you start it, check that nothing is listening on the port. Stop it before you finish, and say so.
- Never start anything on the project repos' ports: 8000, 8100, 8101, 8199, 8200, 8201, 3000, 4318, 7233, 8233.

## Commits
- If every "Done when" check passes, commit on the task branch yourself, then report. One commit per task.
- If anything fails or does not match the task, stop before committing and report.
- Never commit `CLAUDE.md`, `docs/PLAN.md` or anything in `docs/tasks/`. The owner commits those himself.
- Commit message: first line `Task NNN: short summary`. Then a blank line and a short list of what changed and why.
- No AI attribution in commits.
- Never rewrite history and never force push.

## Who owns which files
- The planner owns `CLAUDE.md`, `docs/PLAN.md` and everything in `docs/tasks/`. Read them, never edit them.
- You own the pages, the code, `docs/BUILD_LOG.md`, `docs/SETUP.md` and `docs/DESIGN.md`.

## Paid calls
There are none in this repo. If something seems to need one, stop and report.

## Report at the end of each task
Write this in the chat so the owner can paste it to the planner:
1. What you built (files and one line each)
2. How to see it (the command and the addresses)
3. What the "Done when" checks showed, with screenshots
4. Anything that surprised you or did not work as the task expected
5. Questions or suggestions for the next task
