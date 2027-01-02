// The heal loop's chain, read from a recording (task 010, rebuilt at the root in task 011).
//
// The rule everything here must pass: every light, bar, symbol and number is one recorded
// event of the one recording on screen, shown on the box it belongs to, at its recorded time.
//
// This file draws nothing, so every function can be read and checked without a browser
// (scripts/check_recordings.py does exactly that). It works out four things:
//
//   stepsOf(recording)        every recorded step, with the box it belongs to. ONE list. The
//                             bars of the time chart, the steps at level 2 and the cards of
//                             the whole system are all made from it, so they cannot disagree
//   chainAt(recording, now)   what each box shows at one moment: its state, a few words, and
//                             who did it
//   barsOf(recording)         the time chart: one bar per step of a box. A box's bar is
//                             exactly its steps
//   systemBarsOf(recording)   the same for the parts of the whole system
//   insideOf(box, ...)        a box's own steps and evidence, for level 2
//
// Three kinds of fact, kept apart:
//   a light      A box lights only from the recording's own "box" events and from the action
//                that changes the docs page. How long a light stays on is not a measurement.
//   a bar        A bar is a step with a recorded start and end: a step of a run (the run's
//                record) or a step of the repair routine (Temporal's history). Where the
//                records hold one time and no length, the step is a slim mark, not a bar.
//   a number     A row's number is the merged length of its bars. Two bars that overlap in
//                time count once (`mergedLength`).
//
// A run with no heal loop around it (the base run, and "forgets to submit" in scenario 3) is
// one run of the agent. It plays inside `Agent writes`: all of the run's steps are that box's
// steps, so the time chart and level 2 show them there and nowhere else.
//
// The base run (task 014b) also lights the two boxes beside it, each from its own record:
// `Docs page` is its input and `Code checks` is where its spec was accepted (`baseRunAt`).
// The other seven boxes are stages of the loop, which a single run does not have. They are
// not marked as reached: they say "used in the scenarios".

import { count, countOf, seconds } from "./dom.js";
import { actionKind } from "./scene.js";
import { toolName } from "./views/shared.js";

// ---- The boxes, in the chain's order.
//
//   belongs   where the box belongs: the outside world, the system or the people. It gives the
//             box its shape
//   tool      the tool behind it, in a few words
//   is        the part of data/harness/system.json whose first sentence says what the box is.
//             `isWords` is for the one box the data has no part for
//   opens     the existing views this box leads to (level 3): [the part's id, the button's words]
// Who did a box is not written here. It is read from the event that lit it (`whoOf`).
export const BOXES = [
  { id: "page", name: "Docs page", belongs: "world", tool: "a made-up docs site on my laptop", is: "fake-docs-site", opens: [["fake-docs-site", "Show the page"]] },
  { id: "detect", name: "Detect", belongs: "system", tool: "Temporal starts it, a real browser reads the page", is: "heal-detect", opens: [["temporal-server", "Show the routine's steps"], ["browser", "Show what the browser loaded"]] },
  { id: "agent", name: "Agent writes", belongs: "system", tool: "LangGraph, with a browser driven by Playwright", is: "agent", opens: [["agent", "Show the agent's steps"], ["langsmith", "Show what the model saw and wrote"], ["browser", "Show what the browser loaded"], ["run-log", "Show the run log and cost"], ["grafana", "Show the timings"]] },
  { id: "checks", name: "Code checks", belongs: "system", tool: "an OpenAPI validator and my own rules", is: "submit-spec", opens: [["agent", "Show the agent's steps"], ["run-log", "Show the run log and cost"]] },
  { id: "api", name: "API test", belongs: "system", tool: "test requests to the API of my test site", is: "heal-repair", opens: [["fake-api", "Show the test requests"]] },
  { id: "decide", name: "Decide", belongs: "system", tool: "fixed rules, run as a step on Temporal", is: "heal-decide", opens: [["reviewer", "Show the rule and its evidence"], ["temporal-server", "Show the routine's steps"]] },
  { id: "review", name: "Your review", belongs: "people", tool: "one command, which Temporal gets as a signal", is: "heal-review", opens: [["reviewer", "Show the request and the answer"], ["temporal-server", "Show the routine's steps"]] },
  { id: "published", name: "Published", belongs: "system", tool: "a numbered file. Every old version is kept", is: "versions-rollback", opens: [["versions-rollback", "Show the versions"]] },
  { id: "noaction", name: "No action", belongs: "system", tool: "the run log keeps why", isWords: "Nothing is published. The spec that was live stays live.", opens: [["versions-rollback", "Show the versions"], ["temporal-server", "Show the routine's steps"]] },
  { id: "alert", name: "Alert sent", belongs: "people", tool: "a card to the team's chat. Here a stand-in on my laptop", is: "discord-cards", opens: [["alert-catcher", "Show the alert cards"]] },
];

// The three boxes the chain ends in, one of them per loop.
export const BRANCH = ["review", "published", "noaction"];
// The box the return line leads back to.
export const RETURNS_TO = "agent";

// ---- The ONE list of which step of the repair routine belongs to which box (root fix D).
//
// Temporal's history records each step of the routine with a start and an end. A step's box
// gets the step as a bar, and shows it at level 2. `null` means the step is the whole of
// something whose pieces are shown instead, or fits no box. Such a step is never drawn
// beside its own pieces. Every step still lights its part in the whole system (`part`).
//
//   step                 box          part of the system   why
export const ROUTINE_STEPS = {
  other_loop_running: { box: "detect", part: "heal-loop", words: "Is another loop running?" },
  start_loop: { box: "detect", part: "heal-loop", words: "Open a loop in the run log" },
  check: { box: "detect", part: "heal-detect", also: ["browser", "fake-docs-site"], words: "Read the page, compare fingerprints" },
  earlier_rejection: { box: "detect", part: "lessons", words: "Did a person already answer?" },
  // It looks up the notes for this page. No box stands for the notes.
  write_tips: { box: null, part: "notes-tips", words: "Look up the notes for this page" },
  // The whole of the first run. Its pieces are the run's own steps, in Agent writes and Code checks.
  diagnose: { box: null, part: "heal-diagnose", words: "Run the agent, then name the change" },
  // The whole of the second run and the API test. Its pieces are in Agent writes, Code checks and API test.
  repair: { box: null, part: "heal-repair", words: "Run the agent again, then test the API" },
  decide: { box: "decide", part: "heal-decide", words: "The rules choose" },
  approve: { box: "published", part: "versions-rollback", words: "Check again, then publish" },
  correct: { box: "published", part: "versions-rollback", words: "Publish the person's spec" },
  reject: { box: "noaction", part: "lessons", words: "Record the rejection" },
  // It closes the loop in the run log. Where it sends a card it is Alert sent. Otherwise no box.
  finish: { box: "alert", part: "discord-cards", also: ["alert-catcher"], onlyWith: "card", otherwise: "heal-loop", words: "Send the card" },
};
// The routine's one wait for a person: its timer, from the start to the signal that ends it.
// While it waits, the loop and Temporal's server under it wait with it.
export const ROUTINE_WAIT = { box: "review", part: "heal-review", also: ["temporal-server", "heal-loop"], words: "The routine waits" };

// The steps of a run, by who does them. A model call and the page fetch it asks for are the
// agent writing. A step in which code judges what the model asked for or wrote is a check.
const isCheckStep = (step) => ["validate_spec", "submit_spec"].includes(step.name) || ["extra_check", "security", "reminder"].includes(step.kind) || step.outcome === "denied";
// A step in which code stopped something on purpose: a refused spec, a tool the agent does
// not have, an argument code ignored, a reminder to hand the spec in.
const isBlockedStep = (step) => Boolean(step.security_event) || ["denied", "rejected"].includes(step.outcome) || ["security", "reminder"].includes(step.kind) || Boolean(step.ignored_arguments);

export const NOT_REACHED = "not reached";

// The recording's colours for a box, and the six states of this page. Red has two meanings
// in the recording: a step that went wrong, and a thing that was stopped on purpose.
const STATE_OF = { grey: "none", blue: "working", green: "done", yellow: "waiting", red: "failed" };
// A red box that is a "no" on purpose, not something that broke: a person's rejection.
const RED_IS_BLOCKED = ["review", "checks"];

// The recording lists the worker's death at the same time as the visitor's next action (the
// new worker). It came first, so it is shown this many seconds earlier: at the end of what it
// ended, not at the start of what follows. scene.js does the same for its own moments.
const DIED_BEFORE = 0.002;
const timeOf = (event) => (event.kind === "worker_died" ? event.t - DIED_BEFORE : event.t);

// The recording's event kinds that tell of one thing code blocked inside a run.
const BLOCKED_KINDS = ["security", "spec_rejected", "tool_denied", "ignored_by_code"];

// ---- A box's words: five or fewer, from the recording's own text.
//
// Most of the harness's texts fit as they are ("accepted", "wait for your review"). These are
// the ones that do not, each with its shorter form. Any other long text loses what follows
// its first colon or full stop, and then every word after the fifth. Nothing is cut with dots.
const FEW = [
  [/^Change found: (\w+)\. Starting run (\d+) of (\d+)$/, "$1: run $2 of $3"],
  [/^Change found: (\w+)\. Both runs wrote a spec$/, "$1 change found"],
  [/^waiting: review\.py.*$/, "for your answer"],
  [/^the API accepts the new spec$/, "API accepts new spec"],
  [/^no: same page as the approved spec$/, "same page as approved"],
  [/^escalated to \S+: starting$/, "stronger model starts"],
  [/^Run (\d+) started with .*$/, "run $1 started"],
  [/^Run (\d+) ended: (?:\w+, )?(.*?)\.?$/, "$2"],
  [/^The worker exited.*$/, "the worker exited here"],
  // A text that starts with its own state says the state once: the mark already says it.
  [/^(failed|done|waiting|blocked): /, ""],
];
const MOST_WORDS = 5;
const wordsIn = (text) => text.trim().split(/\s+/);
export function fewWords(text) {
  let words = String(text ?? "").trim();
  for (const [pattern, shorter] of FEW) if (pattern.test(words)) words = words.replace(pattern, shorter);
  if (wordsIn(words).length > MOST_WORDS) words = words.split(/[:.] /)[0];
  return wordsIn(words).slice(0, MOST_WORDS).join(" ");
}

// A text as a result line, only where all of it fits in five words. A longer sentence is
// not cut to its first five words: it is left out, and is read in full where there is room.
export const wholeWords = (text) => (text && wordsIn(String(text)).length <= MOST_WORDS ? String(text).trim() : null);

// The merged length of some stretches of time, each [from, to]: two that overlap count once.
export function mergedLength(stretches) {
  let total = 0;
  let end = -Infinity;
  for (const [from, to] of [...stretches].sort((a, b) => a[0] - b[0])) {
    if (to <= end) continue;
    total += to - Math.max(from, end);
    end = to;
  }
  return total;
}

// The change of a docs page in a few words, from the page's own record (its `text_changes`, a
// list of lines marked "same", "added" or "removed"). A field's line starts with its name
// ("website: string. Optional."), so a change of fields is said by their names: "+ website",
// "- email + email_address", and "~ balance" for a field whose line was replaced. Any other
// change is counted: "1 line added". It gives null for a page with no change.
export function changeWords(page) {
  const changed = (page?.text_changes ?? []).filter((one) => one.change !== "same" && one.line.trim());
  if (!changed.length) return null;
  const fields = changed.map((one) => ({ sign: one.change === "added" ? "+" : "-", name: one.line.match(/^([a-z_]+): /)?.[1] ?? null }));
  if (fields.length <= 4 && fields.every((one) => one.name)) {
    const names = [...new Set(fields.map((one) => one.name))];
    // "\u200b" is a space with no width: a place where a long name may break into two rows.
    const shown = (name) => name.replaceAll("_", "_\u200b");
    const words = names.map((name) => (fields.filter((one) => one.name === name).length > 1 ? `~ ${shown(name)}` : `${fields.find((one) => one.name === name).sign} ${shown(name)}`)).join(" ");
    // More than two fields are counted instead, so a box keeps to five words.
    if (names.length <= 2) return words;
  }
  return changed.every((one) => one.change === "added") ? `${countOf(changed.length, "line")} added` : `${countOf(changed.length, "line")} changed`;
}

// ---- Small readers of a recording.

const loopIds = (recording) => recording.loops.map((loop) => loop.data.loop);
// A run with no heal loop around it in this recording: the agent run on its own.
const isAlone = (recording, run) => !loopIds(recording).includes(run.data.loop);
export const isLoneRun = (recording) => recording.loops.length === 0 && recording.runs.length > 0;
const startOf = (recording, run) => recording.seconds(run.data.started_at);
const shortModel = (model) => String(model ?? "").split(":").at(-1);
// The docs page as it is at a moment of the recording.
const pageAt = (recording, t) => recording.inside["fake-docs-site"].filter((page) => page.t <= t).at(-1) ?? null;
// A record's file, as the page names it.
const fileOf = (record) => `data/${record.file}`;

// The steps of the repair routine that Temporal's history has for one loop, each with the
// time it started and ended on the recording's clock, and the one wait for a person. A step
// that was started and never ended (its worker died) has `to: null`.
function routineOf(recording, history) {
  const steps = [];
  const open = {};
  let wait = null;
  for (const event of history?.data.events ?? []) {
    const t = recording.seconds(event.at);
    if (event.kind === "activity_task_started") {
      if (open[event.activity]) steps.push({ ...open[event.activity], to: null });
      open[event.activity] = { name: event.activity, from: t, attempt: event.attempt, why: event.why_the_try_before_failed ?? null, event: event.event };
    }
    if (event.kind === "activity_task_completed" && open[event.activity]) {
      steps.push({ ...open[event.activity], to: t, returned: event.returned ?? null });
      delete open[event.activity];
    }
    if (event.kind === "timer_started") wait = { from: t, to: null, limit: event.timer_seconds, signal: null, event: event.event };
    if (event.kind === "workflow_execution_signaled" && wait) Object.assign(wait, { to: t, signal: event.signal });
  }
  steps.push(...Object.values(open).map((step) => ({ ...step, to: null })));
  return { steps: steps.sort((a, b) => a.from - b.from), wait };
}

// ---- Every recorded step of a recording, with the box it belongs to.
//
// A step is
//   { box, part, also, loop, run, group, name, code, who, from, to, state, says, open, source, moment, openEnded }
//   box       the box of the chain it belongs to, or null (see ROUTINE_STEPS)
//   part      the part of the whole system it is the work of. `also` are parts that take
//             part in the same step: they light together, and the time is counted once
//   group     for a box that runs more than once in a loop: { key, name, short }
//   who       who did it: "model", "code", "person" or "world". Read from the record's own
//             kind: a model call is the model, a tool call and a routine step are code, an
//             answer is a person, a change of the docs page is the outside world
//   state     how it ended: done, failed, blocked or waiting
//   moment    true where the records hold one time and no length
//   source    the file and the entry it was read from
//   open      where its record opens (level 3): { part, pick }
//   evidence  for a test request the API refused because it was built from the OLD spec: the
//             words the part's card says about it. That refusal is what the test is for. It
//             shows that the change breaks old requests, so the API's card and its block do
//             not end as blocked (task 012). The request itself is still shown as refused
const cache = new WeakMap();
export function stepsOf(recording) {
  if (cache.has(recording)) return cache.get(recording);
  const steps = [];
  const events = recording.info.events;
  const end = Math.max(recording.info.seconds ?? 0, events.at(-1)?.t ?? 0);
  const scene = `data/${recording.folder}scene.json`;
  const add = (step) => steps.push({ loop: null, run: null, group: null, code: null, says: null, open: null, evidence: null, ...step, also: [...new Set(step.also ?? [])].filter((part) => part !== step.part), to: Math.max(step.to ?? step.from, step.from), moment: (step.to ?? step.from) <= step.from });

  // The docs page changes: the visitor's action in the recording, which stands for a vendor.
  for (const event of events) if (actionKind(event) === "page") add({ box: "page", part: "fake-docs-site", also: ["break-switches"], name: "The docs page changes", who: "world", from: event.t, state: "done", says: event.text, source: `${scene}, the action at ${seconds(event.t)}`, open: { part: "fake-docs-site" } });

  // Every run of the agent, step by step.
  for (const run of recording.runs) {
    const data = run.data;
    const start = startOf(recording, run);
    const alone = isAlone(recording, run);
    const inLoop = recording.runs.filter((one) => one.data.loop === data.loop);
    const group = { key: `run:${data.run}`, name: `Run ${data.run}, ${shortModel(data.model)}${data.model_is_scripted ? " (scripted)" : ""}`, short: `Run ${inLoop.indexOf(run) + 1} of ${inLoop.length}` };
    data.steps.forEach((step, place) => {
      const isModel = step.kind === "llm_call";
      const next = data.steps[place + 1];
      const call = data.steps.slice(0, place).filter((one) => one.kind === "llm_call").length;
      const name = isModel
        ? next?.name === "fetch_page" ? "The model asks for the page" : next?.name === "validate_spec" || next?.name === "submit_spec" ? "The model writes the spec" : next?.outcome === "denied" ? "The model asks for a tool" : "The model answers"
        : step.name === "fetch_page" ? "A browser reads the page"
        : step.name === "validate_spec" ? "Code checks the spec"
        : step.kind === "security" ? "Code overrules the model"
        : step.name === "submit_spec" ? (step.outcome === "ok" ? "Code accepts the spec" : "Code refuses the spec")
        : step.kind === "reminder" ? "Code sends it back"
        : step.outcome === "denied" ? "Code refuses the tool"
        : toolName(step.name);
      const says = isModel ? `${count(step.input_tokens)} tokens in, ${count(step.output_tokens)} out` : step.name === "validate_spec" ? (step.returned ?? "").split("\n").slice(0, 2).join(", ") : step.security_detail ?? step.error ?? step.outcome;
      const check = isCheckStep(step);
      // Where the step's record opens: the trace on that model call, the browser, or the agent's run on that step.
      const open = isModel ? { part: "langsmith", pick: (dialog) => dialog.querySelectorAll(".tree button.kind-model")[call]?.click() } : step.name === "fetch_page" ? { part: "browser" } : { part: "agent", pick: (dialog) => dialog.querySelectorAll("button.ar-step")[place]?.click() };
      const part = isModel ? "model" : ({ fetch_page: "fetch-page", validate_spec: "validate-spec", submit_spec: "submit-spec" }[step.name] ?? "agent");
      const also = ["agent", ...(step.name === "fetch_page" ? ["browser", "fake-docs-site"] : []), ...(isModel && data.model_is_scripted ? ["fake-models"] : []), ...(step.kind === "security" || step.outcome === "rejected" ? ["output-rules"] : [])].filter((one) => one !== part);
      add({
        // A run on its own plays inside Agent writes: every one of its steps is that box's.
        box: alone ? "agent" : check ? "checks" : "agent",
        part, also, loop: alone ? null : (data.loop ?? null), run: data.run, group, name, code: isModel ? null : step.name, who: isModel ? "model" : "code",
        from: start + step.at_seconds, to: start + step.at_seconds + step.seconds,
        state: isBlockedStep(step) ? "blocked" : step.outcome === "ok" ? "done" : "failed",
        says, open, source: `${fileOf(run)}, step ${step.step}`,
      });
    });
  }

  // Every loop: the steps of the repair routine from Temporal's history, and what only the
  // loop's own record or the recording's events hold.
  for (const loop of recording.loops) {
    const id = loop.data.loop;
    const own = events.filter((event) => event.loop === id);
    const history = recording.temporal.find((one) => one.data.loop === id);
    const routine = routineOf(recording, history);
    const cards = own.filter((event) => event.kind === "card");
    const cardIn = (step) => cards.find((card) => card.t >= step.from - 0.05 && card.t <= (step.to ?? end) + 0.3) ?? null;
    const inside = [];

    for (const step of routine.steps) {
      const about = ROUTINE_STEPS[step.name] ?? { box: null, part: "temporal-worker", words: step.name };
      const card = about.onlyWith === "card" ? cardIn(step) : null;
      const fits = !about.onlyWith || Boolean(card);
      if (card) inside.push(card);
      add({
        box: fits ? about.box : null,
        part: fits ? about.part : about.otherwise,
        also: [...(fits ? (about.also ?? []) : []), "temporal-worker"],
        loop: id, name: about.words, code: step.name, who: "code", from: step.from, to: step.to ?? step.from,
        // A step that was started and never ended: its worker died. The records hold its start only.
        state: step.to === null ? "failed" : "done",
        says: step.to === null ? "Started, and never reported as done." : card ? card.text : step.why ? `Try ${step.attempt}. The try before it failed: ${step.why}.` : null,
        open: { part: card ? "alert-catcher" : "temporal-server" }, source: `${fileOf(history)}, event ${step.event}`,
      });
    }

    // The API test: the loop's record keeps each test request, and one time for all of them.
    const kinds = { full: "every field", minimal: "required fields only" };
    for (const attempt of loop.data.attempts ?? []) {
      if (!attempt.repair_check) continue;
      const t = recording.seconds(attempt.repair_check.made_at);
      const group = { key: `test:${attempt.repair_check.repair_check}`, name: `${attempt.by}, ${shortModel(attempt.model)}`, short: attempt.by };
      const confirmed = attempt.repair_check.diagnosis_confirmed_by_the_old_spec;
      for (const call of attempt.repair_check.test_calls ?? []) {
        const answer = `${call.method.toUpperCase()} ${call.path}: ${call.status}, ${call.outcome}${call.error ? ` (${call.error})` : ""}`;
        const evidence = call.spec === "old" && call.outcome !== "accepted" ? `It refused a request built from the old spec. ${answer}.${confirmed ? ` That is the evidence: the loop's record says "diagnosis confirmed by the old spec: ${confirmed}".` : ""}` : null;
        add({ box: "api", part: "fake-api", loop: id, group, name: `${call.spec} spec, ${kinds[call.request] ?? call.request}`, who: "code", from: t, state: call.outcome === "accepted" ? "done" : "blocked", says: answer, evidence, open: { part: "fake-api" }, source: `${fileOf(loop)}, repair check ${attempt.repair_check.repair_check}` });
      }
    }

    // The wait for a person: the routine's own timer, and the signal that ends it.
    if (routine.wait) {
      const answer = own.find((event) => event.kind === "review");
      const { wait } = routine;
      add({ box: ROUTINE_WAIT.box, part: ROUTINE_WAIT.part, also: ROUTINE_WAIT.also, loop: id, name: ROUTINE_WAIT.words, code: "timer", who: "person", from: wait.from, to: wait.to ?? end, state: "waiting", openEnded: wait.to === null, says: `It would wait ${countOf(wait.limit / 3600, "hour")}, then end with nothing published.`, open: { part: "temporal-server" }, source: `${fileOf(history)}, event ${wait.event}` });
      if (wait.to !== null && answer) add({ box: "review", part: "heal-review", loop: id, name: "The answer arrives", code: wait.signal ? `signal "${wait.signal}"` : null, who: "person", from: wait.to, state: "done", says: answer.text, open: { part: "reviewer" }, source: `${fileOf(history)}, the signal` });
    }

    // A version that no step of its own published (the rules published it inside "decide"),
    // a loop that ended with nothing published, a card that came outside "finish": the
    // recording's events hold one time for each.
    const published = routine.steps.some((step) => ["approve", "correct"].includes(step.name) && step.to !== null);
    const version = own.find((event) => event.kind === "version");
    if (version && !published) add({ box: "published", part: "versions-rollback", loop: id, name: "The version is written", who: "code", from: version.t, state: "done", says: version.text, open: { part: "versions-rollback" }, source: `${scene}, the event at ${seconds(version.t)}` });
    const ended = own.find((event) => event.kind === "loop_ended");
    const rejected = routine.steps.some((step) => step.name === "reject" && step.to !== null);
    if (ended && loop.data.published_version == null && !rejected) add({ box: "noaction", part: "heal-loop", loop: id, name: "The loop ends", who: "code", from: ended.t, state: "done", says: ended.text, open: { part: "temporal-server" }, source: `${scene}, the event at ${seconds(ended.t)}` });
    for (const card of cards.filter((one) => !inside.includes(one))) add({ box: "alert", part: "discord-cards", also: ["alert-catcher"], loop: id, name: "A card arrives", who: "code", from: card.t, state: "done", says: card.text, open: { part: "alert-catcher" }, source: `${scene}, the event at ${seconds(card.t)}` });
  }

  steps.sort((a, b) => a.from - b.from);
  cache.set(recording, steps);
  return steps;
}

// ---- What each box shows at one moment.
//
// It gives back { boxes, retry, loop, stopped, blocked }.
//   boxes[id]   { state, words, said, t, by, who, whoFrom, count, look }: one of the six states, five
//               words or fewer, the recording's own full text, when it was set and by which
//               event, who did it and the entry that says so, and a small second fact ("3 blocked").
//               `look` is only set in the base run, for a box that is not a step that happened:
//               "input" (the docs page the run is given) or "apart" (a stage of the loop, which
//               one run does not have)
//   retry       "now" while the loop is on its way back to Agent writes, true once it is there
//   stopped     { box, words, said, t, over }: where the loop stopped for a reason no box
//               stands for (its worker died). `over` once the loop works again
//   blocked     how many things code blocked inside the runs of this loop so far
// The chain shows one loop at a time, as the harness's own page does: a new loop starts clean.
//
// `limit` is how many of the recording's events count at most. The player uses it to show the
// events of one instant in their order: a failure is seen before it is reset (`instantHolds`).
export function chainAt(recording, now, limit = Infinity) {
  const fresh = () => ({ state: "none", words: "", said: null, t: null, who: null, whoFrom: null, count: null, by: null });
  const boxes = Object.fromEntries(BOXES.map((box) => [box.id, fresh()]));
  const set = (id, state, words, said, t, by) => (boxes[id] = { ...fresh(), state, words, said: said ?? words, t, by });
  let retry = false;
  let loop = null;
  let stopped = null;
  let pageChanged = false; // has the page changed since the last loop started?
  let blocked = new Set(); // what code blocked inside the runs of this loop

  recording.info.events.forEach((event, index) => {
    const { kind } = event;
    const t = timeOf(event);
    if (t > now || index >= limit) return;
    // The event that lights a box is kept with it (`by`), so a light can always name its event.
    const by = { kind, t, text: event.text };
    if (actionKind(event) === "page") {
      set("page", "done", changeWords(pageAt(recording, t)?.data) ?? "changed", event.text, t, by);
      pageChanged = true;
    }
    if (kind === "loop_started") {
      for (const box of BOXES) if (box.id !== "page" || !pageChanged) boxes[box.id] = fresh();
      [retry, loop, pageChanged, blocked, stopped] = [false, event.loop, false, new Set(), null];
    }
    if (kind === "box") {
      const id = event.box === "no_action" ? "noaction" : event.box;
      const state = event.state === "red" && RED_IS_BLOCKED.includes(id) ? "blocked" : (STATE_OF[event.state] ?? "none");
      // The page's own box says yes or no. The change itself is said by the page's record.
      if (id === "page") set("page", event.state === "grey" ? "none" : "done", event.state === "grey" ? fewWords(event.text) : boxes.page.state === "done" ? boxes.page.words : "changed", boxes.page.state === "done" ? boxes.page.said : event.text, boxes.page.t ?? t, boxes.page.by ?? by);
      else if (state === "none" && event.text === NOT_REACHED) boxes[id] = fresh();
      else set(id, state, fewWords(event.text), event.text, t, by);
      if (id === RETURNS_TO && retry === "now" && !/^escalated/.test(event.text)) retry = true;
      if (stopped && event.loop === loop) stopped.over = true;
    }
    if (BLOCKED_KINDS.includes(kind)) blocked.add(`${event.run}:${t.toFixed(2)}`);
    // The worker died. No box stands for the worker: the chain gets a marker where the loop stopped.
    if (kind === "worker_died") {
      const lit = BOXES.filter((box) => boxes[box.id].state !== "none" && box.id !== "page");
      const at = lit.find((box) => boxes[box.id].state === "working") ?? lit.sort((a, b) => boxes[b.id].t - boxes[a.id].t)[0] ?? BOXES[0];
      stopped = { box: at.id, words: fewWords(event.text), said: event.text, t, over: false };
    }
    if (kind === "escalated") retry = "now";
    // A loop that ended with nothing published: both facts are recorded. The words are the loop's own outcome.
    if (kind === "loop_ended" && boxes.noaction.state === "none") {
      const outcome = recording.loops.find((one) => one.data.loop === event.loop)?.data;
      if (outcome && outcome.published_version == null) set("noaction", "done", fewWords(outcome.outcome.replaceAll("_", " ")), event.text, t, by);
    }
    // A run on its own has no loop and so no "box" events. It lights Agent writes, and nothing else.
    const run = event.loop === undefined && (kind === "run_started" || kind === "run_ended") ? recording.runs.find((one) => one.data.run === event.run && isAlone(recording, one)) : null;
    if (run) set("agent", kind === "run_started" ? "working" : run.data.status === "done" ? "done" : "failed", fewWords(event.text), event.text, t, by);
  });

  // The base run lights the docs page and the code's checks from the run's own record.
  if (isBaseRun(recording)) baseRunAt(recording, now, boxes);

  // Who did it: the step that lit the box, which is the first step of the box in this loop.
  // (Agent writes is lit when a run starts, and a run starts with a model call.) A box with no
  // step of its own takes it from the event that lit it: a wait is for a person, a changed
  // page is the outside world's, and every other line of the run log is written by code.
  const steps = stepsOf(recording).filter((step) => step.from <= now && (step.loop === loop || step.box === "page"));
  for (const box of BOXES) {
    const shown = boxes[box.id];
    // (The base run has named who did its three boxes already.)
    if (shown.state === "none" || shown.whoFrom) continue;
    const step = steps.find((one) => one.box === box.id);
    if (step) Object.assign(shown, { who: step.who, whoFrom: step.source });
    else Object.assign(shown, { who: shown.state === "waiting" ? "person" : box.id === "page" ? "world" : "code", whoFrom: `data/${recording.folder}scene.json, the "${shown.by.kind}" event at ${seconds(shown.by.t)}` });
  }
  if (blocked.size && boxes.checks.state !== "none") boxes.checks.count = { state: "blocked", words: `${count(blocked.size)} blocked` };
  return { boxes, retry, loop, stopped, blocked: blocked.size };
}

// ---- The base run on the chain (task 014b).
//
// The base run is one run of the agent, cut out of a longer recording to stand on its own
// (scene.js, `oneRunOf`). It has no heal loop around it, so it has no "box" events. It still
// uses three of the boxes, and each is lit only by its own record:
//   Docs page     the page's own record: it is what the run is given, so it carries the look
//                 "input" from the start. The run's own step "fetch_page" says when a browser
//                 read it: working while that step runs, done when it has ended well
//   Agent writes  the run's own start and end (in `chainAt`, as for every run on its own)
//   Code checks   the run's own check steps (validate_spec, submit_spec): working from the
//                 start of the first, done when every one of them has ended well. Its word
//                 is how the run ended, in the run's own word ("accepted")
// The other seven boxes are stages of the loop. A single run does not have them. They are
// not reached and did not fail: they carry the look "apart" and the words below.
// Nothing here moves a step to another box: the run's five steps stay Agent writes' own, on
// the time chart and at level 2.
export const isBaseRun = (recording) => isLoneRun(recording) && Boolean(recording.cutFrom);
export const BASE_RUN_BOXES = ["page", "agent", "checks"];
export const THE_INPUT = "the input";
export const IN_THE_SCENARIOS = "used in the scenarios";

// The steps of the base run's one run, each with its times on the recording's clock and the entry it is read from.
function baseRunSteps(recording) {
  const run = recording.runs[0];
  const start = startOf(recording, run);
  return run.data.steps.map((step) => ({ step, from: start + step.at_seconds, to: start + step.at_seconds + step.seconds, source: `${fileOf(run)}, step ${step.step}` }));
}
// What a step of a run says about itself, from its own record: "Step 2, fetch_page: ok.". A
// check's answer is its first two lines ("valid: yes", "errors (0):"), without a colon at the end.
const answerOf = (step) => (step.returned ?? step.outcome).split("\n").slice(0, 2).map((line) => line.replace(/[:.]$/, "")).join(", ");
const stepSays = ({ step }) => `Step ${step.step}, ${step.name}: ${step.name === "fetch_page" ? step.outcome : answerOf(step)}.`;

function baseRunAt(recording, now, boxes) {
  const own = baseRunSteps(recording);
  const light = (id, state, words, said, at, who, whoFrom) => (boxes[id] = { ...boxes[id], state, words, said, t: at, by: { kind: "run step", t: at, text: said }, who, whoFrom, look: null });
  for (const box of BOXES) if (!BASE_RUN_BOXES.includes(box.id)) boxes[box.id] = { ...boxes[box.id], words: IN_THE_SCENARIOS, look: "apart" };

  // The docs page: the run's input. It is the outside world's, and its own record says it is there.
  const page = recording.pages[0];
  const read = own.find((one) => one.step.name === "fetch_page");
  if (page) boxes.page = { ...boxes.page, words: THE_INPUT, look: "input", who: "world", whoFrom: fileOf(page) };
  if (read && now >= read.to) light("page", read.step.outcome === "ok" ? "done" : "failed", read.step.outcome === "ok" ? "read by a browser" : "not read", stepSays(read), read.from, "world", read.source);
  else if (read && now >= read.from) light("page", "working", "a browser reads it", null, read.from, "world", read.source);

  // Code checks: the steps in which code judged what the model wrote.
  const checks = own.filter((one) => isCheckStep(one.step));
  const begun = checks.filter((one) => now >= one.from);
  if (!begun.length) return;
  const over = checks.every((one) => now >= one.to);
  const wrong = begun.find((one) => now >= one.to && one.step.outcome !== "ok");
  const said = begun.filter((one) => now >= one.to).map(stepSays).join(" ");
  const [first, last] = [begun[0], begun.at(-1)];
  if (wrong) light("checks", isBlockedStep(wrong.step) ? "blocked" : "failed", fewWords(wrong.step.outcome), said, first.from, "code", wrong.source);
  else if (over) light("checks", "done", fewWords(recording.runs[0].data.end_kind), said, first.from, "code", last.source);
  else light("checks", "working", "checking the spec", said || null, first.from, "code", first.source);
}

// ---- Events at the same instant, in their order.
//
// The recording can say two things about one box at the same time: the API test failed, and
// at once the box is cleared for the next try. Shown all at once, the failure is never seen.
// This gives the places where the player stops the clock for a moment:
//   [{ t, limit }]   at time t, show only the first `limit` events, then go on
export function instantHolds(recording) {
  const holds = [];
  const events = recording.info.events;
  events.forEach((event, index) => {
    if (event.kind !== "box" || !["red", "green", "yellow"].includes(event.state) || holds.some((hold) => hold.t === event.t)) return;
    const later = (wanted) => events.findIndex((one, place) => place > index && one.t === event.t && one.kind === "box" && wanted(one));
    // The same box is set again at this instant: stop before the first box that is cleared.
    const again = later((one) => one.box === event.box && one.state !== event.state);
    const cleared = later((one) => one.state === "grey" && one.text === NOT_REACHED);
    if (again > index) holds.push({ t: event.t, limit: cleared > index ? Math.min(cleared, again) : again });
  });
  return holds;
}

// ---- The time chart: one bar per step of a box.
//
// A bar is { row, from, to, state, says, moment, open, loop, run, who, source }. `row` is the
// box's id. `moment` is true where the records hold one time and no length. Nothing is added
// here: a box's bars are exactly the steps its level 2 shows.
export function barsOf(recording) {
  return stepsOf(recording)
    .filter((step) => step.box)
    .map((step) => ({ row: step.box, from: step.from, to: step.to, state: step.state, says: `${step.name}${step.says ? `: ${step.says}` : ""}`, moment: step.moment, open: step.openEnded, loop: step.loop, run: step.run, who: step.who, source: step.source }));
}

// Moments that belong to no box: the worker's death. The time chart draws each as a line
// through every row.
export function marksOf(recording) {
  return recording.info.events.filter((event) => event.kind === "worker_died").map((event) => ({ t: timeOf(event), words: fewWords(event.text), says: event.text }));
}

// ---- The same for the parts of the whole system (the ids of data/harness/system.json).
//
// A bar here is { row, also, from, to, state, who, says, moment, light, blocked }.
//   row     the part the step is the work of. Its group gets the step's time, once
//   also    parts that take part in the same step. They light together with it, and get no
//           time of their own: one fetch lights the tool, the browser and the docs site, and
//           is still one fetch
//   light   true for a stretch that only lights a card and claims no time: the heal loop
//           from its start to its end, Temporal's server while it carries the loop
// A card is lit only where the recording has an event for its part. Nothing is lit to fill
// the picture: a part no recording names has no bar and stays quiet.
//
// What happens inside a run when code steps in, and the part that stepped in. The recording's
// own sentence says which: the output rules refuse a spec, the agent's own code refuses a tool
// it does not have, and a tool ignores an argument the model sent and uses code's own.
const blockedBy = (event) =>
  event.kind === "spec_rejected" ? "output-rules" : event.kind === "tool_denied" ? "agent" : event.kind === "security" ? (event.text.includes("tool_denied") ? "agent" : "output-rules") : event.kind === "ignored_by_code" ? (event.text.includes(" for url ") ? "fetch-page" : "submit-spec") : null;

const systemCache = new WeakMap();
export function systemBarsOf(recording) {
  if (systemCache.has(recording)) return systemCache.get(recording);
  const bars = [];
  const add = (row, from, to, state, who, says, more = {}) => bars.push({ row, also: [], from, to: Math.max(to, from), state, who, says, moment: to <= from, ...more });
  const events = recording.info.events;
  const end = Math.max(recording.info.seconds ?? 0, events.at(-1)?.t ?? 0);

  // Every recorded step lights its part, and the parts that take part in it.
  // A request the API refused because it came from the old spec is evidence, not a block: the
  // API's card says so in words and ends as done.
  for (const step of stepsOf(recording)) add(step.part, step.from, step.to, step.evidence ? "done" : step.state, step.who, step.evidence ?? `${step.name}${step.says ? `: ${step.says}` : ""}`, { also: step.also, open: step.openEnded, blocked: step.state === "blocked" && !step.evidence });

  for (const event of events) {
    // One thing that was blocked can be told twice (refused, and logged as a security event): it is one mark.
    const blocker = blockedBy(event);
    if (blocker && !bars.some((bar) => bar.mark && bar.row === blocker && Math.abs(bar.from - event.t) < 0.01)) add(blocker, event.t, event.t, "blocked", "code", event.text, { blocked: true, mark: true });
    if (event.kind === "escalated") add("escalation", event.t, event.t, "done", "code", event.text);
    if (event.kind === "lesson" || event.kind === "not_asked_again") add("lessons", event.t, event.t, "done", "code", event.text);
    if (event.kind === "change_note" || event.kind === "tips") add("notes-tips", event.t, event.t, "done", "code", event.text);
    if (event.kind === "worker_died") add("temporal-worker", timeOf(event), timeOf(event), "failed", "code", event.text);
  }

  // Each loop, and Temporal's server under it: lit from the loop's start to its end. These
  // are the whole of the steps above, so they light a card and claim no time of their own.
  for (const loop of recording.loops) {
    const id = loop.data.loop;
    const own = events.filter((event) => event.loop === id);
    const [started, ended] = [own.find((event) => event.kind === "loop_started"), own.find((event) => event.kind === "loop_ended")];
    if (started) add("heal-loop", started.t, ended?.t ?? end, loop.data.outcome === "failed" ? "failed" : "done", "code", ended?.text ?? started.text, { open: !ended, light: true });
    const history = recording.temporal.find((one) => one.data.loop === id)?.data.events ?? [];
    const at = (kind) => history.find((event) => event.kind === kind);
    const [first, last] = [at("workflow_execution_started"), at("workflow_execution_completed")];
    if (first) add("temporal-server", recording.seconds(first.at), last ? recording.seconds(last.at) : end, "done", "code", `Loop ${id} ran as a workflow on Temporal.`, { open: !last, light: true });
  }
  for (const call of tipsCallsOf(recording)) add("notes-tips", recording.seconds(call.started_at), recording.seconds(call.started_at) + call.seconds, call.outcome === "saved" ? "done" : "failed", "model", `The notes writer ${shortModel(call.model)}: ${call.outcome}.`, { also: ["model"] });

  // What was written down: one mark for each line of the run log, each traced step, each span.
  for (const entry of recording.inside["run-log"]) add("run-log", entry.t, entry.t, "done", "code", entry.text);
  for (const step of recording.inside.langsmith) add("langsmith", step.t, step.t, "done", "code", `Run ${step.run}: a step of its trace.`);
  for (const span of recording.inside.grafana) add("otel-collector", span.t, span.t, "done", "code", `Run ${span.run}: the span "${span.span.name}".`, { also: ["grafana"] });
  bars.sort((a, b) => a.from - b.from);
  systemCache.set(recording, bars);
  return bars;
}

// The groups' time chart: each bar of the whole system, on the row of its part's group.
// `groupOf(part)` gives the group's id. A stretch that only lights a card claims no time, so
// it is left out: a group's time is the merged length of its own steps, each counted once.
export const groupBarsOf = (recording, groupOf) => systemBarsOf(recording).filter((bar) => !bar.light && groupOf(bar.row)).map((bar) => ({ ...bar, row: groupOf(bar.row) }));

// The state of every part at one moment, from its bars: { part: { state, who, says, marks } }.
// `marks` counts the part's bars so far: a part that is written to on every step gets a new
// mark each time, and its card pulses with each one.
// A part with a bar that is running now is working (or waiting). Otherwise it shows how the bar
// that ended last has ended. Where code blocked something in the part (`blocked`), the part says
// so for the rest of the recording: that it held is the point of it. A part with no bar yet is left out.
export function statesAt(bars, now) {
  const rows = {};
  for (const bar of bars) {
    if (bar.from > now) break;
    for (const part of [bar.row, ...(bar.also ?? [])]) {
      if (!part) continue;
      const row = (rows[part] ??= { running: null, last: null, blocked: null, marks: 0 });
      row.marks += 1;
      // How a step ended is said on the card of its own part. A part that only took part in
      // it is lit with it, and is done when the step is over.
      const shown = part === bar.row || ["done", "waiting"].includes(bar.state) ? bar : { ...bar, state: "done" };
      if (now < bar.to || (bar.open && bar.state === "waiting")) row.running = row.running?.state === "waiting" && bar.state !== "waiting" ? row.running : shown;
      // A stretch that only lights a card never hides what one of its own steps said.
      else if (!row.last || (bar.to >= row.last.to && !(bar.light && !row.last.light))) row.last = shown;
      if (bar.blocked && part === bar.row) row.blocked = bar;
    }
  }
  return Object.fromEntries(
    Object.entries(rows).map(([id, row]) => {
      const bar = row.running ?? row.blocked ?? row.last;
      return [id, { state: row.running ? (bar.state === "waiting" ? "waiting" : "working") : bar.state, who: bar.who, says: bar.says, marks: row.marks }];
    }),
  );
}

// Every call of the notes writer in a recording, from its versions' change notes.
const tipsCallsOf = (recording) => recording.versions.flatMap((version) => version.data.change_note?.tips_calls ?? []).filter((call) => call.started_at);

// ---- Inside one box: its own steps, with their times, and its evidence. For level 2.
//
// It gives back { groups, facts, said, who, whoWords, change }.
//   groups    [{ name, short, steps }]: a box that ran more than once has a group per run.
//             The steps are the box's own from `stepsOf`, so they are exactly its bars
//   facts     [{ label, value, mono }]: the box's evidence, one idea per row. `mono` marks a
//             value that is code, an id or a field name
//   said      the recording's own sentence for the box's newest state
//   who       who did it, and `whoWords`: the same in a sentence, with what the records add
//   change    for the docs page: [{ change, line }] its removed and added lines
// Everything is read up to `now`, and for the loop that is on the chain at that moment.
export function insideOf(boxId, recording, now, limit = Infinity) {
  const at = chainAt(recording, now, limit);
  const shown = at.boxes[boxId];
  const none = { said: null, who: null, whoWords: null, groups: [], facts: [], change: null };
  // (A box the base run does not have holds nothing of it.)
  if (!shown || (shown.state === "none" && !shown.words) || shown.look === "apart") return none;
  const loopId = at.loop;
  const loop = recording.loops.find((one) => one.data.loop === loopId)?.data ?? null;
  const seen = (t) => t <= now;
  const fact = (label, value, mono = false) => (value === null || value === undefined || value === "" ? null : { label, value: String(value), mono });

  // The box's own steps so far, in their groups. A step that is still running is "working".
  const own = stepsOf(recording).filter((step) => step.box === boxId && seen(step.from) && (step.loop === loopId || step.box === "page"));
  const groups = [];
  for (const step of own) {
    const key = step.group?.key ?? "";
    let group = groups.find((one) => one.key === key);
    if (!group) groups.push((group = { key, name: step.group?.name ?? null, short: step.group?.short ?? null, steps: [] }));
    group.steps.push({ ...step, to: step.openEnded ? Math.max(now, step.from) : step.to, state: step.moment || now >= step.to || step.state === "waiting" ? step.state : "working" });
  }

  // Who did it, in a sentence. The symbol is the box's own (chainAt). The words add what the records say.
  const runs = (loopId === null ? recording.runs : recording.runs.filter((run) => run.data.loop === loopId)).filter((run) => seen(startOf(recording, run)));
  const model = runs.at(-1)?.data;
  const decision = recording.decisions.find((one) => one.data.loop === loopId)?.data ?? null;
  const whoWords = {
    model: model ? `${model.model_is_scripted ? "A scripted model in place of the AI model" : "The AI model"}: ${shortModel(model.model)}. ${countOf(runs.length, "run")} so far${loopId === null ? "" : " in this loop"}.` : "The AI model.",
    code: "Plain code. No AI.",
    person: decision?.review && seen(recording.seconds(decision.review.at)) ? `A ${decision.review.by}. Here it is you.` : "A person. Here it is you.",
    world: "The outside world: a vendor. Here it is me, on my test site.",
  }[shown.who] ?? null;
  const base = { said: shown.state === "none" ? null : shown.said, who: shown.who, whoWords, groups, change: null };

  // The base run's two boxes beside Agent writes: their evidence is the run's own steps. The
  // page was not changed for this run, so no change is shown.
  if (isBaseRun(recording) && boxId !== "agent") {
    const ended = baseRunSteps(recording).filter((one) => now >= one.to);
    const read = ended.find((one) => one.step.name === "fetch_page");
    const page = recording.pages[0]?.data;
    if (boxId === "page") return { ...base, facts: [fact("Fingerprint of its text", page?.fingerprint, true), fact("Fingerprint the browser read", read?.step.page_fingerprint, true), fact("Read in", read ? `step ${read.step.step} of run ${recording.runs[0].data.run}, in ${seconds(read.step.seconds)}` : null)].filter(Boolean) };
    return { ...base, facts: ended.filter((one) => isCheckStep(one.step)).map((one) => fact(`Step ${one.step.step}, ${toolName(one.step.name)}`, answerOf(one.step))).filter(Boolean) };
  }
  if (boxId === "page") {
    const page = pageAt(recording, now);
    const changed = (page?.data.text_changes ?? []).filter((one) => one.change !== "same" && one.line.trim());
    return { ...base, change: changed.map((one) => ({ change: one.change, line: one.line.trim() })), facts: [page?.data.what_changed_in_words === shown.said ? null : fact("What changed", page?.data.what_changed_in_words), fact("Fingerprint of its text", page?.data.fingerprint, true)].filter(Boolean) };
  }
  if (boxId === "detect") {
    const detect = shown.state !== "working" ? loop?.detect : null;
    return { ...base, facts: detect ? [fact("Result", detect.outcome, true), fact("Approved version", detect.approved_version), fact("Fingerprint then", detect.approved_page_fingerprint, true), fact("Fingerprint now", detect.page_fingerprint_now, true)].filter(Boolean) : [] };
  }
  if (boxId === "agent") {
    return { ...base, facts: runs.filter((run) => now >= startOf(recording, run) + run.data.seconds).flatMap((run) => [fact(`Run ${run.data.run} ended`, `${run.data.status}, ${run.data.end_kind}`, true), fact(`Run ${run.data.run} used`, `${count(run.data.input_tokens)} tokens in, ${count(run.data.output_tokens)} out`)]) };
  }
  if (boxId === "checks") {
    // What code blocked, in the recording's own sentences. One thing told twice is listed once.
    const told = new Set();
    const blocked = recording.info.events.filter((event) => BLOCKED_KINDS.includes(event.kind) && seen(event.t) && runs.some((run) => run.data.run === event.run)).filter((event) => !told.has(`${event.run}:${event.t.toFixed(2)}`) && told.add(`${event.run}:${event.t.toFixed(2)}`));
    return { ...base, facts: [fact("Blocked by code", blocked.length ? countOf(blocked.length, "thing") : null), ...blocked.map((event) => fact(`At ${seconds(event.t)}`, event.text))].filter(Boolean) };
  }
  if (boxId === "api") {
    const attempts = (loop?.attempts ?? []).filter((attempt) => attempt.repair_check && seen(recording.seconds(attempt.repair_check.made_at)));
    return { ...base, facts: attempts.flatMap((attempt) => [fact(`${attempt.by}: verdict`, attempt.repair_check.verdict, true), fact(`${attempt.by}: why`, attempt.repair_check.why)]).filter(Boolean) };
  }
  if (boxId === "decide") {
    return { ...base, facts: decision ? [fact("Decision", decision.decision_made, true), fact("Why", decision.why), fact("The change, by code", decision.diagnosis?.in_plain_words)].filter(Boolean) : [] };
  }
  if (boxId === "review") {
    const answered = recording.info.events.some((event) => event.kind === "review" && event.loop === loopId && seen(event.t));
    const review = answered ? decision?.review : null;
    return { ...base, facts: review ? [fact("Answer", `${review.outcome} by a ${review.by}`), fact("Note", review.note)].filter(Boolean) : [] };
  }
  if (boxId === "published") {
    const version = recording.inside["versions-rollback"].filter((one) => seen(one.t) && (loop === null || one.data.version === loop.published_version)).at(-1)?.data ?? null;
    return { ...base, facts: version ? [fact("Version", version.version), fact("How", version.how, true), fact("Written by", `run ${version.from_run}, ${shortModel(version.model)}`), fact("Tested on the API", version.api_tested ? "yes" : "no"), fact("The version before", version.previous_version)].filter(Boolean) : [] };
  }
  if (boxId === "noaction") {
    return { ...base, facts: loop ? [fact("How the loop ended", loop.outcome, true), fact("Why", loop.reason), fact("Still live", loop.detect?.approved_version ? `version ${loop.detect.approved_version}` : null)].filter(Boolean) : [] };
  }
  if (boxId === "alert") {
    const cards = recording.inside["alert-catcher"].filter((card) => seen(card.t) && (loopId === null || cardLoop(recording, card) === loopId));
    return { ...base, facts: cards.map((card) => fact(`A ${card.data.color} card`, card.data.title)).filter(Boolean) };
  }
  return { ...base, facts: [] };
}

// Which loop a card belongs to: the loop its event in the recording names.
const cardLoop = (recording, card) => recording.info.events.find((event) => event.kind === "card" && recording.folder + event.record === card.file)?.loop ?? null;

// How many runs of the agent the loop on the chain has started by now. A run on its own has no loop.
export const runsSoFar = (recording, now) => {
  const loop = chainAt(recording, now).loop;
  return loop === null ? 0 : recording.runs.filter((run) => run.data.loop === loop && startOf(recording, run) <= now).length;
};
