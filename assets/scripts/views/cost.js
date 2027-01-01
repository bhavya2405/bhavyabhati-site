// The view "cost", for the part "run-log". The question: "What did this cost?"
//
// The picture, top to bottom:
// 1. the total, as one large number
// 2. where it went: one bar of the total, cut into the model calls, each as wide as its cost
// 3. the limits: one small dial per limit of a run, with how much of it was used. They stand above
//    the ledger: a reader who worries about a runaway cost looks for them first (task 007)
// 4. a ledger: each model call with its tokens in and out as two bars, and its cost
//
// Who can spend money in a recording:
// - a run of the agent: its model calls are in the run's file (recording.runs)
// - the notes writer: a model that is asked for tips after a version is published. Its calls are
//   in the version's file (change_note.tips_calls). It is one more group in the bar and the ledger.
// Only a model call that had finished by `now` is counted, so the total grows while the recording plays.
//
// A scripted model is a stand-in whose replies were written in advance. It is not billed. The
// view says "scripted" wherever such a model shows, so its zero does not read as a real price.
// With more than two runs the ledger folds the calls of the scripted runs (a press on a run's
// line opens them), and the dials show one run at a time.
//
// A cost is written with four decimals everywhere on screen. The exact figure is in the raw record.
//
// A run is named by its place ("First run") with its number in the run log small beside it
// ("no. 318"). The first time, the number can be pressed for what it counts (task 007). A check of
// the docs page that found no change calls no model, and the answer says how many there were,
// so the total reads as the cost of a change, not of a check.
//
// Front-end ideas used here, in plain words:
// - SVG is a drawing made of shapes (a circle, a line, a path), written as elements like
//   the rest of the page. An SVG element is made with `createElementNS`, not `createElement`:
//   that is what `draw()` below is for.
// - A stroke can be dashed with `stroke-dasharray: "30 100"`: 30 units of line, then a gap.
//   With `pathLength="100"` on the shape, the units are percent of its length. So "30 100"
//   draws only the first 30 percent of the line. A dial's used part is drawn this way.
// - `element.style.setProperty("--share", 0.4)` hands one number to the stylesheet. The
//   stylesheet then works the width out from it with `var(--share)`.
// - `aria-expanded` on a button tells a screen reader whether the rows it folds are open.

import { count, dollars, el } from "../dom.js";
import { icon } from "../icons.js";
import { term, withTerms } from "../terms.js";
import { modelDid, modelName, nth, record, tabs } from "./shared.js";

// The page that compares the same cases on several models, with the cost and speed of each.
// This file is in assets/scripts/views/, so the site's top is three folders up.
const MODELS_COMPARED = new URL("../../../projects/agent-ops-harness/failures/#models", import.meta.url).href;

// Plain names for the limits of a run, and how each one's values are written.
const LIMITS = {
  steps: { name: "model calls", used: count, max: count },
  tokens: { name: "tokens", used: count, max: count },
  cost_usd: { name: "cost", used: dollars, max: (value) => `$${value}` },
  seconds: { name: "time", used: (value) => `${value} s`, max: (value) => `${value} s` },
  tool_errors: { name: "tool errors", used: count, max: count },
  rejections: { name: "specs code sent back with errors", used: count, max: count },
  fetches: { name: "page fetches", used: count, max: count },
  reminders: { name: "times code told it to submit", used: count, max: count },
};

const sum = (list, field) => list.reduce((total, item) => total + item[field], 0);
const many = (number, word) => `${count(number)} ${word}${number === 1 ? "" : "s"}`;
const capital = (word) => word[0].toUpperCase() + word.slice(1);
const costOf = (spender) => sum(spender.calls, "cost_usd");

export function view({ things, recording, now, ended }) {
  if (!things.length) return null;

  // Everyone who called a model so far, in time order: the runs, and the notes writer.
  const runs = runsSoFar(recording, now);
  const spenders = [...runs, ...notesSoFar(recording, now)].sort((a, b) => a.start - b.start);
  const calls = spenders.flatMap((spender) => spender.calls);
  calls.forEach((call, index) => (call.number = index + 1));
  const total = sum(calls, "cost_usd");
  // The calls that cost the most are marked, in the bar and in the ledger. With one paid call there is nothing to compare.
  const top = Math.max(0, ...calls.map((call) => call.cost_usd));
  const most = calls.filter((call) => call.cost_usd > 0).length > 1 ? calls.filter((call) => call.cost_usd === top) : [];

  // The checks of the docs page that found no change by now. Such a check calls no model.
  const quietChecks = recording.loops.filter((loop) => loop.data.detect?.outcome === "unchanged" && recording.seconds(loop.data.detect.checked_at) <= now).length;

  const picture = el(
    "div",
    { class: "cost" },
    drawAnswer(spenders, runs, calls, total, ended, quietChecks),
    calls.length ? [total > 0 ? drawSplit(spenders, most) : null, drawLimits(runs), drawLedger(spenders, calls, total, most, ended ? recording.info.cost_usd : null)] : null,
  );

  // The raw record: each run file (only its finished steps while the run is still going), the
  // version file that holds a notes writer's call, and the lines written to the log so far.
  const files = new Map(spenders.map((spender) => [spender.file, spender.ended ? record(spender.file, spender.data) : record(spender.file, spender.data, unfinished(spender))]));
  const raw = [...files.values(), record(recording.folder + "scene.json", null, things.map(({ t, text }) => ({ t, text })))];
  return { picture, raw, source: "The run log's own numbers: the exact ones, where another store differs a little." };
}

// The runs that had started by `now`, each with its finished steps and its finished model calls.
function runsSoFar(recording, now) {
  return recording.runs.flatMap(({ file, data }, index) => {
    const start = recording.seconds(data.started_at);
    if (start > now) return [];
    const hasEnded = start + data.seconds <= now;
    const done = hasEnded ? data.steps : data.steps.filter((step) => start + step.at_seconds + step.seconds <= now);
    const run = { kind: "run", file, data, index, start, ended: hasEnded, done, scripted: data.model_is_scripted, model: modelName(data), tools: done.filter((step) => step.kind === "tool_call") };
    run.only = recording.runs.length === 1; // a recording's one run is "the run", not "the first run"
    run.calls = done.filter((step) => step.kind === "llm_call").map((step) => ({ ...step, by: run, does: modelDid(data.steps, step) }));
    return [run];
  });
}

// The notes writer's calls that had finished by `now`. Each is a spender with one model call.
function notesSoFar(recording, now) {
  return recording.versions.flatMap(({ file, data }) =>
    (data.change_note?.tips_calls ?? []).flatMap((call) => {
      const start = recording.seconds(call.started_at);
      if (start + call.seconds > now) return [];
      const writer = { kind: "notes", file, data, id: call.tips_call, start, ended: true, scripted: call.model_is_scripted, model: modelName(call), tools: [] };
      writer.calls = [{ ...call, by: writer, does: `write tips for the next repair (${call.outcome})` }];
      return [writer];
    }),
  );
}

// A run that is still going, for the raw record: the file's own fields, with the finished steps only.
function unfinished({ data, done }) {
  return { run: data.run, loop: data.loop, model: data.model, model_is_scripted: data.model_is_scripted, started_at: data.started_at, steps: done };
}

// "First run", with the run's number in the run log small beside it. The notes writer has its own name.
// `long` makes the number a word that can be pressed, where a reader first meets it: "no. 318".
const label = (spender, long = false) =>
  spender.kind === "notes"
    ? ["The notes writer", el("code", { class: "code-name", text: `tips call ${spender.id}` })]
    : [spender.only ? "The" : capital(nth(spender.index)), " run", " ", el("code", { class: "code-name" }, long ? term("run", `no. ${spender.data.run}`) : `no. ${spender.data.run}`)];

// The small tag that says a model is scripted. It has a shape (a dashed outline) and a word.
const scriptedTag = () => el("span", { class: "cost-scripted", text: "scripted" });

// A small heading over one piece of the picture, with an icon.
const heading = (iconName, text) => el("h3", { class: "cost-label" }, icon(iconName), text);

// --- 1. The answer: the total, very large.
function drawAnswer(spenders, runs, calls, total, ended, quietChecks) {
  const going = spenders.some((spender) => !spender.ended);
  const writers = spenders.length - runs.length;
  // A check that found no change is free: said here, so the total reads as the cost of a change.
  const checksWords = quietChecks ? `${many(quietChecks, "check")} of the page found no change and called no model` : "";
  const words = calls.length
    ? `${going ? "so far, " : ""}for ${many(runs.length, "run")}${writers ? ` and ${many(writers, "call")} of the [[notes-writer|notes writer]]` : ""}, ${count(calls.length)} [[model-call|${calls.length === 1 ? "model call" : "model calls"}]] in all${checksWords ? `. ${capital(checksWords)}.` : ""}`
    : ended
      ? `No model was called in this recording${checksWords ? `: ${checksWords}` : ""}.`
      : "No model call has finished yet.";
  // How many of the runs used a scripted model: said in words, so a zero is not read as a price.
  const scripted = runs.filter((run) => run.scripted).length;
  const scriptedWords = !scripted
    ? null
    : scripted === runs.length
      ? `${runs.length === 1 ? "The run" : runs.length === 2 ? "Both runs" : `All ${count(runs.length)} runs`} used a [[scripted-model|scripted model]]. A scripted model is not billed.`
      : `${count(scripted)} of the ${count(runs.length)} runs used a [[scripted-model|scripted model]]. A scripted model is not billed.`;
  const cents = total * 100;
  return el(
    "div",
    { class: "answer cost-answer" },
    el("span", { class: "answer-figure", text: dollars(total) }),
    el(
      "div",
      { class: "cost-words" },
      drawCent(cents),
      el(
        "div",
        {},
        // The coin is one cent. It is left out when there is nothing to show, or when the total is a cent or more.
        // Its filled slice shows how much of it was spent, so the words need no share to work out.
        cents > 0 && cents < 1 ? el("p", { class: "cent", text: "less than one cent" }) : null,
        el("p", { class: "answer-words" }, withTerms(words)),
        scriptedWords ? el("p", { class: "cost-scripted-words" }, scriptedTag(), withTerms(scriptedWords)) : null,
        // The way to the same cases on other models, with the cost and speed of each.
        el("a", { class: "cost-models", href: MODELS_COMPARED }, "Cost and speed with other models, in one table", icon("arrow-right")),
      ),
    ),
  );
}

// One cent as a coin, filled as far as the total goes. It shows how small the number is.
function drawCent(cents) {
  if (cents <= 0 || cents >= 1) return null;
  return draw("svg", { viewBox: "0 0 40 40", class: "cent-coin", "aria-hidden": "true" },
    // The filled slice: a thick dashed circle. Its radius is half the coin's, so the stroke fills the coin like a pie.
    draw("circle", { class: "cent-slice", cx: 20, cy: 20, r: 9, pathLength: 100, "stroke-dasharray": `${cents * 100} 100`, transform: "rotate(-90 20 20)" }),
    draw("circle", { class: "cent-edge", cx: 20, cy: 20, r: 18 }),
  );
}

// --- 2. Where it went: the total as one bar, cut into the paid model calls in order.
function drawSplit(spenders, most) {
  // A piece grows by its cost in millionths of a dollar, so the pieces share the bar's width by cost.
  const grow = (element, cost) => {
    element.style.flexGrow = String(Math.max(cost * 1e6, 1));
    return element;
  };
  const piece = (call) =>
    grow(
      el(
        "div",
        { class: most.includes(call) ? "split-call most" : "split-call" },
        el("span", { class: "split-flag", text: most.includes(call) ? "the most" : "" }),
        el("span", { class: "split-piece" }, el("b", { text: call.number })),
        el("span", { class: "split-cost", text: dollars(call.cost_usd) }),
      ),
      call.cost_usd,
    );
  const group = (spender) =>
    grow(
      el(
        "div",
        { class: "split-run" },
        el("div", { class: "split-calls" }, spender.calls.map(piece)),
        el("span", { class: "split-brace" }),
        el("p", { class: "split-bracket" }, el("span", {}, label(spender, true)), el("span", { class: "split-sum", text: dollars(costOf(spender)) })),
      ),
      costOf(spender),
    );
  // Only who was billed is in the bar. A scripted model's calls would be pieces with no width.
  const paid = spenders.filter((spender) => costOf(spender) > 0);
  const free = spenders.filter((spender) => spender.calls.length && costOf(spender) === 0 && spender.scripted);
  const numbers = most.map((call) => el("b", { text: call.number }));
  // What the dearest calls did: "write the spec". One sentence for the numbers, one for what they are.
  const did = [...new Set(most.map((call) => call.does))].join(", or ");
  return el(
    "section",
    { class: "split" },
    heading("coins", "Where it went"),
    el("div", { class: "split-bar" }, paid.map(group)),
    el(
      "p",
      { class: "split-most" },
      most.length ? el("span", {}, most.length === 1 ? "Model call " : "Model calls ", numbers.flatMap((number, index) => (index ? [" and ", number] : [number])), ` cost the most. ${most.length === 1 ? "Its" : "Their"} job: ${did}.`) : null,
      free.length ? el("span", {}, scriptedTag(), `${capital(many(free.length, "scripted run"))} ${free.length === 1 ? "is" : "are"} not in the bar: nothing was billed for ${free.length === 1 ? "it" : "them"}.`) : null,
    ),
  );
}

// --- 4. The ledger: each model call with its tokens in and out, and its cost.
function drawLedger(spenders, calls, total, most, recordingsTotal) {
  // One scale for every bar: the largest token count of any finished call.
  const longest = Math.max(...calls.flatMap((call) => [call.input_tokens, call.output_tokens]));
  const bar = (kind, tokens) => {
    const line = el(
      "div",
      { class: `tok tok-${kind}` },
      el("span", { class: "tok-word", text: kind }),
      el("span", { class: "tok-bar" }),
      el("span", { class: "tok-count", text: count(tokens) }),
    );
    line.style.setProperty("--share", String(tokens / longest));
    return line;
  };
  // What a cost cell says: the amount, and for a scripted model the word "scripted" before it.
  const cost = (amount, scripted) => el("span", { class: "ledger-cost" }, scripted ? scriptedTag() : null, dollars(amount));
  const row = (call) =>
    el(
      "div",
      { class: "ledger-row" },
      el("b", { class: most.includes(call) ? "ledger-n most" : "ledger-n", text: call.number }),
      el("span", { class: "ledger-name", text: call.does }),
      el("div", { class: "ledger-tokens" }, bar("in", call.input_tokens), bar("out", call.output_tokens)),
      cost(call.cost_usd, call.by.scripted),
    );
  const sums = (list) => `${count(sum(list, "input_tokens"))} in, ${count(sum(list, "output_tokens"))} out`;

  // With more than two runs, the calls of a scripted run start folded: its one line of sums says enough.
  const fold = spenders.length > 2;
  const group = (spender) => {
    const rows = el("div", { class: "ledger-calls" }, spender.calls.map(row));
    const chevron = el("span", { class: "ledger-fold" });
    const head = el(
      "button",
      { type: "button", class: "ledger-run" },
      el("span", { class: "ledger-run-name" }, label(spender)),
      el("span", { class: "ledger-model", text: spender.model }),
      spender.ended ? null : el("span", { class: "ledger-going" }, icon("loader"), "still running"),
      chevron,
    );
    const open = (isOpen) => {
      rows.hidden = !isOpen;
      head.setAttribute("aria-expanded", String(isOpen));
      chevron.replaceChildren(many(spender.calls.length, "call"), icon(isOpen ? "chevron-up" : "chevron-down"));
    };
    head.addEventListener("click", () => open(rows.hidden));
    open(!(fold && spender.scripted));
    return [
      head,
      rows,
      el(
        "div",
        { class: "ledger-row ledger-sub" },
        el("span", { class: "ledger-name", text: spender.kind === "notes" ? "this call" : spender.ended ? "this run" : "this run, so far" }),
        el("span", { class: "ledger-tokens", text: sums(spender.calls) }),
        cost(costOf(spender), spender.scripted),
      ),
    ];
  };

  // A tool call has no tokens in the run log. Say so only if that is what the records show.
  const tools = spenders.flatMap((spender) => spender.tools);
  const toolsAreFree = tools.length && tools.every((step) => step.input_tokens === undefined && step.output_tokens === undefined);
  // Once the recording has ended, the sum is held against the recording's own total.
  const matches = recordingsTotal !== null && dollars(recordingsTotal) === dollars(total);

  return el(
    "section",
    { class: "ledger" },
    heading("receipt", el("span", {}, "What each ", term("model-call"), " cost")),
    el(
      "div",
      { class: "ledger-book" },
      el(
        "div",
        { class: "ledger-row ledger-head", "aria-hidden": "true" },
        el("span", { class: "ledger-name", text: "what the call did" }),
        el("span", { class: "ledger-tokens", text: "tokens in and out" }),
        el("span", { class: "ledger-cost", text: "cost" }),
      ),
      spenders.filter((spender) => spender.calls.length).map(group),
      el(
        "div",
        { class: "ledger-row ledger-total" },
        el("span", { class: "ledger-name", text: "Total" }),
        el("span", { class: "ledger-tokens", text: sums(calls) }),
        cost(total, false),
      ),
    ),
    el(
      "p",
      { class: "ledger-notes" },
      toolsAreFree ? el("span", {}, icon("wrench"), `${capital(many(tools.length, "tool call"))}. A tool call uses no tokens.`) : null,
      matches ? el("span", {}, icon("check"), `These calls add up to the total in the recording's own file, ${dollars(recordingsTotal)}.`) : null,
      el("span", {}, icon("braces"), "Costs show four decimals. The exact figures are in the saved files."),
    ),
  );
}

// --- 3. The limits: one dial per limit of a run. With more than two runs, tabs choose the run.
function drawLimits(runs) {
  if (!runs.length) return null;
  // One line on top: which limit stopped which run, or that none did once every run has ended.
  const stops = runs.flatMap((run) => (run.ended ? run.data.limits.filter((limit) => limit.stopped_the_run).map((limit) => ({ run, limit })) : []));
  const allEnded = runs.every((run) => run.ended);
  const nameOf = (limit) => LIMITS[limit]?.name ?? limit.replaceAll("_", " ");
  const dials = (run) =>
    el(
      "div",
      { class: "limits-run" },
      el("p", { class: "limits-name" }, el("span", {}, label(run)), run.scripted ? scriptedTag() : null, run.ended ? null : el("span", { class: "limits-going", text: "so far" })),
      // With the runs under each other, the reminders' name can be pressed on the first run only. With tabs, one run shows at a time.
      el("ul", { class: "gauges" }, limitsOf(run).map((limit) => drawGauge(limit, runs.length > 2 || run === runs[0]))),
    );
  const place = el("div", { class: "limits-runs" });
  // The newest run shows first. Its tab names its model, so the six tabs can be told apart.
  const choice =
    runs.length > 2
      ? tabs(runs.map((run) => [el("span", { class: "limits-tab-name" }, capital(nth(run.index)), " run"), el("span", { class: "limits-tab-model", text: run.data.model.split(":").at(-1) + (run.scripted ? ", scripted" : "") })]), (index) => place.replaceChildren(dials(runs[index])), runs.length - 1)
      : null;
  if (!choice) place.append(...runs.map(dials));
  return el(
    "section",
    { class: "limits" },
    // The heading says what happens at a limit. "limits" can be pressed for its line.
    heading("gauge", el("span", {}, "Code stops a run that reaches one of these ", term("limits"))),
    stops.map(({ run, limit }) => el("p", { class: "limits-verdict stopped" }, icon("octagon-x"), `The limit on ${nameOf(limit.limit)} stopped ${run.only ? "the" : `the ${nth(run.index)}`} run.`)),
    !stops.length && allEnded ? el("p", { class: "limits-verdict", text: runs.length === 1 ? "No limit stopped the run." : "No limit stopped a run." }) : null,
    choice,
    place,
  );
}

// The limits of a run. Its final values may show only once the run has ended. For a run
// still going, three can be worked out from its finished model calls. The others are left out.
function limitsOf(run) {
  if (run.ended) return run.data.limits;
  const tokens = sum(run.calls, "input_tokens") + sum(run.calls, "output_tokens");
  const known = { steps: run.calls.length, tokens, cost_usd: sum(run.calls, "cost_usd") };
  return run.data.limits.filter(({ limit }) => limit in known).map(({ limit, max }) => ({ limit, max, used: known[limit], stopped_the_run: false }));
}

// One dial: a half circle from nothing (left) to the limit (right). The used part is drawn
// bright, and a needle points at it. A limit that stopped the run is red, with a word.
function drawGauge({ limit, used, max, stopped_the_run: stopped }, pressable = true) {
  // A limit this file has no plain name for is written as it is in the record, with its numbers as counts.
  const how = LIMITS[limit] ?? { name: limit.replaceAll("_", " "), used: count, max: count };
  const part = Math.min(Math.max(used / (max || 1), 0), 1);
  // The needle turns from pointing left (nothing used) to pointing right (all used).
  const angle = Math.PI * (1 - part);
  const tip = { x: 50 + 28 * Math.cos(angle), y: 50 - 28 * Math.sin(angle) };
  const arc = "M 8 50 A 42 42 0 0 1 92 50";
  const dial = draw("svg", { viewBox: "0 0 100 58", class: "gauge-dial", "aria-hidden": "true" },
    draw("path", { class: "gauge-track", d: arc }),
    draw("path", { class: "gauge-used", d: arc, pathLength: 100, "stroke-dasharray": `${part * 100} 100` }),
    // Five small marks: nothing, a quarter, half, three quarters, the limit.
    [0, 0.25, 0.5, 0.75, 1].map((at) => {
      const turn = Math.PI * (1 - at);
      const point = (radius) => ({ x: (50 + radius * Math.cos(turn)).toFixed(2), y: (50 - radius * Math.sin(turn)).toFixed(2) });
      return draw("line", { class: "gauge-mark", x1: point(31).x, y1: point(31).y, x2: point(35).x, y2: point(35).y });
    }),
    draw("line", { class: "gauge-needle", x1: 50, y1: 50, x2: tip.x.toFixed(2), y2: tip.y.toFixed(2) }),
    draw("circle", { class: "gauge-hub", cx: 50, cy: 50, r: 4 }),
  );
  return el(
    "li",
    { class: stopped ? "gauge stopped" : "gauge" },
    dial,
    el("span", { class: "gauge-value", text: how.used(used) }),
    el("span", { class: "gauge-max", text: `of ${how.max(max)}` }),
    // A reminder is a word of the site: its name here can be pressed for its line.
    el("span", { class: "gauge-name" }, limit === "reminders" && pressable ? term("reminder", how.name) : how.name),
    stopped ? el("span", { class: "gauge-stop" }, icon("octagon-x"), "stopped the run") : null,
  );
}

// Make one SVG element, the way el() makes an HTML element.
function draw(tag, attributes = {}, ...children) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children.flat());
  return element;
}
