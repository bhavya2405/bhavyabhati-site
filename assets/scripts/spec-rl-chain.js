// The spec-rl page "Watch one page": one chain of boxes, and 18 real docs pages that play on
// it (task 010, made strict in task 011: it shows only what the recording says). It is at
// projects/spec-rl/run/. The project's first page is its overview (spec-rl-overview.js),
// which holds the score, what I tried and the limits (task 012).
//
// It is built on the same backbone as the harness page (harness.js). Its rows, from top to
// bottom, always in this order:
//   the header         on every page of the site (header.js)
//   the title          and one sentence
//   the picker         the 18 pages: vendor, endpoint, and four pass marks each (#pages).
//                      It is also where the visitor is: the page on screen is marked, and a
//                      page already played carries the word "played". Under it, one small
//                      row says "Page 3 of 18", and holds the page's repeats
//   the band           what is happening now, in one plain sentence. Beside it the next
//                      step: one button that is always the next thing to do ("Play the next
//                      page"), one line that says what the press will do, and the Auto next
//                      switch (next-step.js). Under both, the replay's controls: Play or
//                      Pause and the four speeds. The same controls come in as a mini player
//                      under the header once the chain has left the window (player.js)
//   the chain          Docs page -> Local model writes -> Code grades -> Sonnet writes tips ->
//                      Local model again -> Code grades (chain.js, spec-rl-runs.js)
//   the time chart     one bar per recorded step, from the steps' own times (timechart.js).
//                      Under it, one line where the two runs are not one sitting on one page
//   the opened box     level 2: press a box and it opens here (level2.js). Its buttons open
//                      level 3: the trace viewer the site already has (trace-dialog.js)
//
// Picking a page plays three recorded runs of it. Which ones, and why those, is written at
// the top of spec-rl-runs.js.
//
// What plays when (task 014b, the same rules as "Watch it run"):
//   - A visitor who arrives with no page in the address sees the first page start at once.
//     With reduced motion it does not start by itself: the page is shown at its end.
//   - An address that names a page opens it selected and waiting. It does not start by itself.
//   - A visitor who only ever presses the next-step button plays all the pages in order.
//     Auto next does the same by itself, and stops at the end of the last page.
//
// Addresses:
//   ?page=<id>    that page is chosen, at rest         &repeat=2   its second run with tips
//   ?box=<id>     that box is open. The page is then shown as it ended, so the box has its
//                 result in it: docs, first, grade, tips, again, regrade
//   #pages                            scroll to the picker
//   #score #tried #limits             sent on to the overview, where those blocks are
//   #step-1 to #step-4                the old page's four steps: the box that took its place
//
// How the replay keeps time: a run took one to eight minutes, and the runs were made hours
// apart. So the page does not play at real speed. The story is cut into "beats" (a run, its
// grade, a call of the notes writer), and each beat is on the screen for the same few
// seconds. The speed a visitor picks makes every beat shorter or longer. How long a light
// stays on the screen is not a measurement: the real times are on the time chart.
//
// Front-end ideas used here, in plain words:
// - `requestAnimationFrame(step)` asks the browser to call `step` before it next draws the
//   screen, about 60 times a second. The replay uses it as its clock.
// - `URLSearchParams` reads the part of the address after the question mark (?page=...).
// - `history.replaceState(null, "", address)` changes the address without loading anything.
// - `aria-pressed` on a button says "this one is chosen", `aria-expanded` says "the thing I
//   open is open now". The stylesheet reads the same attributes.
// - `aria-live` marks a line that a screen reader reads out when its text changes.
// - A MutationObserver calls a function when an element changes. It is used to wait until
//   the trace viewer has drawn itself.

import { STATES, drawChain, legendButton, stateMark } from "./chain.js";
import { count, countOf, dollars, el, getJson, markReady, seconds, showProblem } from "./dom.js";
import { icon } from "./icons.js";
import { drawLevel2 } from "./level2.js";
import { makeNextStep } from "./next-step.js";
import { makePlayer } from "./player.js";
import { BOXES, apart, barsOf, chainAt, loadPlay, passes, silentRows, stepsInside, traceFile } from "./spec-rl-runs.js";
import { editWords, openAbout, openFields, openPage, openRuns, openTips, pageName, readNote } from "./spec-rl-sheets.js";
import { plainTerms } from "./terms.js";
import { drawTimeChart } from "./timechart.js";
import { openTrace } from "./trace-dialog.js";

// How long one beat of the story stays on the screen at speed 1, in milliseconds. A grade has
// no length in the data: it is shown for a shorter moment.
const BEAT_MS = 2600;
const GRADE_MS = 2000;
// A beat plays its steps in this share of its screen time. For the rest it shows how it
// ended, so a refused answer is seen before the next call lights the box again.
const WORK_SHARE = 0.75;
// The speed a page starts at. The visitor's own choice stays (player.js).
const USUAL_SPEED = 1;
// The most screen time one tick may add. A browser tab in the background gets no ticks.
// Without this, coming back to the tab would play everything missed in one jump.
const LONGEST_TICK_MS = 100;
// The opened box and the mini player are brought up to date this often while a page plays, in milliseconds.
const LEVEL_EVERY_MS = 160;
// The recording's clock before the visitor has pressed anything. The first run starts at 0.
const BEFORE = -1;
// The project's overview, one folder up, and the three blocks that stand on it since task 012.
const OVERVIEW = "../";
const ON_OVERVIEW = ["score", "tried", "limits"];
// The old page's four steps, and the box that took the place of each.
const STEP_BOXES = ["first", "grade", "tips", "again"];

const WORDS = {
  pages: (pages) => `${count(pages)} real docs pages. Press one to play its runs.`,
  // `each` is how many repeats every page has, or null where the pages differ in that.
  marks: (each) => (each ? `Each page has ${count(each * WAYS.length)} graded runs on my edited copy: ${count(each)} without tips, ${count(each)} with tips.` : "Each page has graded runs on my edited copy, without tips and with tips."),
  noTips: "no tips",
  tips: "tips",
  own: "Which run with tips plays",
  repeat: (number) => `Repeat ${count(number)}`,
  line: "What is happening now",
  chain: "One page, box by box",
  chart: "How long each box took",
  box: "Level 2: inside one box",
  notReached: "Not reached yet. Press Play, and this box fills in.",
  noSteps: "The data keeps no step and no time for this box. Its evidence is below.",
  whoFrom: "who did it is read from",
  file: "the file",
  task: "the task",
  loading: "Loading the runs.",
  recording: "Recording",
  real: "real model",
  about: "Which runs are these?",
  what: "What spec-rl is",
  play: "Play this page",
  again: "Play it again",
  status: { loading: "Loading", before: "Ready to play", playing: "Playing, not at real speed", paused: "Paused", ended: "Ended" },
  score: (pages) => `The score on all ${count(pages)} pages`,
  next: "Play the next page",
  first: "Back to the first page",
  // Where the visitor is, in the small row under the picker.
  where: (place, all, played) => `Page ${count(place)} of ${count(all)}. ${count(played)} played so far.`,
  played: "played",
  playedTip: "You have played this page to its end",
  // The two halves of the line beside the next-step button (next-step.js): what is happening
  // now, and what a press will do.
  step: {
    loading: "The runs are loading.",
    ready: (name) => `${name} is selected and has not started.`,
    starts: "The button plays its recorded runs, one after the other.",
    playing: "The recorded runs are playing, not at real speed. There is nothing to press until they end.",
    paused: "The replay is paused.",
    ended: (place, all) => `Page ${count(place)} of ${count(all)} has ended.`,
    shown: (place, all) => `This is page ${count(place)} of ${count(all)}, shown at its end.`,
    runs: (name) => `The button plays the next page, ${name}.`,
    last: "It was the last page. The button goes back to the first one.",
  },
  passed: "passed",
  notPassed: "did not pass",
};

// The two ways a page was run, as its repeats name them: without tips, and with tips.
const WAYS = ["passed_without_notes", "passed_with_tips"];

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const main = document.querySelector("main.spec-rl");
const ofRuns = (passed, runs) => `${count(passed)} of ${count(runs)}`;

// One row of evidence: a small label, then its value. `code` is for a value that is code, an
// id, a file name or a field name: it is set in the mono face.
const fact = (label, value, mono = false) => ({ label, value: value === null || value === undefined ? "" : String(value), mono });
const code = (label, value) => fact(label, value, true);
// A value out of a record, where the record can also hold nothing. A bare word of a spec is code.
const recorded = (label, value) => (value === null || value === undefined ? fact(label, "nothing") : fact(label, value, !/\s/.test(String(value))));

// A pass mark: the same check and cross as the chain's "done" and "failed".
const passMark = (passed) => el("span", { class: "pass-mark", "data-state": passed ? "done" : "failed" }, icon(STATES[passed ? "done" : "failed"].mark));

// The four pass marks of a page: its runs without tips on one row, with tips on the next.
function marksOf(page) {
  const { runs, alone, tips } = passes(page);
  const row = (label, field) => el("span", { class: "marks-row" }, el("span", { class: "marks-label", text: label }), page.repeats.map((one) => passMark(one[field])));
  return el("span", { class: "marks" }, el("span", { class: "sr-only", text: ` Without tips ${ofRuns(alone, runs)} runs passed, with tips ${ofRuns(tips, runs)}.` }), el("span", { class: "marks-rows", "aria-hidden": "true" }, row(WORDS.noTips, "passed_without_notes"), row(WORDS.tips, "passed_with_tips")));
}

// Call `then` once the trace viewer has drawn itself. trace-dialog.js marks the dialog then.
function whenDrawn(dialog, then) {
  if (dialog.dataset.drawn === "true") return then();
  const watcher = new MutationObserver(() => {
    if (dialog.dataset.drawn !== "true") return;
    watcher.disconnect();
    then();
  });
  watcher.observe(dialog, { attributes: true, attributeFilter: ["data-drawn"] });
}

async function draw() {
  const names = ["notes_pages", "project", "notes_results", "models", "fresh_runs"];
  const [pagesFile, project, results, models, fresh] = await Promise.all(names.map((name) => getJson(`spec-rl/${name}.json`)));
  const pages = pagesFile.pages;
  // The model under test, as project.json names it: the one whose role says so.
  const local = project.models.find((model) => /student|under test/i.test(model.role)) ?? project.models[0];

  // ---- The frame: every row of the page, built once. A picked page only fills them.

  // What spec-rl is, one press away from the title.
  const what = el("button", { type: "button", class: "chain-about spec-rl-what", "aria-haspopup": "dialog" }, icon("info"), el("span", { text: WORDS.what }));
  what.addEventListener("click", () => openAbout(what, { project, fresh }));
  main.querySelector(".harness-head").append(el("p", { class: "spec-rl-more" }, what));

  // The picker: one button per page. A docs page is a thing of the outside world, so it has the cut corner.
  const picks = pages.map((page) => {
    const button = el(
      "button",
      { type: "button", class: "page-pick", "aria-pressed": "false", "data-belongs": "world", "data-page": page.page, title: `${page.endpoint.method} ${page.endpoint.path}` },
      el("strong", { text: page.vendor }),
      el("span", { class: "page-pick-endpoint" }, el("span", { class: "page-pick-method", text: page.endpoint.method }), ` ${page.endpoint.name}`),
      marksOf(page),
      // Shown once the page has been played to its end (`showWhere`).
      el("span", { class: "page-pick-played", "data-tip": WORDS.playedTip, hidden: true }, icon("eye"), el("span", { class: "sr-only", text: `, ${WORDS.played}` })),
    );
    button.addEventListener("click", () => choose(page.page, { autoplay: true, byPress: true }));
    return button;
  });
  // How many repeats each page has, where every page has as many.
  const repeatsEach = pages.every((one) => one.repeats.length === pages[0].repeats.length) ? pages[0].repeats.length : null;
  const ownLabel = el("span", { class: "scenario-own-label", text: WORDS.own });
  const own = el("div", { class: "scenario-own", role: "group", "aria-label": WORDS.own }, ownLabel);
  // Where the visitor is: "Page 3 of 18", and how many pages have been played so far.
  const where = el("span", { class: "pages-where" });
  const played = new Set(); // the ids of the pages played to their end since the page opened
  const pagesNav = el(
    "nav",
    { class: "pages", id: "pages", "aria-label": WORDS.pages(pages.length) },
    el("p", { class: "pages-key" }, el("strong", { text: WORDS.pages(pages.length) }), el("span", { text: WORDS.marks(repeatsEach) }), stateMark("done", WORDS.passed), stateMark("failed", WORDS.notPassed)),
    el("ol", {}, picks.map((button) => el("li", {}, button))),
    own,
  );

  // The band: the line, what is shown under it, the next step, and the replay's own controls.
  const line = el("p", { class: "now-line", "aria-live": "polite", tabindex: "-1" });
  const evidence = el("div", { class: "now-evidence" });
  const status = el("span", { class: "now-status" });
  const clock = el("span", { class: "now-clock" });
  const againButton = el("button", { type: "button", class: "quiet-button now-again", hidden: true }, icon("rotate-ccw"), el("span", { text: WORDS.again }));
  // The next step: one button that is always the next thing to do, the line that says what a
  // press will do, and the Auto next switch (next-step.js). `showNext` fills it.
  const next = makeNextStep({ speed: () => player.speed, onPause: () => toggle(), onAuto: () => showPlayer() });
  const nowRow = el("section", { class: "now", "aria-label": WORDS.line }, el("div", { class: "now-said" }, line, evidence), next.root);

  // The chain and its time chart. Pressing a box, its row or one of its bars opens the box.
  // A row's symbol is not fixed: it is set from the recording as the page plays (chart.setWho).
  const chain = drawChain({ name: WORDS.chain, boxes: BOXES, onPress: (id, button) => pressBox(id, button) });
  const chart = drawTimeChart({ name: WORDS.chart, rows: BOXES.map(({ id, name }) => ({ id, name })), onPress: (id, button) => pressBox(id, button) });
  const recordingLabel = el("p", { class: "chain-recording" });
  // One line under the chart, only where the two runs are not one sitting on one page.
  const apartNote = el("p", { class: "chart-note", hidden: true });
  const boxPanel = drawLevel2({ name: WORDS.box, onClose: () => pressBox(null) });
  const loop = el("section", { class: "loop", "aria-label": WORDS.chain }, el("div", { class: "loop-head" }, recordingLabel, legendButton()), chain.root, el("h2", { class: "sr-only", text: WORDS.chart }), chart.root, apartNote);

  // The replay's controls: Play or Pause and the four speeds, beside the line and once more in
  // the mini player, which comes in under the header when the chain has left the window.
  const player = makePlayer({ usual: USUAL_SPEED, onToggle: () => toggle(), watch: chain.root, top: nowRow, isActive: () => Boolean(play), lead: next.mini, alsoWhen: () => document.documentElement.dataset.turn === "true" && next.isOutOfSight() });
  nowRow.append(el("div", { class: "now-controls", role: "group", "aria-label": "The replay" }, status, clock, player.play, againButton, player.fast));

  main.append(pagesNav, nowRow, loop, boxPanel.root);
  document.body.append(player.mini);

  // Put new words on the line. They fade in, so the eye notices that the line changed.
  let said = null;
  function say(words) {
    if (said === words) return;
    said = words;
    line.textContent = plainTerms(words);
    if (!reducedMotion.matches) line.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 280, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
  }

  // ---- What plays: the chosen page, its loaded runs, and where the replay is.

  let page = pages[0];
  let repeat = 1;
  let play = null; // the loaded runs (spec-rl-runs.js, loadPlay)
  let turn = 0; // counts the picks, so a slow load of an old one is dropped
  let phase = "loading"; // loading, before, playing or ended
  let beat = -1; // the beat that plays now
  let held = 0; // how long that beat has been on the screen, in milliseconds
  let now = BEFORE; // the recording's clock, in seconds since the draft run started
  let running = false;
  let loopId = 0; // counts the clocks started, so an old one stops
  let pressedBox = null;
  let levelAt = 0;

  const reached = () => (phase === "ended" ? play.beats.length : phase === "playing" ? beat + 1 : 0);
  const setPhase = (to, word = to) => {
    phase = to;
    document.documentElement.dataset.phase = to;
    status.textContent = WORDS.status[word] ?? "";
  };
  const addressOf = () => `?page=${page.page}${repeat === page.repeats[0].repeat ? "" : `&repeat=${repeat}`}`;

  // ---- The sentences of the line, one per beat, and the one at the end.

  // A duration is never said here: only the time chart's numbers claim one.
  const gradeSays = (run) => (run.grade.passed ? "it passed, every fact matches the answer key" : `it did not pass, ${countOf(run.grade.mistakes.length, "fact differs", "facts differ")} from the answer key`);
  const wrote = (run) => `${countOf(run.steps.filter((step) => step.who === "model").length, "model call")} and ${countOf(run.steps.filter((step) => step.who !== "model").length, "step")} by code`;
  const tipsIn = (run) => Boolean(run.trace.run.notes);
  function lineOf(one) {
    const { first, again, calls } = play;
    const edited = again.trace.run.page.version !== first.trace.run.page.version;
    if (one.kind === "first") return `${local.name} writes the API spec of ${pageName(page)}${tipsIn(first) ? "" : " alone, with no tips"}: ${wrote(first)}.`;
    if (one.kind === "grade") return `Code grades the draft: ${gradeSays(first)}.`;
    if (one.kind === "tips") return `${seconds(one.from - first.to)} later ${one.call.trace.run.model} is given the draft's mistakes and writes tips.`;
    if (one.kind === "tips-more") {
      const refused = calls[calls.indexOf(one.call) - 1].trace.run.outcome;
      return `Code did not save that answer (${refused.end_reason ?? refused.status}), so ${one.call.trace.run.model} writes the tips again.`;
    }
    if (one.kind === "again") return `${local.name} writes the spec again${tipsIn(again) ? ", with the tips in its prompt" : ""}${edited ? ", on my edited copy of the page" : ""}: ${wrote(again)}.`;
    return `Code grades the second try: ${gradeSays(again)}.`;
  }
  // Where the two runs are not one sitting on one page, one line says so. Else there is none.
  function apartLine() {
    const { versions, gap } = apart(play);
    const [early, late] = [play.first.id, play.again.id];
    const when = gap ? `${seconds(Math.abs(gap))} ${gap > 0 ? "after" : "before"}` : null;
    if (versions && when) return `Run ${late} was made ${when} run ${early}, and it read version ${count(versions[1])} of the page, not version ${count(versions[0])}.`;
    if (versions) return `Run ${late} read version ${count(versions[1])} of the page, and run ${early} read version ${count(versions[0])}.`;
    if (when) return `Run ${late} was made ${when} run ${early}.`;
    return null;
  }
  // How the page did, over all its repeats: did tips pass more runs, as many, or fewer?
  function verdict() {
    const { runs, alone, tips } = passes(page);
    const counts = `${ofRuns(tips, runs)} runs passed with tips, ${ofRuns(alone, runs)} without`;
    const thisRun = play.again.grade?.passed ? "This run passed" : "This run did not pass";
    if (tips > alone) return { word: "better with tips", line: `${thisRun}. On this page ${counts}.` };
    if (tips < alone) return { word: "worse with tips", line: `${thisRun}. This page got worse with tips: ${counts}.` };
    return { word: "no better with tips", line: `${thisRun}. This page did not get better: ${counts}.` };
  }

  // ---- Level 2: the opened box.

  // The plain name of a rule set, from models.json ("the final real-page rules").
  const plainRules = (rules) => models.real_exam.map((row) => row.rules).find((one) => one.startsWith(`${rules}, `))?.split(", ").slice(1).join(", ");
  const usedAs = (trace) => trace.used_by?.find((use) => use.file === "notes_pages.json")?.as ?? "";

  // Level 3: the trace viewer, as it is. A step's record opens on that step.
  const showTrace = (id, title, opener, place = null) => {
    const sheet = openTrace(traceFile(id), { opener, title });
    if (place !== null) whenDrawn(sheet.dialog, () => sheet.dialog.querySelectorAll(".tree button.row")[place]?.click());
  };
  const traceDoor = (id, label, title) => ({ label, onPress: (button) => showTrace(id, title, button) });
  const runsDoor = { label: "Every run of this page", onPress: (button) => openRuns(button, { page, play, note: pagesFile.note }) };

  // What a run box shows as evidence: one idea per row. What the run came to is shown once
  // it has ended. Its length is not a row: the time chart's number is the only one.
  function runFacts(run) {
    const data = run.trace.run;
    const over = now >= run.to;
    return [
      code("the run's id", run.id),
      fact("made on", data.started_at.slice(0, 10)),
      fact("the data uses it as", usedAs(run.trace)),
      code("the model's id", data.model_id),
      code("the page it read", data.page.id),
      fact("the page's version", count(data.page.version)),
      fact("its rules", plainRules(data.rules)),
      code("the rule set", data.rules),
      fact("notes in its prompt", data.notes ?? "none"),
      ...(over ? [fact("model calls", count(data.steps)), fact("tokens in", count(data.input_tokens)), fact("tokens out", count(data.output_tokens)), fact("it cost", dollars(data.cost_usd)), fact("it ended", data.outcome.end_kind), fact("why", data.outcome.end_reason)] : []),
    ];
  }
  // What a grade box shows as evidence: the grade, and the first facts that differ.
  const MOST_MISTAKES = 3;
  function gradeFacts(run) {
    const grade = run.grade;
    if (!grade) return [];
    const more = grade.mistakes.length - MOST_MISTAKES;
    return [
      fact("passed", grade.passed ? "yes, every graded fact matches the key" : `no, ${countOf(grade.mistakes.length, "graded fact does", "graded facts do")} not match`),
      fact("F1 over the graded facts", grade.f1.toFixed(3)),
      fact("precision", grade.precision.toFixed(3)),
      fact("recall", grade.recall.toFixed(3)),
      code("the answer key", grade.key),
      ...grade.mistakes.slice(0, MOST_MISTAKES).flatMap((mistake) => [code(`${mistake.kind} fact`, mistake.fact), recorded("the key says", mistake.key), recorded("the spec says", mistake.spec)]),
      more > 0 ? fact("more facts that differ", `${count(more)}, in the run's trace`) : null,
    ];
  }
  // Who did a run's newest step, in words. `at` is the box as the chain shows it (chainAt).
  function runWho(run, at) {
    const step = run.steps.find((one) => one.source === at.whoFrom);
    if (!step) return null;
    const seen = run.steps.filter((one) => one.from <= step.from);
    const byModel = seen.filter((one) => one.who === "model").length;
    if (step.who === "model") return `The local model, ${local.name}, did step ${count(step.seq)}. It runs on ${local.runs_on}.`;
    return `Plain code did step ${count(step.seq)}. The local model did ${count(byModel)} of the ${countOf(seen.length, "step")} so far.`;
  }

  // What each box is, who does it, the tool behind it, its evidence, its task and its ways down.
  // `at` is the box as the chain shows it now.
  const ABOUT = {
    docs: () => ({
      is: "One real docs page of a company's API. The model has to turn it into an API spec.",
      whoWords: `A vendor, ${page.vendor}. The runs read my saved copy of its public page.`,
      tool: null,
      facts: [
        code("the endpoint", `${page.endpoint.method} ${page.endpoint.path}`),
        fact("my edit", `To stand in for a docs page that changes, ${editWords(page.edit)}`),
        code("the draft run read", play.first.trace.run.page.id),
        fact("its version", count(play.first.trace.run.page.version)),
        code("the run with tips read", play.again.trace.run.page.id),
        fact("its version", count(play.again.trace.run.page.version)),
        code(WORDS.file, "data/spec-rl/notes_pages.json"),
      ],
      task: page.task,
      notes: ["No text of the vendor's page is on this site. In a [[trace]], the fetched page is one line with its length and the vendor's address."],
      records: [{ label: "Show the page and my edit", onPress: (button) => openPage(button, { page, draft: play.first.trace, again: play.again.trace }) }, traceDoor(play.first.id, `Open run ${play.first.id}`, `${pageName(page)}: the draft`)],
    }),
    first: (at) => ({
      is: "The local model reads the docs page and writes its API spec, alone.",
      whoWords: runWho(play.first, at),
      tool: "the agent of my first project, with spec-rl's rules around it",
      facts: runFacts(play.first),
      task: play.first.trace.run.task,
      notes: ["A [[local-model|local model]] writes the [[spec|API spec]]. [[accepted|Accepted]] is how its run ends: code let the spec through. It is not the grade.", `This is the draft the tips were written about.${apart(play).versions ? " It ran before my last edit of the page." : ""}`],
      records: [traceDoor(play.first.id, "Open this run's trace", `${pageName(page)}: the draft`), runsDoor],
    }),
    grade: () => ({
      is: "Code compares the spec with the answer key, fact by fact. Every fact must match to pass.",
      whoWords: "Plain code. No model grades a model here.",
      tool: "spec-rl's grader: a comparison with an answer key",
      facts: gradeFacts(play.first),
      task: play.first.trace.run.task,
      notes: ["[[passed|Passed]] is all or nothing. [[f1|F1]] is the softer score beside it."],
      records: [{ label: "The draft's mistakes, field by field", onPress: (button) => openFields(button, { page, draft: play.first.trace }) }, traceDoor(play.first.id, "Open the graded run's trace", `${pageName(page)}: the draft`)],
    }),
    tips: (at) => {
      // The call the box shows now. Before the box is reached: the last one.
      const call = play.calls.find((one) => one.steps.some((step) => step.source === at.whoFrom)) ?? play.calls.at(-1);
      const writer = call.trace;
      const note = readNote(page.tips);
      const firstTip = (note.find((part) => /^tips/i.test(part.head)) ?? note.at(-1))?.items[0] ?? "";
      const runsOn = project.models.find((model) => writer.run.model.startsWith(model.name))?.runs_on;
      const over = now >= call.to;
      const cost = results.tips_cost;
      return {
        is: "A hosted model is given what differs between the draft and the approved spec. It writes tips for the next try.",
        whoWords: `A hosted model, ${writer.run.model}.${runsOn ? ` It runs on ${runsOn}.` : ""}`,
        tool: "the notes writer: a model call, and code that can refuse the answer",
        facts: [
          fact("written about", `run ${play.first.id}, the draft`),
          fact("fields of the draft that differ", count(page.draft_mistakes.length)),
          code("the model's id", writer.run.model_id),
          ...(over && call.saved ? [fact("it wrote", note.map((part) => `${count(part.items.length)} ${part.head.toLowerCase()}`).join(" and ")), fact("the first tip", firstTip)] : []),
          ...(over && !call.saved ? [fact("code's answer", writer.run.outcome.status), fact("why", writer.run.outcome.end_reason)] : []),
          ...(over ? [fact("tokens in", count(writer.run.input_tokens)), fact("tokens out", count(writer.run.output_tokens)), fact("this call cost", dollars(writer.run.cost_usd))] : []),
          ...(over ? [fact("calls for all the pages", count(cost.calls)), fact("answers saved, of those", count(cost.saved)), fact("all those calls cost", dollars(cost.usd)), fact("measured in", cost.task)] : []),
        ],
        task: writer.run.task,
        notes: ["The [[tips]] are a result. They went into the model's prompt at run time only and are never training data.", writer.run.rebuilt].filter(Boolean),
        records: [{ label: "Read all the tips", onPress: (button) => openTips(button, { page, writer: play.calls.at(-1).trace }) }, ...play.calls.map((one) => traceDoor(one.id, `Open call ${one.id}: ${one.trace.run.outcome.status}`, `${pageName(page)}: the notes writer`))],
      };
    },
    again: (at) => {
      // Is the time of this one run usual? The fresh runs ran every page once more, each way.
      const freshOf = (withTips) => fresh.summary.find((row) => row.model.startsWith(local.name) && Boolean(row.notes) === withTips);
      const [alone, tipped] = [freshOf(false), freshOf(true)];
      const usual = alone && tipped && now >= play.again.to ? [fact(`all ${count(alone.runs)} pages once more, no tips`, seconds(alone.seconds)), fact(`all ${count(tipped.runs)} pages once more, with tips`, seconds(tipped.seconds)), fact("those were run in", fresh.task)] : [];
      return {
        is: "The same local model writes the spec again. This time the tips are in its prompt.",
        whoWords: runWho(play.again, at),
        tool: "the agent of my first project, with spec-rl's rules around it",
        facts: [...runFacts(play.again), ...usual],
        task: play.again.trace.run.task,
        notes: [`This is [[repeat]] ${count(play.repeat.repeat)} of ${count(page.repeats.length)} with tips on this page. Each repeat can be picked above the line.`],
        records: [traceDoor(play.again.id, "Open this run's trace", `${pageName(page)}: with tips, repeat ${play.repeat.repeat}`), runsDoor],
      };
    },
    regrade: () => {
      const { runs, alone, tips } = passes(page);
      return {
        is: "Code grades the second try the same way: every fact must match the answer key.",
        whoWords: "Plain code. No model grades a model here.",
        tool: "spec-rl's grader: a comparison with an answer key",
        facts: [...gradeFacts(play.again), fact("this page, without tips", `${ofRuns(alone, runs)} runs passed`), fact("this page, with tips", `${ofRuns(tips, runs)} runs passed`)],
        task: play.repeat.task,
        notes: [verdict().line],
        records: [
          traceDoor(play.again.id, "Open the graded run's trace", `${pageName(page)}: with tips, repeat ${play.repeat.repeat}`),
          { label: "The draft's mistakes, before and after", onPress: (button) => openFields(button, { page, draft: play.first.trace, again: play.again.trace, repeat: play.repeat }) },
          traceDoor(play.repeat.trace_without_notes, `Open run ${play.repeat.trace_without_notes}, without tips`, `${pageName(page)}: without tips, repeat ${play.repeat.repeat}`),
          runsDoor,
        ],
      };
    },
  };

  // The opened box, as level2.js draws it. Its steps keep their recorded times: level2.js
  // starts the small time chart at the first of them itself.
  function thingOf(id) {
    const box = BOXES.find((one) => one.id === id);
    const at = chainAt(play, reached(), now)[id];
    const isReached = at.state !== "none";
    const about = ABOUT[id](at);
    const groups = stepsInside(play, id, reached(), now);
    // The evidence ends the same way on every box: where the symbol was read, and the task.
    const rows = [...about.facts, code(WORDS.whoFrom, at.whoFrom), fact(WORDS.task, about.task)].filter((row) => row && row.value);
    return {
      key: `${page.page}:${play.repeat.repeat}:${id}`,
      level: WORDS.box,
      name: box.name,
      icon: box.icon,
      belongs: box.belongs,
      who: at.who,
      whoWords: about.whoWords,
      tool: about.tool,
      is: about.is,
      state: at.state,
      words: at.words,
      // How often code sent a run's spec back is said here, inside the box, and not on the box.
      count: at.count ?? at.inside ?? null,
      said: at.said,
      groups,
      facts: isReached ? rows : [],
      notes: about.notes,
      empty: !isReached ? WORDS.notReached : groups.length ? null : WORDS.noSteps,
      records: isReached ? about.records : [],
      openStep: (open, button) => showTrace(open.trace, open.title, button, open.place),
    };
  }

  // Bring the opened box and the mini player up to date. While a page plays this is asked
  // on every tick, and done a few times a second.
  function showLevel(atOnce = false) {
    if (!play) return;
    const time = performance.now();
    if (!atOnce && time - levelAt < LEVEL_EVERY_MS) return;
    levelAt = time;
    showPlayer();
    if (pressedBox) boxPanel.show(thingOf(pressedBox), now);
  }

  // Pressing a box opens it under the time chart. Pressing it again, or "Back to the chain", closes it.
  function pressBox(id, opener = null) {
    const closing = pressedBox;
    pressedBox = id && id !== pressedBox ? id : null;
    chain.select(pressedBox);
    chart.select(pressedBox);
    if (!pressedBox) {
      boxPanel.show(null);
      return (opener ?? chain.button(closing))?.focus?.({ preventScroll: true });
    }
    showLevel(true);
    boxPanel.root.scrollIntoView({ block: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });
  }

  // ---- The replay.

  // How long a beat stays on the screen at speed 1, and how far the beat that plays now is.
  const screenTime = (one) => (one.to > one.from ? BEAT_MS : GRADE_MS);
  const beatShare = () => (phase === "playing" && play.beats[beat] ? Math.min(held / screenTime(play.beats[beat]), 1) : 0);

  // What the page shows at this moment: the chain, the time chart, the clock, the opened box.
  function show(atOnce = false) {
    const boxes = play ? chainAt(play, reached(), now) : {};
    chain.show(boxes);
    // A row of the chart carries the same symbol as its box: who did its newest step.
    chart.setWho(Object.fromEntries(Object.entries(boxes).map(([id, box]) => [id, box.who])));
    chart.show(now);
    const inside = (one) => now >= one.from && now < one.to;
    const run = play && [play.first, play.again].find(inside);
    const call = play && play.calls.find(inside);
    clock.textContent = phase !== "playing" ? "" : run ? `${seconds(now - run.from)} into run ${run.id}` : call ? `${seconds(now - call.from)} into call ${call.id}` : "";
    showLevel(atOnce);
  }

  // The Play or Pause button, the speeds and the mini player: what they show now.
  function showPlayer() {
    if (!play) return;
    const one = phase === "playing" ? play.beats[beat] : null;
    player.paint({
      // The one button says Pause while something moves by itself: the replay, or Auto next counting down.
      playing: (phase === "playing" && running) || (next.auto.counting && !next.auto.paused),
      step: one ? BOXES.find((box) => box.id === one.box).name : phase === "ended" ? `${pageName(page)}: ${verdict().word}` : pageName(page),
      share: phase === "ended" ? 1 : one ? (beat + beatShare()) / play.beats.length : 0,
      time: clock.textContent,
    });
  }

  // Under the line: the endpoint of the chosen page, and my one edit of it. At the end the
  // edit gives way to how the page did, with its marks.
  function showEvidence() {
    const endpoint = el("p", { class: "now-endpoint" }, el("strong", { text: page.endpoint.method }), ` ${page.endpoint.path}`);
    const edit = el("p", { class: "now-edit", text: `My edit of this page: ${editWords(page.edit)}` });
    const result = el("p", { class: "verdict" }, el("strong", { text: verdict().word }), marksOf(page));
    evidence.replaceChildren(phase === "ended" ? result : edit, endpoint);
  }

  // ---- The next step (next-step.js): what the one button says at this moment, and the line beside it.
  //   a page is selected, not started   "Play this page"
  //   it plays                          no button: "Playing", with Pause
  //   it has ended                      "Play the next page", with that page's name in small words
  //   the last page has ended           "Back to the first page". Auto next stops here
  // `shownAtEnd` is true when the page was put on the screen at its end, with nothing played.
  let shownAtEnd = false;
  function showNext() {
    const words = WORDS.step;
    const [place, all] = [pages.indexOf(page) + 1, pages.length];
    const after = pages[place % all];
    const isLast = place === all;
    const isTurn = phase === "before";
    document.documentElement.dataset.turn = String(isTurn);
    if (phase === "before") next.show({ label: WORDS.play, press: start, turn: true, what: words.ready(pageName(page)), does: words.starts });
    else if (phase === "playing") next.show({ label: null, playing: true, paused: !running, what: running ? words.playing : words.paused });
    else if (phase === "ended") {
      const score = { label: WORDS.score(all), href: `${OVERVIEW}#score` };
      const onward = () => choose(after.page, { autoplay: true, byPress: true });
      next.show({ label: isLast ? WORDS.first : WORDS.next, sub: pageName(after), press: onward, others: [score], what: shownAtEnd ? words.shown(place, all) : words.ended(place, all), does: isLast ? words.last : words.runs(pageName(after)), last: isLast });
    } else next.show({ label: null, what: words.loading });
    showPlayer();
    player.place();
  }

  // Where the visitor is: the small row under the picker, and the word "played" on a page seen to its end.
  function showWhere() {
    where.textContent = WORDS.where(pages.indexOf(page) + 1, pages.length, played.size);
    for (const pick of picks) pick.querySelector(".page-pick-played").hidden = !played.has(pick.dataset.page);
  }

  // At rest: nothing has played. The next-step button plays the page.
  function rest() {
    running = false;
    beat = -1;
    now = BEFORE;
    setPhase("before");
    againButton.hidden = true;
    say(`${pageName(page)}: ${countOf([play.first, play.again, ...play.calls].length, "recording")} of real models, ready to play.`);
    showEvidence();
    show(true);
    showNext();
  }

  function start() {
    if (!play) return;
    if (reducedMotion.matches || !play.beats.length) return finish(); // with reduced motion nothing plays: the end shows at once
    beat = 0;
    held = 0;
    now = play.beats[0].from;
    setPhase("playing");
    againButton.hidden = false;
    say(lineOf(play.beats[0]));
    showEvidence();
    resume();
    show(true);
    showNext();
  }

  // The replay's clock. Each tick moves the beat on. A beat that is over gives way to the next.
  function resume() {
    running = true;
    const mine = ++loopId;
    let last = null;
    const step = (timestamp) => {
      if (!running || mine !== loopId || phase !== "playing") return;
      const sinceLast = Math.min(timestamp - (last ?? timestamp), LONGEST_TICK_MS);
      last = timestamp;
      // The replay waits while a sheet is open over the page: a trace, the tips.
      if (!document.querySelector("dialog[open]")) held += sinceLast * player.speed;
      const one = play.beats[beat];
      const share = beatShare();
      // The beat's own steps play in the first part of its time. Then it shows how it ended.
      now = one.from + (one.to - one.from) * Math.min(share / WORK_SHARE, 1);
      if (share >= 1) {
        if (beat + 1 >= play.beats.length) return finish();
        beat += 1;
        held = 0;
        now = play.beats[beat].from;
        say(lineOf(play.beats[beat]));
        show(true);
      } else show();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // The end: every box shows how it ended, the line says how the page did, and the next-step
  // button leads on to the next page. `unplayed` is true when the page is only shown at its
  // end (an address that opens a box, or reduced motion when the page opens).
  function finish({ unplayed = false } = {}) {
    running = false;
    now = play.end;
    shownAtEnd = unplayed;
    setPhase("ended");
    againButton.hidden = false;
    say(verdict().line);
    if (!unplayed) played.add(page.page);
    showWhere();
    showEvidence();
    show(true);
    showNext();
  }

  // The Play or Pause button, beside the line or in the mini player. Before a page has
  // played, and after it has ended, it plays the page from its start.
  function toggle() {
    if (!play) return;
    // While Auto next counts down to its press, the button pauses that countdown.
    if (next.auto.counting) return next.togglePause();
    if (phase !== "playing") return start();
    if (running) running = false;
    else resume();
    status.textContent = WORDS.status[running ? "playing" : "paused"];
    showNext();
  }
  againButton.addEventListener("click", start);

  // ---- Picking a page.

  // Which runs these are, said plainly over the chain: their ids, their models, with or without tips.
  function showRecordingLabel() {
    const { first, again, calls } = play;
    const model = (name, id) => el("span", { class: "chain-model", "data-scripted": "false" }, el("span", { class: "chain-model-kind", text: WORDS.real }), " ", el("code", { text: name }), ` ${id}`);
    const about = el("button", { type: "button", class: "chain-about", "aria-haspopup": "dialog" }, icon("info"), el("span", { text: WORDS.about }));
    about.addEventListener("click", () => openRuns(about, { page, play, note: pagesFile.note }));
    recordingLabel.replaceChildren(
      el("span", { class: "chain-recording-word" }, icon("circle-play"), WORDS.recording),
      model(local.name, `run ${first.id}, no tips`),
      ...calls.map((call) => model(call.trace.run.model, `call ${call.id}`)),
      model(local.name, `run ${again.id}, with tips, repeat ${count(play.repeat.repeat)} of ${count(page.repeats.length)}`),
      about,
    );
  }

  // The small control under the picker: which of the page's runs with tips plays.
  function showRepeats() {
    const buttons = page.repeats.map((one) => {
      const pick = el("button", { type: "button", class: "quiet-button scenario-own-button repeat-pick", "aria-pressed": String(one.repeat === repeat) }, el("span", { text: WORDS.repeat(one.repeat) }), passMark(one.passed_with_tips), el("span", { class: "repeat-pick-word", text: one.passed_with_tips ? WORDS.passed : WORDS.notPassed }));
      pick.addEventListener("click", () => choose(page.page, { wanted: one.repeat, autoplay: true, byPress: true }));
      return pick;
    });
    own.replaceChildren(where, ownLabel, ...buttons);
  }

  // Choose a page, load its runs, and then: play it, show it as it ended, or leave it at rest.
  async function choose(id, { wanted = null, autoplay = false, ended = false, byPress = false } = {}) {
    const mine = ++turn;
    running = false;
    page = pages.find((one) => one.page === id) ?? pages[0];
    repeat = page.repeats.some((one) => one.repeat === Number(wanted)) ? Number(wanted) : page.repeats[0].repeat;
    play = null;
    beat = -1;
    now = BEFORE;
    picks.forEach((pick) => pick.setAttribute("aria-pressed", String(pick.dataset.page === page.page)));
    showRepeats();
    showWhere();
    shownAtEnd = false;
    document.title = `spec-rl: ${pageName(page)}`;
    if (byPress) history.replaceState(null, "", addressOf());
    setPhase("loading");
    say(WORDS.loading);
    showNext();
    evidence.replaceChildren();
    againButton.hidden = true;
    apartNote.hidden = true;
    chart.set([]);
    player.reset();
    show();
    // A press brings the line to the top of the window, so the chain under it is in view.
    if (byPress && loop.getBoundingClientRect().bottom > innerHeight) nowRow.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "auto" : "smooth" });

    main.setAttribute("aria-busy", "true");
    try {
      const loaded = await loadPlay(page, repeat);
      if (mine !== turn) return;
      play = loaded;
    } finally {
      if (mine === turn) main.removeAttribute("aria-busy");
    }
    // One bar per recorded step. A box the records hold no time for says so on its row.
    chart.set(barsOf(play), { silent: silentRows(play) });
    const apartWords = apartLine();
    apartNote.hidden = !apartWords;
    apartNote.textContent = apartWords ?? "";
    showRecordingLabel();
    if (ended) finish({ unplayed: true });
    else if (autoplay) start();
    else rest();
    if (byPress && !next.holdsFocus) line.focus({ preventScroll: true });
  }

  // ---- The start, and the addresses.

  // What the part of the address after "#" asks for: the picker, an old step, or one of the
  // three blocks that are on the overview since task 012 (#score, #tried, #limits).
  function route() {
    const hash = location.hash.slice(1);
    const step = Number(/^step-(\d+)$/.exec(hash)?.[1]);
    if (ON_OVERVIEW.includes(hash)) location.replace(`${OVERVIEW}#${hash}`);
    else if (hash === "pages") pagesNav.scrollIntoView({ block: "start" });
    else if (STEP_BOXES[step - 1] && play) {
      if (phase === "before") finish({ unplayed: true });
      if (pressedBox !== STEP_BOXES[step - 1]) pressBox(STEP_BOXES[step - 1]);
    }
  }

  const asked = new URLSearchParams(location.search);
  const oldStep = STEP_BOXES[Number(/^#step-(\d+)$/.exec(location.hash)?.[1]) - 1] ?? null;
  const askedBox = BOXES.some((box) => box.id === asked.get("box")) ? asked.get("box") : oldStep;
  // With no page in the address the first page starts at once. With reduced motion it does
  // not start by itself: it is shown at its end. A page the address names waits for its press.
  const named = asked.has("page");
  await choose(asked.get("page") ?? pages[0].page, { wanted: asked.get("repeat"), ended: Boolean(askedBox) || (!named && reducedMotion.matches), autoplay: !named && !askedBox });
  if (askedBox) pressBox(askedBox);
  route();
  window.addEventListener("hashchange", route);
}

draw().then(markReady, (error) => {
  showProblem(error);
  markReady();
});
