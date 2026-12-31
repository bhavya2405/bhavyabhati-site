# Task 001: setup and design direction

The repo has one file that matters, `index.html`, the live home page. This task turns the repo into a place to build
the projects section, brings in the data, and gives the owner two design directions to choose from.

Nothing in this task goes live. Work on the branch `task-001`.

No paid calls.

## 1. The repo
Set up, without changing how the live home page looks:
- `projects/` for the pages, `assets/` for shared styles, scripts and fonts, `data/` for the exported data,
  `scripts/` for the helpers, `tests/`, `design/` for the design studies, `docs/`.
- `pyproject.toml` for `uv`, with `pytest` and Playwright. A `.gitignore`.
- `scripts/serve.py`: the local preview on port 8300, serving the repo root the way GitHub Pages does.
- `README.md` (what this repo is, in a few lines), `docs/SETUP.md` (how to preview and test), `docs/BUILD_LOG.md`.
- Keep `index.html` and `CNAME` where they are.

Tell the owner the size of anything you download (Playwright's browser) before you download it.

## 2. The data
`scripts/sync_data.py` copies the two exports into this repo:
- from the harness repo's `site_export/` to `data/harness/`
- from the spec-rl repo's `site_export/` to `data/spec-rl/`

It takes the two source folders as options, with the sibling folders as defaults (`..\agent-ops-harness\site_export`
and `..\spec-rl\site_export`). It only reads from those repos. It writes a small `data/manifest.json` with the date
and, for each export, the commit it came from if the export states it. Run it once and commit the copied data.

Harness task 036 will add much more to the harness export later. The script must cope with new files and folders
without a change.

## 3. Tests
- Every JSON file in `data/` loads.
- **A privacy check on everything that would be served** (pages, scripts, data, pictures' file names): no key-like
  string, no webhook address, no path with a drive letter or a user folder, no email address, no LangSmith link, no
  link to the two private code repos. Plant one example of each in a temp folder and show the check refuses it.
- Every link between pages in this repo points to a file that exists.
- The home page opens with no console error, at a desktop and a phone width.
- On the home page, each link to another website opens in a new tab. Fix `index.html` if one does not.

## 4. Two design directions
The owner wants the site to look professional and current, and to show he works at the front of this field. He liked
the feel of a three-panel "control room" (see `docs/PLAN.md`), and he wants it backed by real data, not decoration.

Build **two clearly different design studies**. They are static pages in `design/option-a/` and `design/option-b/`,
not linked from the live site. Each study shows the same three things, with **real data from `data/`**:
1. **The projects page:** both projects, each with its headline numbers.
2. **The control room** for one scene: the escalation scene from `data/harness/walkthrough.json`, at the moment the
   review request is waiting. The three panels: the docs page, the heal loop with its boxes, and the reviewer console
   with the request and its Approve and Reject buttons. It does not need to play yet. Approve and Reject may be dead
   in a study, and the page must say it is a study.
3. **One record view:** a run opened up, with its steps, tokens, cost and time.

For each direction, write half a page in `docs/DESIGN.md`: the idea in two sentences, the colors (named, with their
values), the typefaces and what each is for, the layout, and how the direction handles a phone.

Rules for the studies:
- The two must differ in more than color: in layout, in type, and in how the control room is arranged.
- Avoid the look every generated site has: a cream page with a serif headline and a clay accent, a near-black page
  with one acid accent, rows of identical rounded cards, capital-letter labels above every heading. Choose on purpose.
- The control room is the memorable thing. Keep everything around it quiet.
- Both must be readable, work by keyboard, and hold together at a phone width. On a phone the three panels cannot sit
  side by side: show how they stack or switch.
- Real numbers only, read from `data/`.

Take screenshots of all three views of both studies, at a desktop and a phone width. Look at them yourself and fix
what is weak before you report.

## Done when
- The repo structure, the preview server and the data sync exist. `data/` holds both exports.
- The tests in section 3 pass.
- Both design studies exist, with `docs/DESIGN.md` describing them, and the screenshots are in the report.
- The live home page is unchanged, apart from a new-tab fix if one was needed.
- The preview server is stopped.
- Committed on the branch `task-001` as `Task 001: setup and design direction`. Not merged, not pushed to `main`.

In the report, show the screenshots side by side, say which direction you would choose and why in three lines, and
give the owner the two local addresses to open.
