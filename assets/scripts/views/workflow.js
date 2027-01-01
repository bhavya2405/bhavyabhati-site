// The view "workflow", for the part "temporal-server" (the repair routine).
// The question: "What steps ran, and did it wait for a person?"
//
// Top to bottom: the answer in large words, then a short head (the status, which loop this is,
// when it started and how long after the page changed, how long it ran, how it ended), the notes,
// and a timeline: one row per step, each step a bar on one shared time axis, with its name on the
// bar or right beside it. The wait for a person is one long hatched bar. A retry is a second
// bar on the same row. Under the timeline, one press away: "What it was started with", the
// loop's settings in plain words with their code names small beside them, and Temporal's own
// names for it. Fresh readers found those code names to be noise above the timeline (task 007).
//
// A step's name and its result are written in plain words ("the page changed"). The code name and
// the raw values ("outcome: changed, check_id: 320") show when the pointer rests on the words, and
// are in the saved files. Fresh readers took the code names beside the plain ones for words they
// had to know (task 007).
//
// Everything is read from the workflow's history file (temporal/loop-<id>.json), and only the
// events that have happened by `now` are drawn.
//
// A recording can hold several runs of the routine ("loops"). Tabs choose one, the latest first.
// What is special about a loop is said three times, each time a little longer: in the answer
// (the large words), in a short list of notes under the head, and on the timeline itself:
// - a loop that found the page unchanged: it stops after its check, and no AI is called
// - a worker that died: the try it was on, then a grey hatched gap with no worker, then the retry
// - the stronger model called in: a mark on the timeline, and the two models' steps are labelled
// - a loop that asked nobody, because a person had already answered the same page
// - the decision made at the "decide" step, in plain words, with the rule's own reason
// A recording's own list of what could not be recorded is shown too, once a worker has died:
// the trace and the timings of the cut-off run are incomplete, and this view says where to look.
// The notes read three more records: the loop's file, the decision's file and the recording's
// own events. Each is used only from the moment it happened.
//
// Front-end ideas used here, in plain words:
// - A bar's place is two CSS custom properties on its row, `--from` and `--to`, in percent of
//   the row's width. The stylesheet does the rest, so the same row works wide and narrow.
// - A label goes on its bar when it fits, else after the bar, else before it. Whether it fits
//   depends on the width of the screen, so it is measured in the browser. `ResizeObserver` calls
//   a function once when the timeline is first shown and again whenever its width changes.

import { el, seconds } from "../dom.js";
import { icon } from "../icons.js";
import { actionKind } from "../scene.js";
import { term } from "../terms.js";
import { named, nth, picture, record, ruleInWords, share, tabs, ticks, timeOfDay } from "./shared.js";

// Plain names for the routine's steps.
// One pass of the routine is a "loop" on every page (terms.js): the cards and the records say so too.
const STEP_NAMES = {
  other_loop_running: "check that no other loop is running",
  start_loop: "open a record for this loop",
  check: "read the docs page: changed since the last approval?",
  earlier_rejection: "look for an earlier rejection of this page",
  diagnose: "first agent run, then code finds what changed",
  repair: "second agent run on its own, then code tests the API",
  decide: "the rules decide: publish or ask a person",
  finish: "write down the outcome",
  approve: "publish the approved spec",
  reject: "record the rejection",
  write_tips: "write tips from the last change, if it has none",
  correct: "publish the corrected spec",
};
const words = (codeName) => String(codeName).replaceAll("_", " ");
const plainStep = (activity) => STEP_NAMES[activity] ?? words(activity);

// How a workflow ended, in plain words.
const RESULT_NAMES = {
  published_after_review: "Published after a person's review",
  rejected: "Rejected by a person",
  auto_published: "Published without asking a person",
  unchanged: "Nothing had changed",
  already_rejected: "A person had already answered this page",
  failed: "The fix failed. Nothing was published",
};
// The same, as one or two words for a tab.
const RESULT_WORDS = { published_after_review: "published", rejected: "rejected", auto_published: "published", unchanged: "no change", already_rejected: "not asked again", failed: "failed" };

// What the "decide" step decided, in plain words.
const DECISIONS = { needs_review: "Ask a person.", auto_published: "Publish. Nobody is asked.", no_action: "Publish nothing. Nobody is asked." };

// The same, as a few words for the "decide" step's row of the timeline.
const DECIDED = { needs_review: "ask a person", auto_published: "publish, ask nobody", no_action: "publish nothing, ask nobody" };

// What a person's answer did, where the signal names an action.
const ANSWER_ACTIONS = { correct: "gave a corrected spec" };

// A long time in the largest unit that fits: 86400 seconds is "1 day".
function longTime(value) {
  const unit = [["day", 86400], ["hour", 3600], ["minute", 60]].find(([, size]) => value >= size);
  if (!unit) return seconds(value);
  const amount = Number((value / unit[1]).toFixed(1));
  return `${amount} ${unit[0]}${amount === 1 ? "" : "s"}`;
}

// The kinds of change the routine's code sorts a change into, each with a few plain words.
const CHANGE_KINDS = { additive: "additive: something was added", breaking: "breaking: old requests stop working", cosmetic: "cosmetic: only the wording", inconclusive: "inconclusive: code could not tell" };

// The settings a loop was started with, in plain words. The code name shows small beside each.
// `recheck` is "ask again after a rejection" (data/harness/README.md says so).
const SETTING_NAMES = {
  target: "the docs page and spec it looks after",
  model: "the agent's model",
  escalation_model: "stronger model on call",
  notes: "the runs get the notes from the last change",
  notes_model: "model that writes the tips",
  recheck: "ask again after a rejection",
  review_timeout_seconds: "longest wait for a person",
};
// A setting's value, in plain words: an empty one is "none", true is "yes", a model is named without its provider.
// `scripted` says whether a model's name is a scripted model's in this recording: the value then says so.
function settingValue(name, value, scripted) {
  if (value === "" || value === null || value === undefined) return "none";
  if (value === true) return "yes";
  if (value === false) return "no";
  if (name === "review_timeout_seconds") return longTime(value);
  if (name.endsWith("model")) return `${String(value).split(":").at(-1)}${scripted(value) ? " (a scripted model)" : ""}`;
  return String(value);
}

// What a step gave back, in plain words, for the steps and values this view knows. It gives
// back null for anything else, and the raw words of compact() below are used.
// `checks` are the API tests of this loop that the records hold, each with its own sentence.
function plainReturn(activity, returned, checks) {
  const value = returned?.[0];
  const field = (name) => (value && typeof value === "object" ? value[name] : undefined);
  if (activity === "other_loop_running" && typeof value === "boolean") return value ? "another loop is running" : "none is running";
  if (activity === "start_loop" && typeof value === "number") return `loop ${value}`;
  if (activity === "check" && field("outcome")) return { unchanged: "the page has not changed", changed: "the page changed" }[field("outcome")] ?? words(field("outcome"));
  if (activity === "earlier_rejection" && (value === null || value === undefined)) return "none found";
  if (activity === "diagnose" && field("kind")) return CHANGE_KINDS[field("kind")] ?? words(field("kind"));
  if (activity === "repair" && field("verdict")) {
    // The API test's own sentence, where the loop's record has this test.
    const why = checks.find((check) => check.repair_check === field("repair_id"))?.why;
    return `${field("verdict")}${why ? `: ${why}` : ""}`;
  }
  if (activity === "decide" && field("decision")) return `${DECIDED[field("decision")] ?? words(field("decision"))}${field("published_version") ? `: version ${field("published_version")}` : ""}`;
  if (activity === "finish" && typeof value === "string") return (RESULT_NAMES[value] ?? words(value)).toLowerCase();
  return null;
}

// What a step gave back, as it is in the record: "outcome: changed, check_id: 320". Empty values are left out.
// The word that says how the step went comes first, so it is still there when the line is cut short.
const FIRST = ["verdict", "outcome", "decision", "kind"];
function compact(returned) {
  const one = (value) => {
    if (value === null || value === undefined) return "";
    if (typeof value !== "object") return String(value);
    return Object.entries(value)
      .filter(([, inner]) => inner !== null)
      .sort(([a], [b]) => FIRST.includes(b) - FIRST.includes(a))
      .map(([name, inner]) => `${name}: ${typeof inner === "object" ? JSON.stringify(inner) : inner}`)
      .join(", ");
  };
  return [returned].flat().map(one).filter(Boolean).join(", ") || "nothing";
}

// Read the events into rows for the timeline: a step (with one bar per try), a wait, a
// person's answer, or a plain mark for a kind of event this view does not know.
// `events` are the events so far. `all` is the whole history: it is read for one thing only.
// Temporal keeps only the last start of a step. When a worker dies in the middle of a step, the
// history has "scheduled" and, much later, "started, attempt 2". So a step whose next recorded
// start is a second attempt was in truth taken at once by the first worker, and is drawn so.
function readHistory(events, all = events) {
  const history = { started: null, ended: null, rows: [] };
  const firstStartIsLost = (scheduled) => {
    const next = all.find((one) => one.event > scheduled.event && one.activity === scheduled.activity && one.kind === "activity_task_started");
    return next?.attempt > 1;
  };
  const { rows } = history;
  const openStep = (activity) => rows.findLast((row) => row.is === "step" && row.activity === activity && !row.done);
  const openWait = () => rows.findLast((row) => row.is === "wait" && row.to === null);

  for (const event of events) {
    const at = event.seconds;
    const [, activityEvent] = event.kind.match(/^activity_task_(.+)$/) ?? [];
    if (event.kind === "workflow_execution_started") history.started = event;
    else if (event.kind === "workflow_execution_signaled") {
      const wait = openWait();
      if (wait) wait.to = at;
      rows.push({ is: "answer", at, event });
    } else if (event.kind.startsWith("workflow_execution_")) history.ended = event;
    else if (activityEvent && event.activity) {
      let step = openStep(event.activity);
      if (!step || activityEvent === "scheduled") {
        rows.push((step = { is: "step", activity: event.activity, scheduled: at, given: event.given ?? [], tries: [], done: false }));
        if (activityEvent === "scheduled" && firstStartIsLost(event)) step.tries.push({ from: at, to: null, state: "working" });
      }
      const lastTry = step.tries.at(-1);
      if (activityEvent === "started") {
        // A second start of the same step: the try before did not finish.
        if (lastTry && lastTry.to === null) Object.assign(lastTry, { to: at, state: "failed", why: event.why_the_try_before_failed });
        // Temporal keeps only the last start. A first start that says "attempt 2" means the time since the step was scheduled went to tries that failed.
        else if (!lastTry && event.attempt > 1) step.tries.push({ from: step.scheduled, to: at, state: "failed", why: event.why_the_try_before_failed });
        step.tries.push({ from: at, to: null, state: "working", attempt: event.attempt });
      } else if (activityEvent === "completed") {
        if (lastTry) Object.assign(lastTry, { to: at, state: "done" });
        Object.assign(step, { done: true, returned: event.returned });
      } else if (activityEvent !== "scheduled") {
        // A failed, timed-out or cancelled try. A retry may follow, so the step stays open.
        if (lastTry && lastTry.to === null) Object.assign(lastTry, { to: at, state: "failed", why: words(activityEvent) });
        else rows.push({ is: "mark", at, event });
      }
    } else if (event.kind === "timer_started") rows.push({ is: "wait", from: at, to: null, atMost: event.timer_seconds });
    else {
      // Any other timer event ends an open wait. A cancelled timer is only that: the answer came first.
      if (event.kind.startsWith("timer_") && openWait()) openWait().to = at;
      if (event.kind !== "timer_canceled") rows.push({ is: "mark", at, event });
    }
  }
  return history;
}

// A round status mark with its word: running (blue), waiting for a person (amber), completed (green).
const status = (state, word) => el("span", { class: "wf-status", "data-state": state }, el("span", { class: "wf-dot" }), word);

// The head: the status, which loop this is, and four facts. No code name is in it.
// `afterChange` is how long after the docs page changed the loop started, where the recording has that change.
function drawHead({ data, history, state, stateWord, length, startedBy, afterChange }) {
  const { started, ended } = history;
  const fact = (name, ...value) => el("div", { class: "wf-fact" }, el("dt", { text: name }), el("dd", {}, value));
  const result = ended?.returned?.[0];
  const failed = ended && ended.kind !== "workflow_execution_completed";

  return el(
    "header",
    { class: "wf-head" },
    el("div", { class: "wf-title" }, status(state, stateWord), el("strong", { class: "wf-loop", text: `loop ${data.loop}` })),
    el(
      "dl",
      { class: "wf-facts-list" },
      started ? fact("Started", `${timeOfDay(started.at)} UTC`, Number.isFinite(afterChange) ? el("span", { class: "wf-fact-more", text: `${seconds(afterChange)} after the page changed` }) : null) : null,
      startedBy ? fact("Started by", startedBy) : null,
      fact(ended ? "From its start to its end" : "Running for", seconds(length)),
      fact("Result", ended ? (RESULT_NAMES[result] ?? words(result ?? (failed ? ended.kind.replace("workflow_execution_", "") : "ended"))) : "None yet. It has not ended."),
    ),
  );
}

// "What it was started with", one press away under the timeline: the loop's settings in plain
// words with the code name small beside each, then Temporal's own names for the loop.
// <details> with <summary> is the browser's own "show more": no script is needed for it.
function drawStartedWith({ data, history, scripted }) {
  const { started } = history;
  const input = started?.given?.length === 1 && typeof started.given[0] === "object" ? started.given[0] : null;
  const row = (name, code, value) => el("div", {}, el("dt", {}, named(name, code)), el("dd", { text: value }));
  // The stronger model is a word of the site: it can be pressed for its line.
  const settingName = (name) => (name === "escalation_model" ? [term("stronger-model"), " on call"] : (SETTING_NAMES[name] ?? words(name)));
  return el(
    "details",
    { class: "wf-more" },
    el("summary", {}, icon("chevron-right", "wf-more-arrow"), el("span", { text: "What it was started with" })),
    el(
      "dl",
      { class: "wf-input" },
      Object.entries(input ?? {}).map(([name, value]) => row(settingName(name), name, settingValue(name, value, scripted))),
      // Temporal's own names: its id for this loop, its name for the routine, and the queue the worker reads.
      row(["its id in ", term("temporal")], "workflow id", data.workflow),
      started?.workflow_type ? row("Temporal's name for the routine", "workflow type", started.workflow_type) : null,
      started?.task_queue ? row("the queue its worker reads", "task queue", started.task_queue) : null,
    ),
  );
}

// One row of the timeline. `total` is the length of the time axis in seconds.
function drawRow(row, total) {
  const at = (value) => share(value, total);
  const place = (from, to) => ({ style: `--from: ${at(from)}; --to: ${at(to)}`, "data-from": (from / total) * 100, "data-to": (to / total) * 100 });
  const label = (name, facts) => el("span", { class: "wf-label" }, el("span", { class: "wf-name" }, name), el("span", { class: "wf-facts" }, facts));
  const bar = (from, to, attributes, ...inside) =>
    el("span", { class: "wf-bar", "aria-hidden": "true", style: `--left: ${at(from)}; --width: ${at(to - from)}`, ...attributes }, inside);

  if (row.is === "step") {
    const last = row.tries.at(-1);
    const end = last?.to ?? total; // a step that is running, or not started yet, reaches to now
    const severalBars = row.tries.length > 1;
    const isRetry = row.tries.some((one) => one.attempt > 1);
    const queued = row.tries.length ? row.tries[0].from - row.scheduled : total - row.scheduled;
    // A step can end well and still bring back bad news: the API test's verdict was "failed".
    const verdict = row.done && row.returned?.[0]?.verdict === "failed" ? "failed" : null;
    // What is written on the bar of a try that did not finish.
    const onBar = (one) => {
      if (one.state === "lost") return el("span", { class: "wf-bar-words" }, icon("x"), "the worker died");
      if (one.state === "gap") return el("span", { class: "wf-bar-words" }, `no worker on this step, ${seconds((one.to ?? total) - one.from)}`);
      if (one.state === "failed") return el("span", { class: "wf-bar-words" }, icon("x"), `failed${one.why ? `: ${one.why}` : ""}`);
      return one.state === "working" ? el("span", { class: "wf-dot" }) : null;
    };
    // The same, as a sentence for a screen reader: the bars themselves are hidden from it.
    const said = row.tries
      .map((one) => {
        if (one.state === "lost") return `The worker died ${seconds(one.to)} in, in the middle of this step.`;
        if (one.state === "gap") return `No worker on this step for ${seconds((one.to ?? total) - one.from)}${one.why ? `. Temporal noticed: ${one.why}` : ""}.`;
        return one.state === "failed" ? `An earlier try failed${one.why ? `: ${one.why}` : ""}.` : "";
      })
      .filter(Boolean);
    let time;
    if (!last) time = "scheduled, not started yet";
    else if (last.state === "gap") time = el("span", { class: "wf-time", text: `no worker on this step for ${seconds(total - last.from)} so far` });
    else if (last.to === null) time = el("span", { class: "wf-time", text: `${seconds(total - last.from)} so far` });
    else time = el("span", { class: "wf-time", text: seconds(last.to - last.from) });
    return el(
      "li",
      { class: "wf-row", "data-is": "step", "data-on": severalBars ? "no" : null, "data-queued": last ? null : "true", "data-verdict": verdict, ...place(row.scheduled, end) },
      // The time between "scheduled" and "started": the step waited in the queue for a worker.
      queued / total > 0.005 ? bar(row.scheduled, row.scheduled + queued, { class: "wf-bar wf-queue" }) : null,
      row.tries.map((one) => bar(one.from, one.to ?? total, { "data-state": one.state, title: one.state === "gap" && one.why ? `Temporal noticed: ${one.why}` : null }, onBar(one))),
      label(
        [
          // Which model's step this is, where the routine called in a second one.
          row.by ? el("span", { class: "wf-by", "data-by": row.attempt ? "stronger" : "first", text: row.by }) : null,
          el("span", { title: `In the code: ${row.activity}` }, plainStep(row.activity)),
          isRetry ? el("span", { class: "wf-retry" }, icon("rotate-ccw"), `try ${last.attempt}`) : null,
        ],
        [
          time,
          row.model ? el("span", { class: "wf-model", text: row.model }) : null,
          // What the step gave back, in plain words. The raw values show when the pointer rests on them.
          row.done ? el("span", { class: "wf-returned", title: compact(row.returned) }, icon("arrow-right"), row.plain ?? compact(row.returned)) : null,
          said.length ? el("span", { class: "wf-sr", text: said.join(" ") }) : null,
        ],
      ),
    );
  }

  if (row.is === "wait") {
    const open = row.to === null;
    const to = row.to ?? total;
    return el(
      "li",
      { class: "wf-row", "data-is": "wait", ...place(row.from, to) },
      bar(row.from, to, { "data-state": open ? "waiting" : "waited" }, el("span", { class: "wf-dot" })),
      label(open ? "waiting for a person's review" : "waited for a person's review", [
        el("span", { class: "wf-time", text: `${seconds(to - row.from)}${open ? " so far" : ""}` }),
        row.atMost ? el("span", { class: "wf-returned", text: `${longTime(row.atMost)} at most` }) : null,
      ]),
    );
  }

  if (row.is === "answer") {
    const given = row.event.given?.[0] ?? {};
    const answer = given.approved === true ? "approved" : given.action ? (ANSWER_ACTIONS[given.action] ?? `answered: ${words(given.action)}`) : given.approved === false ? "rejected" : "answered";
    return el(
      "li",
      { class: "wf-row", "data-is": "answer", "data-on": "no", ...place(row.at, row.at) },
      el("span", { class: "wf-point", "aria-hidden": "true", style: `--left: ${at(row.at)}` }, icon(given.approved ? "user-check" : "user-round")),
      label(["a person ", el("strong", { class: "wf-answer", text: answer }), el("code", { class: "code-name", text: `signal ${row.event.signal}` })], [
        el("span", { class: "wf-time", text: `at ${seconds(row.at)}` }),
        given.lesson ? el("span", {}, "with a lesson: ", el("code", { text: given.lesson })) : null,
      ]),
    );
  }

  // The routine called in the stronger model: a mark at that moment, between the two models' steps.
  if (row.is === "escalation") {
    return el(
      "li",
      { class: "wf-row", "data-is": "mark", "data-kind": "escalation", "data-on": "no", ...place(row.at, row.at) },
      el("span", { class: "wf-point", "aria-hidden": "true", style: `--left: ${at(row.at)}` }, icon("arrow-up")),
      label(["the stronger model is called in", row.model ? el("code", { class: "code-name", text: row.model }) : null], [el("span", { class: "wf-time", text: `at ${seconds(row.at)}` }), row.why ? el("span", { text: row.why }) : null]),
    );
  }

  // A kind of event this view has no drawing for: a small plain mark, with the kind in words.
  return el(
    "li",
    { class: "wf-row", "data-is": "mark", "data-on": "no", ...place(row.at, row.at) },
    el("span", { class: "wf-point", "aria-hidden": "true", style: `--left: ${at(row.at)}` }),
    label([words(row.event.kind), row.event.activity ? el("code", { class: "code-name", text: row.event.activity }) : null], el("span", { class: "wf-time", text: `at ${seconds(row.at)}` })),
  );
}

// Put each name and each label where it fits. This runs when the timeline is first shown and when its width changes.
// - On a narrow timeline (a phone) the name has its own line above the bar.
// - On a wide one the name goes on the bar when it fits there, like on Temporal's page. Else it goes beside the bar.
// - The facts (how long, what came back) go after the bar when there is room, else before it.
function placeLabels(chart) {
  const rows = [...chart.querySelectorAll(".wf-row")];
  const narrow = chart.clientWidth < 560;
  chart.dataset.narrow = String(narrow);
  // A mark of the axis that would run into the length at the right end is left out.
  const end = chart.querySelector(".wf-axis-end");
  for (const mark of chart.querySelectorAll(".axis-mark:not(.wf-axis-end)")) {
    mark.hidden = false;
    mark.hidden = mark.offsetLeft + mark.offsetWidth + 8 > end.offsetLeft;
  }
  // First let every name and every line of facts take its full width, and read it. Then place them all.
  for (const row of rows) row.dataset.name = "measure";
  const sizes = rows.map((row) => ({ name: row.querySelector(".wf-name").scrollWidth, facts: row.querySelector(".wf-facts").scrollWidth }));
  rows.forEach((row, index) => {
    const width = row.clientWidth;
    const from = (row.dataset.from / 100) * width;
    const to = Math.max((row.dataset.to / 100) * width, from + 8);
    const { name, facts } = sizes[index];
    const room = row.dataset.on === "no" ? 0 : to - from - (row.dataset.is === "wait" ? 44 : 22);
    // A step that has not started has no bar yet, only a dotted line: its label sits on the line.
    const queued = row.dataset.queued === "true";
    row.dataset.name = narrow ? "above" : name <= room && !queued ? "on" : "beside";
    // What sits beside the bar: the facts alone, or the name and the facts together.
    const needed = (row.dataset.name === "beside" ? Math.max(name, facts) : facts) + 28;
    if (queued || (narrow && facts <= room)) row.dataset.place = "on";
    else if (needed <= width - to) row.dataset.place = "after";
    else if (needed <= from) row.dataset.place = "before";
    else if (row.dataset.name === "beside") {
      // A wide row with room on neither side (a step with a long gap in it): the name gets its
      // own line above the bar, as on a phone, and only the facts stay beside the bar.
      row.dataset.name = "above";
      row.dataset.place = facts + 28 <= width - to || width - to >= from ? "after" : "before";
    } else row.dataset.place = width - to >= from ? "after" : "before";
  });
}

// The time axis: round marks, and the full length at the right end.
function timeAxis(total, waits) {
  const mark = (text, attributes) => el("span", { class: "axis-mark", text, ...attributes });
  return el(
    "div",
    { class: "axis", "aria-hidden": "true" },
    ticks(total).map((at) => mark(`${at} s`, { style: `left: ${share(at, total)}` })),
    mark(seconds(total), { class: "axis-mark wf-axis-end" }),
    waits.map((wait) => el("span", { class: "wf-axis-wait", style: band(wait, total) })),
  );
}

// Where a wait lies on the axis, as a CSS left and width.
const band = (wait, total) => `left: ${share(wait.from, total)}; width: ${share((wait.to ?? total) - wait.from, total)}`;

// A try that a dead worker left behind is drawn as two pieces: the time the worker ran the step
// ("lost"), and the time nobody did ("gap"), until Temporal gave the step to a new worker.
// `deaths` are the moments a worker died, in seconds since the workflow started.
function splitAtDeaths(history, deaths, total) {
  for (const row of history.rows.filter((one) => one.is === "step")) {
    row.tries = row.tries.flatMap((one) => {
      const died = deaths.find((at) => one.state !== "done" && at >= one.from && at <= (one.to ?? total));
      if (died === undefined) return [one];
      return [{ from: one.from, to: died, state: "lost" }, { from: died, to: one.to, state: "gap", why: one.why }];
    });
  }
}

// One note under the head: a short label, a bold sentence, and a few quiet words.
const note = (labelText, state, strong, ...quiet) =>
  el("div", { class: "wf-note", "data-state": state }, el("dt", { text: labelText }), el("dd", {}, el("strong", {}, strong), quiet.some(Boolean) ? el("span", { class: "wf-note-words" }, quiet) : null));

// The whole view for one workflow history.
function drawHistory({ file, data }, soFar, { now, ended, recording }) {
  const history = readHistory(soFar.map((thing) => thing.event), data.events);
  // `now` is on the recording's clock. The events count seconds from the workflow's own start.
  // `startedAt` is the workflow's start on the recording's clock, so `inFlow` turns one into the other.
  const startedAt = soFar[0].t - soFar[0].event.seconds;
  const inFlow = (t) => t - startedAt;
  const sinceStart = inFlow(now);
  const lastEvent = soFar.at(-1).event.seconds;
  const total = Math.max(history.ended ? lastEvent : sinceStart, lastEvent, 0.001);
  const happened = (event) => event.t <= now;

  // The other records of this loop: its own file, its decision, and the recording's events about it.
  const loop = recording.loops.find((one) => Number(one.data.loop) === Number(data.loop));
  const events = recording.info.events.filter(happened);
  const ofLoop = (kind) => events.find((event) => event.kind === kind && Number(event.loop) === Number(data.loop));
  const decision = recording.decisions.find((one) => Number(one.data.loop) === Number(data.loop) && recording.seconds(one.data.decided_at) <= now);
  const modelWords = (name) => `${name}${recording.info.models?.find((one) => one.model === name)?.scripted ? " (a scripted model)" : ""}`;
  // What this view has read from the loop's file so far, for "Show the raw record".
  const loopUsed = { loop: loop?.data.loop };

  // A worker that died while this workflow was going.
  const deaths = events.filter((event) => event.kind === "worker_died" && inFlow(event.t) >= 0 && inFlow(event.t) <= total);
  splitAtDeaths(history, deaths.map((event) => inFlow(event.t)), total);

  const waits = history.rows.filter((row) => row.is === "wait");
  const waiting = waits.find((row) => row.to === null);
  const steps = history.rows.filter((row) => row.is === "step");
  // Each finished step's result in plain words. The API tests of this loop are in its own record.
  const checks = (loop?.data.attempts ?? []).map((attempt) => attempt.repair_check).filter(Boolean);
  for (const row of steps) if (row.done) row.plain = plainReturn(row.activity, row.returned, checks);
  const waited = waits.reduce((sum, row) => sum + ((row.to ?? total) - row.from), 0);
  const atMost = waits[0]?.atMost ? `${longTime(waits[0].atMost)} at most` : "";
  const completed = history.ended?.kind === "workflow_execution_completed";
  const result = history.ended?.returned?.[0];
  const crashed = steps.find((row) => row.tries.some((one) => one.state === "gap"));
  const gap = crashed?.tries.find((one) => one.state === "gap");
  const noWorker = gap && gap.to === null;

  let state = history.ended ? (completed ? "completed" : "failed") : waiting ? "waiting" : "running";
  let stateWord = history.ended ? (completed ? "Completed" : words(history.ended.kind.replace("workflow_execution_", ""))) : waiting ? "Waiting for a person" : "Running";
  // Temporal still calls the workflow "running" while no worker is there to run it.
  if (noWorker) [state, stateWord] = ["stalled", "Running, no worker"];

  // The stronger model: where the routine ran "diagnose" twice, each model's steps are labelled,
  // and a mark says when the second model was called in.
  const escalated = ofLoop("escalated");
  if (steps.filter((row) => row.activity === "diagnose").length > 1) {
    let attempt = -1;
    for (const row of steps) {
      if (row.activity === "diagnose") attempt += 1;
      if (attempt < 0 || !["diagnose", "repair"].includes(row.activity)) continue;
      // The loop's file names each model's try: "first model", "stronger model".
      Object.assign(row, { attempt, by: loop?.data.attempts[attempt]?.by ?? null, model: typeof row.given[1] === "string" ? row.given[1] : null });
    }
  }
  if (escalated && loop?.data.escalated_to) {
    Object.assign(loopUsed, { escalated_to: loop.data.escalated_to, why_it_escalated: loop.data.why_it_escalated });
    const at = inFlow(escalated.t);
    const before = history.rows.findIndex((row) => (row.scheduled ?? row.from ?? row.at) >= at);
    history.rows.splice(before < 0 ? history.rows.length : before, 0, { is: "escalation", at, model: loop.data.escalated_to, why: loop.data.why_it_escalated });
  }

  // ---- The answer: where it waited. Where it did not, what is special about this loop.
  // Beside a wait: the way to what happens when nobody answers ("How this part works" says so).
  const ifNobody = () => el("button", { type: "button", class: "wf-lead", "data-opens": "how", "data-at": "heal-review" }, "What if nobody answers?", icon("arrow-down"));
  let figure, said;
  if (waiting) {
    figure = "Waiting for a person";
    said = [`${seconds(waited)} so far.`, atMost ? ` It would wait ${atMost}. ` : " ", ended ? "The recording ends here, with the request still open. " : "", ifNobody()];
  } else if (waits.length) {
    figure = `Waited ${seconds(waited)}`;
    said = ["for a person's review.", atMost ? ` It would have waited ${atMost}. ` : " ", ifNobody()];
  } else if (noWorker) {
    figure = "The worker died";
    said = `${seconds(gap.from)} in. Temporal keeps the routine, and it waits for a worker.`;
  } else if (crashed) {
    figure = "Resumed after a crash";
    said = `The worker died ${seconds(gap.from)} in. A new one carried on ${seconds(gap.to - gap.from)} later.`;
  } else if (result === "unchanged") {
    figure = "No change";
    // The recording's own sentence: "Drift check 318: the page is the same. No AI is called."
    said = ofLoop("page_checked")?.text ?? "It read the docs page and found it the same.";
  } else if (result === "already_rejected") {
    figure = "Nobody was asked again";
    said = ofLoop("not_asked_again")?.text ?? "A person had already answered this same page.";
  } else if (history.ended) {
    figure = "No wait for a person";
    said = `${steps.length} steps ran, one after another, in ${seconds(total)}. Nobody was asked.`;
  } else {
    const step = steps.at(-1);
    figure = `On step ${Math.max(steps.length, 1)}`;
    said = step ? [plainStep(step.activity), ". No wait so far."] : "It has just started.";
  }

  // ---- The notes: what is special about this loop, each from its own record.
  const notes = [];
  for (const death of deaths) {
    // The recording's own sentence about the crash, and the way to the same failure in my test of all failures.
    notes.push(note("Crash", "failed", `The worker died ${seconds(inFlow(death.t))} in.`, death.text, " The same failure is a row of my ", term("catch-table"), "."));
  }
  if (gap && gap.to !== null) {
    const retry = crashed.tries.at(-1);
    const diagnosis = loop?.data.attempts[0]?.diagnosis;
    const madeBefore = crashed.activity === "diagnose" && crashed.done && diagnosis && inFlow(recording.seconds(diagnosis.made_at)) <= gap.from;
    if (madeBefore) loopUsed.attempts = [{ diagnosis: { diagnosis: diagnosis.diagnosis, run: diagnosis.run, made_at: diagnosis.made_at } }];
    // When the new worker was started: the first "start a worker" action after the crash.
    const restart = events.find((event) => actionKind(event) === "worker" && inFlow(event.t) >= gap.from);
    notes.push(
      note(
        "Resumed",
        "completed",
        `A new worker took the step ${seconds(gap.to - gap.from)} after the crash.`,
        restart ? (inFlow(restart.t) - gap.from < 0.005 ? "The new worker was started at the moment of the crash. " : `The new worker was started ${seconds(inFlow(restart.t) - gap.from)} after the crash. `) : "",
        // Temporal's own words for how it noticed are the code name beside the plain ones.
        gap.why ? ["Temporal handed it the step only once it had noticed by itself that the first worker had stopped reporting", el("code", { class: "code-name", text: gap.why }), ". "] : "",
        crashed.done && retry.state === "done" ? `The second try took ${seconds(retry.to - retry.from)}. ` : "",
        madeBefore ? `It found diagnosis ${diagnosis.diagnosis} already saved in the run log at ${timeOfDay(diagnosis.made_at)}, before the worker died, so the AI did not run again.` : "",
      ),
    );
  }
  // What the recording itself lists as not recorded, once the worker has died: the cut-off run's
  // trace and timings. Said here too, with the parts that show the hole.
  const lost = deaths.length ? (recording.info.could_not_be_recorded ?? []) : [];
  if (lost.length) {
    notes.push(note("Lost", "failed", `${lost.length === 1 ? "One record is" : `${lost.length} records are`} incomplete.`, lost.map((line) => `${line.charAt(0).toUpperCase()}${line.slice(1)}. `), "The parts Traces and Timings show what is there."));
  }
  if (escalated && loop?.data.escalated_to) {
    notes.push(note("Stronger model", null, ["It called in ", el("span", { class: "wf-mono", text: modelWords(loop.data.escalated_to) }), "."], `Why: ${loop.data.why_it_escalated}.`));
  }
  const notesRun = recording.runs.find((run) => run.data.run === loop?.data.notes_given_to_run && recording.seconds(run.data.started_at) <= now);
  if (notesRun) {
    loopUsed.notes_given_to_run = loop.data.notes_given_to_run;
    notes.push(note("Notes", null, `Run ${notesRun.data.run} got the notes from the last change.`, "They are in the part \"Published spec\"."));
  }
  if (result === "already_rejected" && loop?.data.matched_earlier_decision) {
    loopUsed.matched_earlier_decision = loop.data.matched_earlier_decision;
    const earlier = recording.decisions.find((one) => one.data.decision === loop.data.matched_earlier_decision)?.data;
    notes.push(
      note("Earlier answer", null, `Decision ${loop.data.matched_earlier_decision} is about this same page.`, earlier?.review ? `It was ${earlier.review.outcome} by a ${earlier.review.by}${earlier.review.note ? `: "${earlier.review.note}"` : ""}. No AI ran.` : ""),
    );
  }
  if (decision) {
    const made = decision.data.decision_made;
    notes.push(
      note(
        "Decided",
        made === "needs_review" ? "waiting" : made === "auto_published" ? "completed" : "failed",
        DECISIONS[made] ?? words(made),
        // "The rule" can be pressed: fixed rules in code decide, not the model.
        ["The ", term("rules", "rule"), "'s reason: \"", ruleInWords(decision.data.why), "\". "],
        el("span", { class: "wf-mono", title: `decision ${decision.data.decision}`, text: `saved in the run log at ${timeOfDay(decision.data.decided_at)} UTC` }),
      ),
    );
  }

  // What started this loop: the last "start the routine" or "start the schedule" before it. Only the schedule is named.
  const starters = events.filter((event) => ["routine", "schedule"].includes(actionKind(event)) && inFlow(event.t) <= 0);
  const startedBy = starters.length && actionKind(starters.at(-1)) === "schedule" ? "the schedule" : null;
  // How long after the docs page changed this loop started: the last change of the page before it.
  // A loop that found the page unchanged started before any change, or checks a page nobody changed.
  const pageChange = events.filter((event) => actionKind(event) === "page" && inFlow(event.t) <= 0).at(-1);
  const afterChange = pageChange && result !== "unchanged" ? -inFlow(pageChange.t) : null;

  const chart = el(
    "div",
    { class: "wf-chart" },
    timeAxis(total, waits),
    el(
      "div",
      { class: "wf-plot" },
      // Behind the rows: a faint line down from each mark of the axis, and a faint amber band over the time of a wait.
      el(
        "div",
        { class: "wf-grid", "aria-hidden": "true" },
        ticks(total).map((mark) => el("span", { style: `left: ${share(mark, total)}` })),
        waits.map((wait) => el("span", { class: "wf-wait-band", style: band(wait, total) })),
      ),
      el("ol", { class: "wf-rows" }, history.rows.map((row) => drawRow(row, total))),
    ),
  );
  // Place the labels when the timeline is first shown, and again only when its width changes.
  let placedAt = 0;
  new ResizeObserver(() => {
    if (chart.clientWidth === placedAt) return;
    placedAt = chart.clientWidth;
    placeLabels(chart);
  }).observe(chart);

  const picked = el(
    "div",
    { class: "wf" },
    el("div", { class: "answer" }, el("p", { class: "answer-figure" }, waits.length ? el("span", { class: "answer-swatch", "aria-hidden": "true" }) : null, figure), el("p", { class: "answer-words" }, said)),
    drawHead({ data, history, state, stateWord, length: total, startedBy, afterChange }),
    notes.length ? el("dl", { class: "wf-notes" }, notes) : null,
    el(
      "section",
      { class: "wf-timeline", "aria-label": "Timeline of the steps" },
      // The workflow itself: a line from its start to its end, or to now while it runs.
      el(
        "p",
        { class: "wf-span" },
        el("span", { class: "wf-span-end" }, icon("play"), history.started ? `started ${timeOfDay(history.started.at)}` : "started"),
        el("span", { class: "wf-span-line", "aria-hidden": "true" }),
        el("span", { class: "wf-span-end", "data-state": state }, history.ended ? `${stateWord.toLowerCase()} ${timeOfDay(history.ended.at)}` : `now, ${seconds(total)} in`, el("span", { class: "wf-dot" })),
      ),
      chart,
    ),
    drawStartedWith({ data, history, scripted: (name) => Boolean(recording.info.models?.find((one) => one.model === name)?.scripted) }),
    // Temporal's own picture is taken at the end of the recording, so it shows only then.
    ended && data.screenshot ? picture(recording.folder + data.screenshot, "The same loop on the screen of Temporal, the program the routine runs on. A screenshot: it lists the same steps, newest first. I hid the run id and the worker's name.") : null,
  );

  // The record files behind this loop's view. A file that holds the ending is shown whole only at the end.
  const raw = [soFar.length === data.events.length ? record(file, data) : record(file, data, { loop: data.loop, workflow: data.workflow, about: data.about, events: soFar.map((thing) => thing.event) })];
  if (loop && (ended || Object.keys(loopUsed).length > 1)) raw.push(ended ? record(loop.file, loop.data) : record(loop.file, loop.data, loopUsed));
  if (decision) {
    const { decision: id, loop: ofLoopId, decision_made, why, decided_at } = decision.data;
    raw.push(ended ? record(decision.file, decision.data) : record(decision.file, decision.data, { decision: id, loop: ofLoopId, decision_made, why, decided_at }));
  }
  return { picked, raw, startedAt: history.started?.at, state: history.ended ? (RESULT_WORDS[result] ?? words(result ?? "ended")) : noWorker ? "no worker" : waiting ? "waiting" : "running" };
}

export function view({ things, recording, now, ended }) {
  if (!things.length) return null;
  // One history per workflow: one per loop of the routine. With more than one, tabs choose
  // between them, and the latest is shown first.
  const histories = recording.temporal
    .map((history) => ({ history, soFar: things.filter((thing) => thing.file === history.file) }))
    .filter((one) => one.soFar.length)
    .map((one) => ({ ...one, ...drawHistory(one.history, one.soFar, { now, ended, recording }) }));
  if (!histories.length) return null;

  const place = el("div", {});
  const chooser = tabs(
    // A tab says in plain words which check of the page it is and how it stands or ended. The
    // loop's number and its start are small beside it.
    histories.map((one, index) => [`${nth(index).replace(/^\w/, (letter) => letter.toUpperCase())} check: ${one.state}`, el("span", { class: "wf-tab-word", text: `loop ${one.history.data.loop}${one.startedAt ? ` \u00b7 ${timeOfDay(one.startedAt)}` : ""}` })]),
    (index) => place.replaceChildren(histories[index].picked),
    histories.length - 1,
  );

  return {
    // With more than one loop, the line sends the visitor to the tabs, and says what a loop is there.
    line: histories.length > 1 ? "Each check of the docs page starts one [[loop]]. Press the other ones too." : undefined,
    picture: el("div", {}, chooser, place),
    raw: histories.flatMap((one) => one.raw),
    source: "Recorded from Temporal, which runs the routine. Events that only Temporal needs are left out.",
  };
}
