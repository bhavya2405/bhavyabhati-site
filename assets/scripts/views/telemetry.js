// The view "telemetry", for the part "grafana". The question: "Where did the time go?"
//
// What it draws, top to bottom:
// 1. the answer: the share of all run time that went to model calls, as one figure
// 2. the same answer as one bar cut in three: model calls, tool calls, the rest of the run
// 3. a waterfall, laid out the way Grafana's trace view is: the names on the left (a run, with
//    its steps indented under it), one time axis on top, and one bar per span, placed at its
//    start and as long as its time. A pressed row shows the span's own numbers, and its code
//    name ("llm_call", "tool_call fetch_page"). The rows themselves carry plain names only:
//    fresh readers took the code names on every row for words they had to know (task 007).
// 4. once the recording has ended: Grafana's own recorded pictures of the same runs
//
// Words used here:
// - A "span" is one timed piece of work: it has a name, a start and a length. A run of the agent
//   is one span (the parent). Each model call and each tool call inside it is a child span.
// - Only spans that have ended by `now` are drawn. A run's own span ends last, so while a run is
//   going its children show first. The run's row is then drawn as "still running", up to `now`.
//
// What differs from scene to scene:
// - The time axis is "seconds since the run started", on one scale for every run. So runs that
//   were minutes apart can be compared, and a run by a scripted model (a few milliseconds per
//   model call) looks as short as it was.
// - With more than two runs, tabs choose the run whose waterfall shows. The newest shows first.
// - A run whose worker was killed has fewer spans than it should, and no span of its own. Its
//   row says how many are there, and the recording's own sentence about it is shown.
// - A recording in which the agent never ran has no span: the view says so.
//
// Front-end ideas used here, in plain words:
// - A bar's place is set in percent of the time axis (`left` and `width`), so the browser keeps
//   every bar on the same axis at any width.
// - Each row is a <button>, so it can be pressed and reached with Tab. `chooser()` from shared.js
//   marks the pressed one and lets the arrow keys move between rows.

import { count, dollars, el, seconds } from "../dom.js";
import { icon } from "../icons.js";
import { term } from "../terms.js";
import { chooser, named, nth, picture, record, tabs, toolName } from "./shared.js";

// The three kinds of time. A bar in the waterfall and a piece of the share bar get the same fill.
const KINDS = {
  model: { label: "model calls", icon: "brain" },
  tool: { label: "tool calls", icon: "wrench" },
  run: { label: "the rest of the run", icon: "bot" },
};

// What a span is, by its name. (Its parent cannot say: in a run with missing spans the parent is missing too.)
const kindOf = (span) => (span.name === "agent_run" ? "run" : span.name === "llm_call" ? "model" : "tool");

// A length of time. A very short one is written in milliseconds, so it does not read as zero.
const took = (value) => (value < 0.1 ? `${Math.round(value * 1000)} ms` : seconds(value));

const capital = (words) => words.charAt(0).toUpperCase() + words.slice(1);

// A span's attributes with plain names, in the order they are shown. The value is written the way the site writes it.
const NUMBERS = [
  ["harness.run_id", "run", (value) => String(value)],
  ["harness.tool", "tool", (value) => named(toolName(value), value)],
  ["harness.model", "model", (value, scripted) => value.split(":").at(-1) + (scripted ? " (a scripted model)" : "")],
  ["harness.steps", "steps", count],
  ["harness.input_tokens", "tokens in", count],
  ["harness.output_tokens", "tokens out", count],
  ["harness.cost_usd", "cost", dollars],
  ["harness.outcome", "outcome", String],
  ["harness.status", "status", String],
  ["harness.end_reason", "why it ended", String],
];

export function view({ things, recording, now, ended }) {
  // No span at all. Once the recording has ended, that is the answer: the agent never ran.
  if (!things.length) return ended ? noRun(recording) : null;
  const { file, data } = recording.telemetry;

  // The ended spans as bars, grouped by run. A bar's start and end are seconds on the recording's clock.
  const runs = [];
  for (const { run, span } of things) {
    let group = runs.find((one) => one.run === run);
    if (!group) runs.push((group = { run, bars: [] }));
    const start = recording.seconds(span.started_at);
    group.bars.push({ span, kind: kindOf(span), start, end: start + span.seconds });
  }
  for (const group of runs) {
    group.bars.sort((a, b) => a.start - b.start || a.span.span - b.span.span);
    group.own = group.bars.find((bar) => bar.kind === "run");
    group.children = group.bars.filter((bar) => bar.kind !== "run");
    group.start = group.bars[0].start;
    group.end = Math.max(...group.bars.map((bar) => bar.end));
    group.order = data.runs.findIndex((one) => one.run === group.run);
    group.expected = data.runs[group.order].spans_expected;
    const ran = recording.runs.find((one) => one.data.run === group.run)?.data;
    group.scripted = ran?.model_is_scripted;
    // A run without its own span is either still going, or its span was never recorded.
    const runEnded = ran ? recording.seconds(ran.started_at) + ran.seconds <= now : ended;
    group.state = group.own ? "whole" : runEnded ? "incomplete" : "running";
    // How long the run's row is: its own span, or up to `now` while it runs, or as far as its spans go.
    group.length = group.own ? group.own.span.seconds : (group.state === "running" ? Math.max(group.end, now) : group.end) - group.start;
    group.name = data.runs.length === 1 ? "one run of the agent" : `${nth(group.order)} run of the agent`;
  }
  runs.sort((a, b) => a.start - b.start);

  // Where the time went, from what has ended: model calls, tool calls, and the rest of each run.
  const sum = (kind) => runs.flatMap((group) => group.children).filter((bar) => bar.kind === kind).reduce((all, bar) => all + bar.span.seconds, 0);
  const runTime = runs.reduce((all, group) => all + (group.own ? group.own.span.seconds : group.end - group.start), 0);
  const time = { model: sum("model"), tool: sum("tool") };
  time.run = Math.max(runTime - time.model - time.tool, 0);

  const spansInFile = data.runs.reduce((all, run) => all + run.spans.length, 0);
  const soFar = things.length < spansInFile;

  const answer = el(
    "div",
    { class: "answer" },
    el("span", { class: "answer-figure", text: `${Math.round((time.model / (runTime || 1)) * 100)}%` }),
    // One time per sentence, with what it measures: the model's answers, out of the runs' whole time.
    el("span", { class: "answer-words", text: `of the agent's run time ${soFar ? "so far " : ""}was spent waiting for the model to answer: ${took(time.model)} of ${took(runTime)}.` }),
  );

  // What the telemetry does not have, in the recording's own words. A run with fewer spans than
  // expected is named once it has ended, never before: that would give the story away.
  const incomplete = runs.filter((group) => group.state === "incomplete");
  const missing = incomplete.length
    ? el(
        "p",
        { class: "tm-missing" },
        icon("triangle-alert"),
        el(
          "span",
          {},
          el("strong", { text: "The timings are incomplete. " }),
          incomplete.map((group) => {
            const said = (recording.info.could_not_be_recorded ?? []).find((line) => line.includes(`run ${group.run}`) && line.includes("span"));
            return capital(said ?? `run ${group.run}: ${count(group.bars.length)} of ${count(group.expected)} spans are there`) + ". ";
          }),
          "The rest of that run was not recorded. The numbers here count only what is there.",
        ),
      )
    : null;

  // The same answer as one bar cut in three. Each piece is as wide as its seconds.
  const shareBar = el(
    "div",
    { class: "tm-share" },
    el(
      "div",
      { class: "tm-share-bar", "aria-hidden": "true" },
      Object.keys(KINDS).map((kind) => {
        const piece = el("span", { class: "tm-piece", "data-kind": kind });
        piece.style.flexGrow = time[kind];
        return piece;
      }),
    ),
    el(
      "ul",
      { class: "tm-legend" },
      Object.entries(KINDS).map(([kind, { label }]) => el("li", {}, el("span", { class: "tm-swatch", "data-kind": kind }), el("span", { class: "tm-legend-name", text: label }), el("span", { class: "tm-legend-time", text: took(time[kind]) }))),
      el("li", { class: "tm-legend-all" }, el("span", { class: "tm-legend-name", text: `${runs.length === 1 ? "one run" : `${runs.length} runs`}${soFar ? " so far" : ""}` }), el("span", { class: "tm-legend-time", text: took(runTime) })),
    ),
  );

  // One scale for every run: the longest run fills the axis. Each run starts at zero.
  const scale = Math.max(...runs.map((group) => group.length)) || 1;

  // With more than two runs, tabs choose whose waterfall shows. Otherwise all runs show.
  const place = el("div", { class: "tm-place" });
  const tabLabel = (group) => [
    el("span", { class: "tm-tab-name", text: `${capital(nth(group.order))} run` }),
    el("span", { class: "tm-tab-about", text: `run ${group.run}${group.scripted ? ", scripted" : ""}${group.state === "incomplete" ? ", incomplete" : group.state === "running" ? ", running" : ""}` }),
  ];
  const choice = runs.length > 2 ? tabs(runs.map(tabLabel), (index) => place.replaceChildren(...drawChart([runs[index]], scale, soFar)), runs.length - 1) : null;
  if (!choice) place.append(...drawChart(runs, scale, soFar));

  // Grafana's own pictures were taken after the recording, so they show only once it has ended.
  const shots = ended ? recording.screenshots.filter((one) => one.shows === "Grafana") : [];

  return {
    picture: el(
      "div",
      { class: "tm" },
      answer,
      missing,
      shareBar,
      choice,
      place,
      el("p", { class: "tm-note" }, icon("info"), el("span", {}, "Each bar is the agent's own timing of that step, read back from Grafana. When Grafana received it is not recorded. The exact numbers are in the ", term("run-log"), ": a total here can differ from it a little.")),
      // The bars are the agent's runs only. The routine around them has its own steps and times, in its own view.
      recording.loops.length ? el("p", { class: "tm-routine" }, el("button", { type: "button", "data-walk": "temporal-server" }, "The time of the repair routine around these runs", icon("arrow-right"))) : null,
      shots.length
        ? el(
            "section",
            { class: "tm-shots" },
            // Grafana can be pressed for its line, once terms.js has one.
            el("h3", { class: "tm-shots-title" }, "Screenshots of ", term("grafana", "Grafana"), ", the tool that keeps the timings, showing the same runs"),
            el("div", { class: "tm-shot-grid" }, shots.map((one) => picture(one.file, one.caption))),
          )
        : null,
    ),
    // The whole file once every span has ended. Before that, only the spans so far, grouped by run.
    raw: [
      soFar
        ? record(file, data, { about: data.about, runs: runs.map((group) => ({ run: group.run, spans: group.bars.map((bar) => bar.span).sort((a, b) => a.span - b.span) })) })
        : record(file, data),
    ],
    source: "Read back from the trace store inside Grafana, on my laptop.",
  };
}

// The agent never ran in this recording: nothing was timed. Said plainly, with the file that shows it.
function noRun(recording) {
  const telemetry = recording.telemetry;
  return {
    picture: el("div", { class: "tm" }, el("div", { class: "answer" }, el("span", { class: "answer-figure", text: "No run" }), el("span", { class: "answer-words", text: "The agent did not run in this recording, so there is no timed piece to show." }))),
    raw: telemetry ? [record(telemetry.file, telemetry.data)] : [],
    source: "Read back from the trace store inside Grafana, on my laptop.",
  };
}

// The waterfall of some runs, and under it the line with the pressed span's numbers.
// `scale` is the number of seconds the whole axis stands for.
function drawChart(groups, scale, soFar) {
  const place = (secondsIn) => (secondsIn / scale) * 100;

  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 30, 60].find((size) => scale / size <= 8) ?? 120;
  const marks = [];
  for (let at = 0; at <= scale + 1e-9; at += step) marks.push(Number(at.toFixed(3)));
  const lines = (className, write) =>
    marks.map((at) => {
      const mark = el("span", { class: place(at) > 92 ? `${className} at-end` : className, text: write ? `${at} s` : null });
      mark.style.left = `${place(at)}%`;
      return mark;
    });

  // One row of the waterfall: the name on the left, the bar on the time axis, the time beside the bar.
  const buttons = [];
  const spans = [];
  const row = (group, bar, name) => {
    const left = place(bar.start - group.start);
    const right = place(bar.end - group.start);
    const shape = el("span", { class: "tm-bar" });
    shape.style.left = `min(${left}%, 100% - 3px)`;
    shape.style.width = `${right - left}%`;
    // The time is written after the bar. Near the right edge it goes before the bar, or inside a bar that fills the row.
    const time = el("span", { class: "tm-time", text: took(bar.span.seconds) });
    if (right < 82) time.style.left = `${right}%`;
    else if (left > 18) {
      time.classList.add("before");
      time.style.right = `${100 - left}%`;
    } else {
      time.classList.add("within");
      time.style.right = `${100 - right}%`;
    }
    const button = el(
      "button",
      { type: "button", class: "tm-row", "data-kind": bar.kind },
      // The plain name only. The span's code name shows with its numbers, once the row is pressed.
      el("span", { class: "tm-name" }, icon(KINDS[bar.kind].icon), el("span", { class: "tm-plain", text: name }), bar.kind === "run" && group.scripted ? el("span", { class: "tm-tag", text: "scripted" }) : null),
      el("span", { class: "tm-track" }, shape, time),
    );
    // A focused row is the chosen row, so the keyboard shows a span's numbers without a press.
    button.addEventListener("focus", () => button.getAttribute("aria-pressed") !== "true" && button.click());
    buttons.push(button);
    spans.push({ bar, name, group });
    return button;
  };

  // A run with no span of its own. Still going: its row runs up to `now`, with no time.
  // Incomplete: its row is as long as the spans that are there, and says how many there are.
  const openRow = (group) => {
    const shape = el("span", { class: "tm-bar" });
    shape.style.left = "0";
    shape.style.width = `${place(group.length)}%`;
    const state =
      group.state === "running"
        ? el("span", { class: "tm-state" }, icon("loader"), "still running")
        : el("span", { class: "tm-state" }, icon("triangle-alert"), `${count(group.bars.length)} of ${count(group.expected)} spans`);
    return el(
      "div",
      { class: `tm-row is-${group.state}`, "data-kind": "run" },
      el("span", { class: "tm-name" }, icon(KINDS.run.icon), el("span", { class: "tm-plain", text: group.name }), state),
      el("span", { class: "tm-track" }, shape),
    );
  };

  const drawn = groups.map((group) =>
    el(
      "div",
      { class: "tm-group" },
      group.own ? row(group, group.own, group.name) : openRow(group),
      group.children.map((bar) => row(group, bar, bar.kind === "model" ? "model call" : `tool: ${toolName(bar.span.attributes["harness.tool"] ?? bar.span.name)}`)),
    ),
  );

  // The pressed span's own numbers, in one light line under the chart.
  const detail = el("div", { class: "tm-detail", "aria-live": "polite" });
  const showNumbers = (index) => {
    const { bar, name, group } = spans[index];
    const pairs = NUMBERS.filter(([key]) => bar.span.attributes[key] !== undefined && bar.span.attributes[key] !== "").map(([key, label, write]) => [label, write(bar.span.attributes[key], group.scripted)]);
    detail.replaceChildren(
      el("p", { class: "tm-detail-name" }, el("span", { class: "tm-swatch", "data-kind": bar.kind }), name),
      el(
        "dl",
        { class: "tm-pairs" },
        // The span's name in the telemetry is one of its facts here, not a second name on every row.
        [["took", took(bar.span.seconds)], ...pairs, ["its name in the telemetry", bar.span.name]].map(([label, value]) => el("div", {}, el("dt", { text: label }), el("dd", {}, value))),
      ),
    );
  };
  // The longest step is chosen at first: it is where most of the time went.
  const steps = spans.map(({ bar }, index) => ({ bar, index })).filter(({ bar }) => bar.kind !== "run");
  const longest = steps.reduce((best, one) => (one.bar.span.seconds > best.bar.span.seconds ? one : best), steps[0] ?? { index: 0 });
  chooser(buttons, longest.index, showNumbers);

  const pieces = groups.reduce((all, group) => all + group.bars.length, 0);
  const chart = el(
    "div",
    { class: "tm-chart" },
    el(
      "div",
      { class: "tm-head" },
      el("span", { class: "tm-count" }, named(`${count(pieces)} timed ${pieces === 1 ? "piece" : "pieces"}${soFar ? " so far" : ""}`, "spans"), el("span", { class: "tm-axis-name", text: "seconds since the run started" })),
      el("div", { class: "tm-axis", "aria-hidden": "true" }, lines("tm-mark", true)),
    ),
    el("div", { class: "tm-rows" }, el("div", { class: "tm-grid", "aria-hidden": "true" }, lines("tm-gridline", false)), drawn),
  );
  return buttons.length ? [chart, detail] : [chart];
}
