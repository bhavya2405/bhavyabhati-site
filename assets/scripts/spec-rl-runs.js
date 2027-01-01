// The spec-rl chain, read from one page's recorded runs (task 010, made strict in task 011).
//
// The spec-rl page plays a docs page on a chain of six boxes:
//   Docs page -> Local model writes -> Code grades -> Sonnet writes tips -> Local model again -> Code grades
//
// This file reads the recorded runs of one page and works out what the chain, the time chart
// and an opened box show. It draws nothing, like loop-chain.js does for the harness, so every
// function here can be read and checked without a browser.
//
//   loadPlay(page, repeat)        fetch the runs of one page: a "play"
//   barsOf(play)                  the bars of the time chart: one per recorded step
//   silentRows(play)              the rows the records hold no time for
//   chainAt(play, reached, now)   what each box shows at one moment, and who did it
//   stepsInside(play, box, ...)   a box's own steps, for level 2: the same steps as its bars
//   apart(play)                   do the two runs differ in the page's version, or by hours?
//
// The rule (task 011): every light, bar and symbol is one recorded event, on the box it
// belongs to, at its recorded time. Which record stands behind each box, from
// data/spec-rl/notes_pages.json and the trace files it names:
//   Docs page             the input. It lights once, when the draft run starts, from that run's
//                         own record of the page it was given (`run.page`). The data holds no
//                         time for the page itself, so it has no bar
//   Local model writes    `draft_trace`: the draft the tips were written about, with no tips.
//                         One bar per step of the run. A page fetch is one of those steps: it
//                         shows inside this box, and never on Docs page
//   Code grades           that run's grade (`run.grades`). The data keeps the grade and no time
//                         for the grading, so it has no bar
//   Sonnet writes tips    `tips_traces`: every call of the notes writer for this page, one bar
//                         per call. A call whose answer code refused is there too
//   Local model again     `trace_with_tips` of the chosen repeat: tips in the prompt
//   Code grades           that run's grade
//
// Who did a step is read from the step's own record: a step of the kind "llm_call" is the
// model, every other step is plain code. A grade is code's. The docs page is a vendor's, so
// it is the outside world's.
//
// A step's state is the record's too, from its `outcome`: "ok", "saved" or "sent" is done,
// "error" is failed, and any other outcome ("rejected", "problems", "refused", a security
// event) is a thing code stopped on purpose: blocked.
//
// Where each time comes from: each step's `started_at` and `ms`, in the run's trace file. The
// clock starts at 0 when the draft run starts. The runs were made hours apart, and the time
// chart shortens those gaps itself.

import { count, countOf, getJson } from "./dom.js";
import { fewWords } from "./loop-chain.js";

// ---- The boxes, in the chain's order.
//   belongs   where the box belongs: the outside world or the system. It gives the box its shape
//   icon      the one icon of the part, for the head of the opened box
// Who does a box is not written here. It is read from the record that lit it (chainAt).
export const BOXES = [
  { id: "docs", name: "Docs page", belongs: "world", icon: "file-text" },
  { id: "first", name: "Local model writes", belongs: "system", icon: "cpu" },
  { id: "grade", name: "Code grades", belongs: "system", icon: "list-checks" },
  { id: "tips", name: "Sonnet writes tips", belongs: "system", icon: "file-pen-line" },
  { id: "again", name: "Local model again", belongs: "system", icon: "cpu" },
  { id: "regrade", name: "Code grades", belongs: "system", icon: "list-checks" },
];

// What a row of the time chart says when the records hold no time for it.
export const NO_TIME = "no time recorded";
// The outcomes of a step that went well, as the run log writes them.
const WENT_WELL = ["ok", "saved", "sent"];
// Two runs made at least this many seconds apart were "made hours apart".
const AN_HOUR = 3600;

// A trace's file under data/, as openTrace takes it. getJson wants ".json" added.
export const traceFile = (id) => `spec-rl/traces/${id}`;
// Where a fact was read: the file, and the entry in it.
const sourceOf = (id, entry) => `data/${traceFile(id)}.json, ${entry}`;

// How many of a page's repeats passed each way: { runs, alone, tips }.
export function passes(page) {
  const passed = (field) => page.repeats.filter((one) => one[field]).length;
  return { runs: page.repeats.length, alone: passed("passed_without_notes"), tips: passed("passed_with_tips") };
}

// ---- Load the runs of one page.
//
// It gives back a "play":
//   page, repeat     the page's entry in notes_pages.json, and the chosen one of its repeats
//   first, again     the two runs of the local model: { box, gradeBox, id, trace, from, to,
//                    steps, grade, ok }. Times are seconds since the draft run started. `to`
//                    is where the run's last step ends
//   calls            the notes writer's calls, in time order: { id, trace, from, to, steps, saved }
//   beats            the story, one piece at a time: { kind, box, from, to }. A run is one
//                    beat for its box, then one for its grade. The player shows each beat
//                    for the same few seconds, whatever its real length
//   end              the time of the last thing recorded
// A step is the record's own step with: place (its place in the file), from, to, who, state
// (how it ended), source (the file and the entry).
export async function loadPlay(page, repeatNumber) {
  const repeat = page.repeats.find((one) => one.repeat === Number(repeatNumber)) ?? page.repeats[0];
  const [draft, withTips, ...writers] = await Promise.all([page.draft_trace, repeat.trace_with_tips, ...page.tips_traces].map((id) => getJson(`${traceFile(id)}.json`)));
  const start = Date.parse(draft.run.started_at);
  const at = (time) => (Date.parse(time) - start) / 1000;

  const readSteps = (trace) =>
    trace.steps.map((step, place) => {
      const from = at(step.started_at);
      const state = step.outcome === "error" ? "failed" : WENT_WELL.includes(step.outcome) ? "done" : "blocked";
      return { ...step, place, from, to: from + step.ms / 1000, who: step.kind === "llm_call" ? "model" : "code", state, source: sourceOf(trace.id, `step ${step.seq}`) };
    });
  const recordOf = (trace) => {
    const steps = readSteps(trace);
    const from = at(trace.run.started_at);
    return { id: trace.id, trace, from, to: Math.max(from, ...steps.map((step) => step.to)), steps };
  };
  const runOf = (trace, box, gradeBox) => ({ ...recordOf(trace), box, gradeBox, grade: trace.run.grades?.at(-1) ?? null, ok: trace.run.outcome.status === "done" });
  const first = runOf(draft, "first", "grade");
  const again = runOf(withTips, "again", "regrade");
  const calls = writers.map((trace) => ({ ...recordOf(trace), saved: trace.run.outcome.status === "saved" })).sort((one, other) => one.from - other.from);

  // The beats, in the chain's order. A record with no step, or a run with no grade, has no
  // beat: there is no event to light its box from.
  const beats = [];
  const addRun = (run) => {
    if (run.steps.length) beats.push({ kind: run.box, box: run.box, run, from: run.steps[0].from, to: run.to });
    if (run.grade) beats.push({ kind: run.gradeBox, box: run.gradeBox, run, from: run.to, to: run.to });
  };
  addRun(first);
  calls.filter((call) => call.steps.length).forEach((call, index) => beats.push({ kind: index ? "tips-more" : "tips", box: "tips", call, from: call.steps[0].from, to: call.to }));
  addRun(again);

  return { page, repeat, first, again, calls, beats, end: Math.max(first.to, again.to, ...calls.map((call) => call.to)) };
}

// ---- The steps of a box, as level 2 and the time chart both show them.
//
// A step here is { name, code, who, from, to, ended, says, open, source }:
//   name     what the step is, in plain words
//   code     the step's own name in the run log, or null for a model call
//   ended    the state it ended in: done, failed or blocked
//   says     its result in a few words
//   open     where its record opens: { trace, place, title }
// The two grades and the docs page have no steps in the data.
const TOOL_STEPS = { fetch_page: "Code fetches the page", validate_spec: "Code checks the spec" };
function runStep(run, step) {
  const next = run.steps[step.place + 1];
  const isModel = step.who === "model";
  let name = step.name;
  // A model call is named by what it asks code to do next.
  if (isModel) name = next?.name === "fetch_page" ? "The model asks for the page" : ["validate_spec", "submit_spec"].includes(next?.name) ? "The model writes the spec" : "The model answers";
  else if (step.name === "submit_spec" && step.kind === "tool_call") name = step.outcome === "ok" ? "Code accepts the spec" : "Code sends the spec back";
  else if (step.kind === "tool_call") name = TOOL_STEPS[step.name] ?? step.name;
  else if (step.kind === "extra_check") name = step.name === "review" ? "Code asks it to look again" : "A rule of mine checks it";
  else if (step.kind === "security") name = "Code notes a security event";
  const says = isModel ? `${count(step.input_tokens)} tokens in, ${count(step.output_tokens)} out` : step.outcome;
  return { name, code: isModel ? null : step.kind === "security" ? step.outcome : step.name, who: step.who, from: step.from, to: step.to, ended: step.state, says, open: { trace: run.id, place: step.place, title: `Run ${run.id}` }, source: step.source };
}
function callStep(call, step) {
  const outcome = call.trace.run.outcome;
  const says = step.state === "done" ? `${count(step.input_tokens)} tokens in, ${count(step.output_tokens)} out` : (outcome.end_reason ?? step.outcome);
  return { name: step.who === "model" ? "The hosted model writes tips" : step.name, code: null, who: step.who, from: step.from, to: step.to, ended: step.state, says, open: { trace: call.id, place: step.place, title: `The notes writer's call ${call.id}` }, source: step.source };
}
// The steps of one box, each with the record it is a step of.
function stepsOf(play, boxId) {
  const run = [play.first, play.again].find((one) => one.box === boxId);
  if (run) return run.steps.map((step) => ({ record: run, ...runStep(run, step) }));
  if (boxId === "tips") return play.calls.flatMap((call) => call.steps.map((step) => ({ record: call, ...callStep(call, step) })));
  return [];
}

// ---- The bars of the time chart: one per recorded step, on the row of the step's box.
// A bar is { row, from, to, state, says, moment, who, source }. A step with no length in the
// records (`ms` 0) is a moment. The docs page and the two grades have no bar.
export function barsOf(play) {
  return BOXES.flatMap((box) => stepsOf(play, box.id).map((step) => ({ row: box.id, from: step.from, to: step.to, state: step.ended, says: `${step.name}: ${step.says}.`, moment: step.to <= step.from, who: step.who, source: step.source }))).sort((one, other) => one.from - other.from);
}

// The rows with no bar: { box id: "no time recorded" }.
export function silentRows(play) {
  return Object.fromEntries(BOXES.filter((box) => !stepsOf(play, box.id).length).map((box) => [box.id, NO_TIME]));
}

// ---- What each box shows at one moment.
//
// `reached` is how many beats have started, `now` the recording's clock. It gives back
// { id: { state, words, said, who, whoFrom, count } } for every box:
//   state     one of the six states of chain.js. A box is lit only once its own beat has started
//   words     one result, five words or fewer
//   said      one full sentence
//   who       who did it, read from the record: "model", "code" or "world". A box that is
//             not reached has none
//   whoFrom   the file and the entry `who` was read from
//   count     a second small fact on the box, { state, words }: how many answers of the notes
//             writer code refused
//   inside    a second small fact that is said only inside the opened box, { state, words }:
//             how many times code sent a run's spec back. It is by design and on almost every
//             run, so it is not on the box itself (task 012)
export function chainAt(play, reached, now) {
  const boxes = Object.fromEntries(BOXES.map((box) => [box.id, { state: "none", words: "", said: null, who: null, whoFrom: null, count: null }]));
  const lit = play.beats.slice(0, reached);
  const blockedCount = (number, word) => (number ? { state: "blocked", words: `${count(number)} ${word}` } : null);
  const sentBack = (number) => (number ? { state: "blocked", words: `sent back ${countOf(number, "time")}` } : null);

  // The docs page: lit once, by the draft run's own record of the page it was given.
  const given = play.first.trace.run.page;
  if (lit.length) boxes.docs = { state: "done", words: `version ${count(given.version)}`, said: `Run ${play.first.id} was given version ${count(given.version)} of this page.`, who: given.vendor ? "world" : null, whoFrom: sourceOf(play.first.id, "run.page.vendor"), count: null };

  for (const run of [play.first, play.again]) {
    const data = run.trace.run;
    // The run's box. Its words follow the newest step that has started. Who did it is the step
    // that lit the box, the run's first: the same rule as on the harness page (loop-chain.js).
    const step = run.steps.filter((one) => one.from <= now).at(-1);
    if (step && lit.some((beat) => beat.kind === run.box)) {
      const over = now >= run.to;
      boxes[run.box] = {
        state: over ? (run.ok ? "done" : "failed") : "working",
        words: over ? fewWords(data.outcome.end_kind) : `step ${count(step.seq)} of ${count(run.steps.length)}`,
        said: over ? `Run ${run.id} ended: ${data.outcome.end_kind}${data.outcome.end_reason ? `, ${data.outcome.end_reason}` : ""}.` : `Run ${run.id} is at step ${count(step.seq)} of ${count(run.steps.length)}.`,
        who: run.steps[0].who,
        whoFrom: run.steps[0].source,
        count: null,
        inside: sentBack(run.steps.filter((one) => one.state === "blocked" && one.to <= now).length),
      };
    }
    const grade = run.grade;
    if (grade && lit.some((beat) => beat.kind === run.gradeBox)) {
      const differ = grade.mistakes.length ? countOf(grade.mistakes.length, "fact differs", "facts differ") : "did not pass";
      boxes[run.gradeBox] = { state: grade.passed ? "done" : "failed", words: grade.passed ? "passed" : differ, said: grade.passed ? `Run ${run.id} passed: every graded fact matches the answer key.` : `Run ${run.id} did not pass${grade.mistakes.length ? `: ${differ} from the answer key` : ""}.`, who: "code", whoFrom: sourceOf(run.id, "run.grades"), count: null };
    }
  }

  // The notes writer: the newest call whose beat has started.
  const calls = lit.filter((beat) => beat.box === "tips").map((beat) => beat.call);
  const call = calls.at(-1);
  const step = call?.steps.filter((one) => one.from <= now).at(-1);
  if (step) {
    const outcome = call.trace.run.outcome;
    const over = now >= call.to;
    const state = call.saved ? "done" : call.steps.some((one) => one.state === "failed") ? "failed" : "blocked";
    boxes.tips = {
      state: over ? state : "working",
      words: over ? fewWords(call.saved ? outcome.status : (outcome.end_reason ?? outcome.status)) : play.calls.length > 1 ? `call ${count(calls.length)} of ${count(play.calls.length)}` : "writing tips",
      said: over ? (call.saved ? "Code saved the answer." : `Code did not save the answer: ${outcome.status}${outcome.end_reason ? `, ${outcome.end_reason}` : ""}.`) : "The hosted model is writing.",
      who: call.steps[0].who,
      whoFrom: call.steps[0].source,
      // An answer code refused earlier stays on the box once a later call is shown.
      count: blockedCount(calls.slice(0, -1).filter((one) => !one.saved).length, "refused"),
    };
  }
  return boxes;
}

// ---- Inside one box: its own steps, with their times. For level 2.
//
// It gives back [{ name, steps }]: one group of steps, or none for a box with no steps of its
// own in the data (the docs page and the two grades). The steps are the box's bars, with the
// same times: the ones that have started by `now`. A step is
// { name, code, who, from, to, state, says, open, source }.
export function stepsInside(play, boxId, reached, now) {
  const lit = play.beats.slice(0, reached);
  const started = (record) => lit.some((beat) => (beat.run ?? beat.call) === record && beat.box === boxId);
  const steps = stepsOf(play, boxId)
    .filter((step) => started(step.record) && step.from <= now)
    .map(({ record, ended, ...step }) => ({ ...step, state: now < step.to ? "working" : ended }));
  if (!steps.length) return [];
  const run = [play.first, play.again].find((one) => one.box === boxId);
  return [{ name: run ? `Run ${run.id}` : null, steps }];
}

// ---- Are the two runs one sitting on one page? Mostly not.
// It gives back { versions, gap }: the two versions of the page where the runs read different
// ones, and the seconds between the runs' recorded starts where that is an hour or more.
// Each is null where it is not the case.
export function apart(play) {
  const [before, after] = [play.first.trace.run.page.version, play.again.trace.run.page.version];
  // Above zero where the run with tips started after the draft run.
  const gap = play.again.from - play.first.from;
  return { versions: before === after ? null : [before, after], gap: Math.abs(gap) >= AN_HOUR ? gap : null };
}
