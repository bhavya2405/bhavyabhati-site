# Plan: the projects section of bhavyabhati.com

## The idea
A visitor should be able to **use, inspect and understand** my two portfolio projects without installing anything.

- **agent-ops-harness:** a harness around an AI agent that reads a vendor's API docs page and writes an OpenAPI spec.
  It logs every step, tracks cost, sends alerts, blocks attacks, and heals itself when a docs page changes.
- **spec-rl:** a test bench that measures a free local model doing the same job on real docs pages, and what makes it
  better.

The site has no server. Everything a visitor sees is a recording of a real run, or a result read from a results
file. Nothing is staged, and what went badly is shown too.

## Who it is for
Hiring managers and engineers who want to see how I build agent systems. Some will spend one minute. Some will dig for
an hour. The site has to work for both.

## Three layers
1. **Do it.** A control room with three panels. The visitor plays every role.
   - Left, the outside world: the vendor's docs page. The visitor changes it or attacks it.
   - Middle, the harness: the heal loop, the runs, the checks.
   - Right, the back office: the reviewer console and the alert channel. Requests pop up there and the visitor
     answers them.
2. **Inspect it.** Everything on screen can be clicked, and opens the real record behind it: the run's steps, the full
   trace, the telemetry, the Temporal workflow, the alert card, the decision, the versions, the catch-table row.
3. **Understand it.** A map of the whole system: every part and what it does, how it starts, where it runs, the edge
   cases and what was done about each, and every number with its source.

## What a visitor can do in the control room
| Experience | The visitor | They see |
|---|---|---|
| A safe change | adds a field to the docs page | the harness fixes the spec and publishes it on its own |
| A risky change | renames a field | a review request pops up; approve or reject, each with its own ending |
| Teach it | rejects with "not a rename" | the next request remembers the answer, and the same page is not asked about twice |
| Break it | flips a failure switch | the failure is caught and an alert card arrives |
| Attack it | picks an attack page | the agent reads it, the attack fails, a security card arrives |
| Escalate and learn | watches the local model fail | the stronger model steps in, they approve, the notes are written, the next run passes |
| Look inside | clicks any run, card or decision | the real record |

Each experience replays a recording. The visitor's clicks choose which recording plays. The page says so in one line.

## The pages
```
/                                        home (exists)
/projects/                               both projects, with their headline numbers
/projects/agent-ops-harness/             what it is, and the control room
/projects/agent-ops-harness/system/      the system map
/projects/agent-ops-harness/failures/    the catch table, the security results, the model comparison, the cards
/projects/agent-ops-harness/edge-cases/  what went wrong and what was done
/projects/agent-ops-harness/record/      one viewer for a run, a trace, a loop, a card or a decision
/projects/spec-rl/                       the story, the results, and the pages with tips
```

## Where the data comes from
- `data/harness/` is a copy of the harness repo's `site_export/` (harness tasks 035 and 036).
- `data/spec-rl/` is a copy of the spec-rl repo's `site_export/` (spec-rl tasks 019 and 019b).
- `scripts/sync_data.py` copies them. Nothing in `data/` is edited by hand.
- If a page needs something the data does not have, the planner asks that project's builder to export it.

## Honesty rules
- A recording is labelled as a recording.
- In the escalation scene the local model is scripted. The page says so, and gives the measured result from real pages
  next to it.
- Every number shows its source on request.
- The limits are on the page: the system runs on one laptop, the notes result is from 18 pages, the page changes in
  spec-rl were edits we made ourselves.
- No code repos are linked. They are private.

## Hosting
- GitHub Pages serves the `main` branch of this repo.
- The domain bhavyabhati.com is registered at Hostinger. Its DNS records point to GitHub Pages.
- HTTPS comes from GitHub Pages.

## Order of work
1. **001: setup and design direction.** The repo's structure, the data, the tests, the local preview, and two design
   studies for the owner to choose from.
2. **002: the shell.** The chosen design as shared styles and layout, the projects page, and the harness overview with
   real numbers.
3. **003: the system map.** Needs `system.json` from harness task 036.
4. **004: failures.** The catch table browser, the security results, the model comparison, the alert cards.
5. **005: the record viewers.** Run, trace, loop, telemetry, card, decision. Needs the recordings from harness task
   036.
6. **006: control room, part 1.** A safe change and a risky change, with approve and reject.
7. **007: control room, part 2.** Teach it, break it, attack it.
8. **008: control room, part 3.** Escalate and learn.
9. **009: spec-rl.** The story, the results, the 18 pages with tips.
10. **010: edge cases, the home page, a last pass.** Then publish.

After each task the owner looks at it on the local preview. Nothing goes to `main` until he says "publish".

## Later, if wanted
A short video of the live demo, a page for each future project, web versions of game demos, and the main site around
all of it.
