// The spec-rl chain, read from one page's recorded runs (task 010, made strict in task 011,
// and turned into a story about memory in task 014c).
//
// The spec-rl page plays a docs page on one fixed chain of six boxes:
//   Docs page -> Tips in memory? -> Local model writes -> Code grades -> Sonnet writes tips -> Tips saved
// Under the chain sits the memory: the tips saved for this page, and nothing more.
//
// A page plays twice on that chain, and a quiet third way stays reachable. Each is a "change":
//   first   the first change. The memory is empty: the recorded draft run, with no tips, and the
//           recorded calls of the notes writer that wrote the tips. The memory fills at the end
//   next    the next change. The memory has tips: one recorded run with the tips in its prompt,
//           on the page after my edit. The notes writer is not called, so its box stays unlit
//   alone   the same change with no memory: the recorded run on the same page with no tips
//
// This file reads the recorded runs and works out what the chain, the memory, the time chart
// and an opened box show. It draws nothing, like loop-chain.js does for the harness, so every
// function here can be read and checked without a browser.
//
//   loadPlay(page, repeat, change)  fetch the runs of one change of one page: a "play"
//   barsOf(play)                    the bars of the time chart: one per recorded step
//   silentRows(play)                the rows with no bar, and what each says
//   chainAt(play, reached, now)     what each box shows at one moment, and who did it
//   memoryAt(play, reached)         what the memory shows at one moment
//   stepsInside(play, box, ...)     a box's own steps, for level 2: the same steps as its bars
//   apart(play)                     does this run differ from the draft run in the page's
//                                   version, or by hours?
//   tipsIn(page)                    how many findings and tips the saved text holds
//
// The rule (task 011): every light, bar and symbol is one recorded event, on the box it
// belongs to, at its recorded time. Which record stands behind each box, from
// data/spec-rl/notes_pages.json and the trace files it names:
//   Docs page             the input. It lights from the run's own record of the page it was
//                         given (`run.page`). The data holds no time for the page itself
//   Tips in memory?       whether the run was given tips: the run's own `run.notes`. It is empty
//                         on the draft run ("none") and names the tips on a run with tips
//                         ("found"). The data holds no time for the look-up
//   Local model writes    the run itself, one bar per step. A page fetch is one of those
//                         steps: it shows inside this box, and never on Docs page
//   Code grades           that run's grade (`run.grades`). The data keeps the grade and no time
//                         for the grading
//   Sonnet writes tips    `tips_traces`: every call of the notes writer for this page, one bar
//                         per call. A call whose answer code refused is there too. No call was
//                         made about a run of the next change, so there the box never lights
//   Tips saved            the saved tips: the page's own `tips` in notes_pages.json, and the
//                         call whose outcome says "saved". The data holds no time for the saving
//   the memory            empty while the run on the chain was given no tips and nothing is
//                         saved yet. It holds tips once Tips saved is lit, and from the start
//                         of a run whose record says it was given tips
//
// Who did a step is read from the step's own record: a step of the kind "llm_call" is the
// model, every other step is plain code. A grade, the look-up and the saving are code's. The
// docs page is a vendor's, so it is the outside world's.
//
// A step's state is the record's too, from its `outcome`: "ok", "saved" or "sent" is done,
// "error" is failed, and any other outcome ("rejected", "problems", "refused", a security
// event) is a thing code stopped on purpose: blocked.
//
// Where each time comes from: each step's `started_at` and `ms`, in the run's trace file. The
// clock starts at 0 when the run on the chain starts. The notes writer was called hours after
// the draft run, and the time chart shortens that gap itself.

import { count, countOf, getJson } from "./dom.js";
import { fewWords } from "./loop-chain.js";

// ---- The boxes, in the chain's order.
//   belongs   where the box belongs: the outside world or the system. It gives the box its shape
//   icon      the one icon of the part, for the head of the opened box
// Who does a box is not written here. It is read from the record that lit it (chainAt).
export const BOXES = [
  { id: "docs", name: "Docs page", belongs: "world", icon: "file-text" },
  { id: "memory", name: "Tips in memory?", belongs: "system", icon: "search" },
  { id: "write", name: "Local model writes", belongs: "system", icon: "cpu" },
  { id: "grade", name: "Code grades", belongs: "system", icon: "list-checks" },
  { id: "tips", name: "Sonnet writes tips", belongs: "system", icon: "file-pen-line" },
  { id: "saved", name: "Tips saved", belongs: "system", icon: "file-check" },
];

// The three changes a page can play, in their order. The third is the quiet one.
export const CHANGES = ["first", "next", "alone"];

// What a row of the time chart says when it has no bar.
export const NO_TIME = "no time recorded";
export const NOT_CALLED = "not called in this change";
export const NOTHING_SAVED = "nothing saved in this change";
// What the two last boxes say once a run that needed no call has been graded.
//   not needed   the run had the tips and passed, and no call was made after it
//   not called   the run had the tips and did not pass, and no call was made after it
//   not part     the run with no memory. On five pages it was made before the notes writer's
//                call about the draft, so "not called" would not be true of it
export const NOT_NEEDED = "not needed this time";
export const NO_CALL = "not called";
export const NO_PART = "not part of this run";
// The outcomes of a step that went well, as the run log writes them.
const WENT_WELL = ["ok", "saved", "sent"];
// Two runs made at least this many seconds apart were "made hours apart".
const AN_HOUR = 3600;
// The file with the 18 pages, as a source says it.
const PAGES_FILE = "data/spec-rl/notes_pages.json";

// A trace's file under data/, as openTrace takes it. getJson wants ".json" added.
export const traceFile = (id) => `spec-rl/traces/${id}`;
// Where a fact was read: the file, and the entry in it.
const sourceOf = (id, entry) => `data/${traceFile(id)}.json, ${entry}`;

// How many of a page's repeats passed each way: { runs, alone, tips }.
export function passes(page) {
  const passed = (field) => page.repeats.filter((one) => one[field]).length;
  return { runs: page.repeats.length, alone: passed("passed_without_notes"), tips: passed("passed_with_tips") };
}

// How many findings and tips a page's saved text holds: { findings, tips }. The text is plain:
// a line that ends in a colon starts a part ("Findings:", "Tips:"), a line that starts with
// "- " is one item of it.
export function tipsIn(page) {
  const counts = { findings: 0, tips: 0 };
  let part = "tips";
  for (const raw of String(page.tips ?? "").split("\n")) {
    const line = raw.trim();
    if (line.endsWith(":") && !line.startsWith("- ")) part = /^findings/i.test(line) ? "findings" : "tips";
    else if (line.startsWith("- ")) counts[part] += 1;
  }
  return counts;
}

// A trace is loaded once and kept: the draft run is read for every change of its page.
const loaded = new Map();
const traceOf = (id) => {
  if (!loaded.has(id)) loaded.set(id, getJson(`${traceFile(id)}.json`));
  return loaded.get(id);
};

// ---- Load the runs of one change of one page.
//
// It gives back a "play":
//   page, repeat     the page's entry in notes_pages.json, and the chosen one of its repeats
//   change           "first", "next" or "alone"
//   run              the run of the local model on the chain: { id, trace, from, to, steps,
//                    grade, ok, tips }. Times are seconds since that run started. `to` is where
//                    its last step ends. `tips` is the record's own word for the tips in its
//                    prompt (`run.notes`), or null
//   calls            the notes writer's calls on the chain, in time order: { id, trace, from,
//                    to, steps, saved }. Only the first change has any
//   writers          every call of the notes writer for this page, whatever the change
//   draft            the draft run's trace: the run of the first change. Every change keeps
//                    it, for the line that says how far apart the runs were made
//   beats            the story, one piece at a time: { kind, box, from, to }. The player shows
//                    each beat for a few seconds, whatever its real length
//   end              the time of the last thing recorded
// A step is the record's own step with: place (its place in the file), from, to, who, state
// (how it ended), source (the file and the entry).
export async function loadPlay(page, repeatNumber, change = "first") {
  const repeat = page.repeats.find((one) => one.repeat === Number(repeatNumber)) ?? page.repeats[0];
  const way = CHANGES.includes(change) ? change : "first";
  const runId = { first: page.draft_trace, next: repeat.trace_with_tips, alone: repeat.trace_without_notes }[way];
  const [draft, ran, ...written] = await Promise.all([page.draft_trace, runId, ...page.tips_traces].map(traceOf));
  const start = Date.parse(ran.run.started_at);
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
  const run = { ...recordOf(ran), grade: ran.run.grades?.at(-1) ?? null, ok: ran.run.outcome.status === "done", tips: ran.run.notes ?? null };
  const writers = written.map((trace) => ({ ...recordOf(trace), saved: trace.run.outcome.status === "saved" })).sort((one, other) => one.from - other.from);
  const calls = way === "first" ? writers : [];

  // The beats, in the chain's order. A record with no step, or a run with no grade, has no
  // beat: there is no event to light its box from. The page, the look-up and the saving have
  // no time of their own in the data, so their beats have no length.
  const beats = [
    { kind: "docs", box: "docs", from: run.from, to: run.from },
    { kind: "memory", box: "memory", from: run.from, to: run.from },
  ];
  if (run.steps.length) beats.push({ kind: "write", box: "write", run, from: run.steps[0].from, to: run.to });
  if (run.grade) beats.push({ kind: "grade", box: "grade", run, from: run.to, to: run.to });
  calls.filter((call) => call.steps.length).forEach((call, index) => beats.push({ kind: index ? "tips-more" : "tips", box: "tips", call, from: call.steps[0].from, to: call.to }));
  const saving = calls.find((call) => call.saved) ?? null;
  if (saving && page.tips) beats.push({ kind: "saved", box: "saved", call: saving, from: saving.to, to: saving.to });

  return { page, repeat, change: way, run, calls, writers, draft, beats, end: Math.max(run.to, ...calls.map((call) => call.to)) };
}

// ---- The steps of a box, as level 2 and the time chart both show them.
//
// A step here is { name, code, who, from, to, ended, says, open, source }:
//   name     what the step is, in plain words
//   code     the step's own name in the run log, or null for a model call
//   ended    the state it ended in: done, failed or blocked
//   says     its result in a few words
//   open     where its record opens: { trace, place, title }
// Only the run and the notes writer's calls have steps in the data.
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
  if (boxId === "write") return play.run.steps.map((step) => ({ record: play.run, ...runStep(play.run, step) }));
  if (boxId === "tips") return play.calls.flatMap((call) => call.steps.map((step) => ({ record: call, ...callStep(call, step) })));
  return [];
}

// ---- The bars of the time chart: one per recorded step, on the row of the step's box.
// A bar is { row, from, to, state, says, moment, who, source }. A step with no length in the
// records (`ms` 0) is a moment. Only the run and the notes writer's calls have bars.
export function barsOf(play) {
  return BOXES.flatMap((box) => stepsOf(play, box.id).map((step) => ({ row: box.id, from: step.from, to: step.to, state: step.ended, says: `${step.name}: ${step.says}.`, moment: step.to <= step.from, who: step.who, source: step.source }))).sort((one, other) => one.from - other.from);
}

// The rows with no bar, and what each says: { box id: words }. A box the data holds no time
// for says so. The two last boxes say that nothing was called or saved in a change that has
// no call of the notes writer.
export function silentRows(play) {
  const unlit = { tips: play.change === "alone" ? NO_PART : NOT_CALLED, saved: play.change === "alone" ? NO_PART : NOTHING_SAVED };
  const words = (id) => (play.calls.length ? NO_TIME : (unlit[id] ?? NO_TIME));
  return Object.fromEntries(BOXES.filter((box) => !stepsOf(play, box.id).length).map((box) => [box.id, words(box.id)]));
}

// ---- What each box shows at one moment.
//
// `reached` is how many beats have started, `now` the recording's clock. It gives back
// { id: { state, words, said, who, whoFrom, count } } for every box:
//   state     one of the six states of chain.js. A box is lit only once its own beat has started
//   words     one result, five words or fewer
//   said      one full sentence
//   who       who did it, read from the record: "model", "code" or "world". A box that is
//             not lit has none
//   whoFrom   the file and the entry `who`, or the box's light, was read from
//   count     a second small fact on the box, { state, words }: how many answers of the notes
//             writer code refused
//   inside    a second small fact that is said only inside the opened box, { state, words }:
//             how many times code sent a run's spec back. It is by design and on almost every
//             run, so it is not on the box itself (task 012)
// In a change with no call of the notes writer, the two last boxes never light. Once the run
// has been graded they say why in a few words, and stay unlit.
export function chainAt(play, reached, now) {
  const boxes = Object.fromEntries(BOXES.map((box) => [box.id, { state: "none", words: "", said: null, who: null, whoFrom: null, count: null }]));
  const lit = play.beats.slice(0, reached);
  const has = (kind) => lit.some((beat) => beat.kind === kind);
  const blockedCount = (number, word) => (number ? { state: "blocked", words: `${count(number)} ${word}` } : null);
  const sentBack = (number) => (number ? { state: "blocked", words: `sent back ${countOf(number, "time")}` } : null);
  const { run } = play;
  const data = run.trace.run;

  // The docs page: lit by the run's own record of the page it was given.
  if (has("docs")) boxes.docs = { state: "done", words: `version ${count(data.page.version)}`, said: `Run ${run.id} was given version ${count(data.page.version)} of this page.`, who: data.page.vendor ? "world" : null, whoFrom: sourceOf(run.id, "run.page.vendor"), count: null };

  // Tips in memory? The run's own record says whether tips were put in its prompt.
  if (has("memory")) boxes.memory = { state: "done", words: run.tips ? "found" : "none", said: run.tips ? `Run ${run.id} was given the saved tips: its record says "${run.tips}".` : `Run ${run.id} was given no tips: its record names none.`, who: "code", whoFrom: sourceOf(run.id, "run.notes"), count: null };

  // The run's box. Its words follow the newest step that has started. Who did it is the step
  // that lit the box, the run's first: the same rule as on the harness page (loop-chain.js).
  const step = run.steps.filter((one) => one.from <= now).at(-1);
  if (step && has("write")) {
    const over = now >= run.to;
    boxes.write = {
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
  if (grade && has("grade")) {
    const differ = grade.mistakes.length ? countOf(grade.mistakes.length, "fact differs", "facts differ") : "did not pass";
    boxes.grade = { state: grade.passed ? "done" : "failed", words: grade.passed ? "passed" : differ, said: grade.passed ? `Run ${run.id} passed: every graded fact matches the answer key.` : `Run ${run.id} did not pass${grade.mistakes.length ? `: ${differ} from the answer key` : ""}.`, who: "code", whoFrom: sourceOf(run.id, "run.grades"), count: null };
  }

  // The notes writer: the newest call whose beat has started.
  const calls = lit.filter((beat) => beat.box === "tips").map((beat) => beat.call);
  const call = calls.at(-1);
  const callStepNow = call?.steps.filter((one) => one.from <= now).at(-1);
  if (callStepNow) {
    const outcome = call.trace.run.outcome;
    const over = now >= call.to;
    const state = call.saved ? "done" : call.steps.some((one) => one.state === "failed") ? "failed" : "blocked";
    boxes.tips = {
      state: over ? state : "working",
      words: over ? fewWords(call.saved ? "tips written" : (outcome.end_reason ?? outcome.status)) : play.calls.length > 1 ? `call ${count(calls.length)} of ${count(play.calls.length)}` : "writing tips",
      said: over ? (call.saved ? "The hosted model wrote tips, and code let the answer through." : `Code did not save the answer: ${outcome.status}${outcome.end_reason ? `, ${outcome.end_reason}` : ""}.`) : "The hosted model is writing.",
      who: call.steps[0].who,
      whoFrom: call.steps[0].source,
      // An answer code refused earlier stays on the box once a later call is shown.
      count: blockedCount(calls.slice(0, -1).filter((one) => !one.saved).length, "refused"),
    };
  }

  // Tips saved: the saved text of this page, and the call whose outcome says "saved".
  const saving = lit.find((beat) => beat.kind === "saved")?.call;
  if (saving) {
    const held = tipsIn(play.page);
    boxes.saved = { state: "done", words: countOf(held.tips, "tip"), said: `Code saved the answer of call ${saving.id}: ${countOf(held.findings, "finding")} and ${countOf(held.tips, "tip")} for this page.`, who: "code", whoFrom: `${PAGES_FILE}, "tips" of ${play.page.page}`, count: null };
  }

  // A change with no call of the notes writer: once the run is graded, the two last boxes say
  // in a few words why they stay unlit. No call is recorded about such a run.
  if (!play.calls.length && has("grade")) {
    const words = play.change === "alone" ? NO_PART : grade?.passed ? NOT_NEEDED : NO_CALL;
    const said = play.change === "alone" ? `The notes writer's calls were about the draft run, not about run ${run.id}.` : grade?.passed ? `Run ${run.id} passed with the tips from memory, and no call of the notes writer is recorded after it.` : `No call of the notes writer is recorded after run ${run.id}.`;
    boxes.tips = { ...boxes.tips, words, said };
    boxes.saved = { ...boxes.saved, words, said: play.change === "alone" ? `Nothing was saved from run ${run.id}.` : `Nothing was saved after run ${run.id}.` };
  }
  return boxes;
}

// ---- What the memory shows at one moment: the tips saved for this page, and nothing more.
//
// It gives back { state, holds, used, words, said, from }:
//   holds   true once tips are in it, as far as this change's records say
//   used    "read" while and after the look-up found tips, "written" once Tips saved is lit,
//           or null. The panel lights the line to the box that used it
//   state   a state of chain.js: "none" while it is empty or not used, "done" while it holds tips
//   words   a few words for the panel
//   said    one full sentence
//   from    the file and the entry this was read from
export function memoryAt(play, reached) {
  const lit = play.beats.slice(0, reached);
  const has = (kind) => lit.some((beat) => beat.kind === kind);
  const held = tipsIn(play.page);
  const holding = `${countOf(held.tips, "tip")} and ${countOf(held.findings, "finding")}`;
  const { run } = play;
  if (play.change === "alone") return { state: "none", holds: false, used: null, words: "not given to this run", said: `Run ${run.id} was given no tips: this is the same change with no memory.`, from: sourceOf(run.id, "run.notes") };
  if (play.change === "next") {
    const found = Boolean(run.tips);
    return { state: found ? "done" : "none", holds: found, used: found && has("memory") ? "read" : null, words: found ? `holds ${holding}` : "empty", said: found ? `The tips saved for this page were in the prompt of run ${run.id}.` : `Run ${run.id} was given no tips.`, from: sourceOf(run.id, "run.notes") };
  }
  const saving = lit.find((beat) => beat.kind === "saved")?.call;
  if (saving) return { state: "done", holds: true, used: "written", words: `holds ${holding}`, said: `Call ${saving.id} wrote them, and code saved them for this page.`, from: `${PAGES_FILE}, "tips" of ${play.page.page}` };
  return { state: "none", holds: false, used: null, words: "empty", said: `Run ${run.id} was given no tips, and none were written for this page yet.`, from: sourceOf(run.id, "run.notes") };
}

// ---- Inside one box: its own steps, with their times. For level 2.
//
// It gives back [{ name, steps }]: one group of steps, or none for a box with no steps of its
// own in the data. The steps are the box's bars, with the same times: the ones that have
// started by `now`. A step is { name, code, who, from, to, state, says, open, source }.
export function stepsInside(play, boxId, reached, now) {
  const lit = play.beats.slice(0, reached);
  const started = (record) => lit.some((beat) => (beat.run ?? beat.call) === record && beat.box === boxId);
  const steps = stepsOf(play, boxId)
    .filter((step) => started(step.record) && step.from <= now)
    .map(({ record, ended, ...step }) => ({ ...step, state: now < step.to ? "working" : ended }));
  if (!steps.length) return [];
  return [{ name: boxId === "write" ? `Run ${play.run.id}` : null, steps }];
}

// ---- Is the run on the chain one sitting with the draft run, on one page? Mostly not.
// It gives back { versions, gap }: the two versions of the page where the runs read different
// ones, and the seconds between the runs' recorded starts where that is an hour or more.
// Each is null where it is not the case, and both are null for the draft run itself.
export function apart(play) {
  const [before, after] = [play.draft.run.page.version, play.run.trace.run.page.version];
  // Above zero where the run on the chain started after the draft run.
  const gap = (Date.parse(play.run.trace.run.started_at) - Date.parse(play.draft.run.started_at)) / 1000;
  return { versions: before === after ? null : [before, after], gap: Math.abs(gap) >= AN_HOUR ? gap : null };
}
