// The page "Watch it run": one chain of boxes, the base run that plays on it by itself, and
// the five scenarios that follow (task 010, task 011, task 014b). It is at
// projects/agent-ops-harness/run/. The project's first page is its overview
// (harness-overview.js), which holds the six numbers and their limits (task 012).
//
// Until task 010 this was a tour of six stops, each on its own screen. Now it is one page,
// and nothing on it moves. Its rows, from top to bottom, always in this order:
//   the header          on every page of the site (header.js)
//   the title           and one sentence
//   the path            where the visitor is: the base run, then scenarios 1 to 5. The one on
//                       screen is marked, the ones already seen carry a tick, and a press
//                       jumps to any of them
//   the band            what is happening now, in one plain sentence. Beside it the next
//                       step: one button that is always the next thing to do, the words
//                       "Your turn" when the recording waits, one line that says what the
//                       press will do, and the Auto next switch (next-step.js)
//   a scenario's own    a scenario with a choice inside it (which failure, which attack page)
//   controls            has that choice as a small control in a row under the band. The row
//                       is not there where a scenario has none, so the band above it, and
//                       the next-step button in it, never change their place
//   the chain           the heal loop, box by box: the harness's own picture of itself
//                       (chain.js, loop-chain.js). In its corner, one small Legend button
//   the time chart      one bar per recorded step of each box (timechart.js). For one run
//                       on its own: one row per step of that run, and no empty row
//   the opened box      level 2: press a box and it opens here, as the same picture one level
//                       down (level2.js). Its buttons open level 3: the views the site already has
//   the whole system    every part as a small card in its block (system-blocks.js), and one
//                       time row per block. Pressing a card opens its pop-up
//   the mini player     a thin bar that stays under the header once the chain is out of the
//                       window, or when it is the visitor's turn and the next-step button is
//                       not on screen (player.js)
// Only what belongs to the recording on screen is on this page.
//
// What plays when (task 014b):
//   - A visitor who arrives with no scenario in the address sees the base run start at once.
//     It plays once and rests at its end. With reduced motion it does not start by itself:
//     the page shows it at its end.
//   - An address that names a scenario (?scenario=2) opens that scenario, selected and
//     waiting. It does not start by itself.
//   - A visitor who only ever presses the next-step button goes through the whole page in
//     order, from the base run to the end of scenario 5.
//
// What the page shows is never set by hand. The chain, both time charts, the cards and every
// "who" symbol are read from the recording at the clock's time, by loop-chain.js. Its rule:
// every light, bar, symbol and number is one recorded event of the one recording on screen.
// This file only keeps the clock, and gives a scenario's script its stage.
//
// The base run and each scenario is its own small script in scenarios/ (base-run.js,
// scenario-1.js to scenario-5.js). A script reads like a story: say a line, wait for the
// visitor's button, play a step of a recording, say what happened. This file gives it the
// stage to do that on: the `stage` object made in `makeStage` below. The scripts are the ones
// the tour had, so every ending that played there still plays here.
//
// The page never decides what happens. The visitor's buttons choose which recording plays,
// and the recording's own events drive the chain, the time chart and the map.
//
// Front-end ideas used here, in plain words:
// - `requestAnimationFrame(tick)` asks the browser to call `tick` before it next draws the
//   screen, about 60 times a second. The player uses it as its clock.
// - `URLSearchParams` reads the part of the address after the question mark (?scenario=2).
// - `aria-live` marks a line that a screen reader reads out when its text changes.
//   `aria-current="step"` marks the one entry of a path the visitor is on.
// - A `Promise` is a result that arrives later. `await stage.ask(...)` waits, without
//   freezing the page, until the visitor has pressed a button. It is the same idea as
//   `await` in Python's asyncio.
// - `import("./scenarios/scenario-2.js")` loads a script file when it is needed, not when the page loads.
// - A `Proxy` stands in front of an object and sees every use of it. Here it switches a
//   scenario's stage off when the visitor picks another one: the old script may still
//   be waiting for something, and whatever it then asks of its stage does nothing.

import { drawChain, legendButton, stateMark, whoMark, STATES, WHO } from "./chain.js";
import { count, countOf, dollars, el, getJson, markReady, seconds, showProblem } from "./dom.js";
import { icon } from "./icons.js";
import { openInside } from "./inside.js";
import { drawLevel2 } from "./level2.js";
import { BOXES, BRANCH, RETURNS_TO, barsOf, chainAt, changeWords, groupBarsOf, insideOf, instantHolds, isBaseRun, isLoneRun, marksOf, runsSoFar, statesAt, stepsOf, systemBarsOf } from "./loop-chain.js";
import { makeNextStep } from "./next-step.js";
import { MAP_PARTS } from "./part-words.js";
import { PARTS } from "./parts.js";
import { makePlayer } from "./player.js";
import { loadMore, loadScene } from "./scene.js";
import { openSheet, openUnder } from "./sheet.js";
import { BASE, PATH, SCENARIOS, addressOf, askedFor } from "./scenarios.js";
import { boxOfStep, makeStory, plainLine } from "./story-steps.js";
import { BLOCKS, PART_ICONS, drawSystem } from "./system-blocks.js";
import { plainTerms, withTerms } from "./terms.js";
import { drawTimeChart } from "./timechart.js";
import { timeOfDay, toolName } from "./views/shared.js";

// How fast a recording plays at first, against real time. The visitor can choose (player.js).
const USUAL_SPEED = 2;
// The three records of a run, by the ids of their parts: the run log, the traces, the timings.
const STORES = ["run-log", "langsmith", "grafana"];

// A stretch of the recording where nothing happens for longer than this many seconds is run
// through fast: a wait for the schedule, or for a new worker to start. The line's row says so.
const QUIET_SECONDS = 3;
const QUIET_SPEED = 45;

// The recording's clock before the visitor has done anything. Its first action is at 0.
const BEFORE = -1;

// The most recording time one tick may add, in milliseconds. A browser tab in the background
// gets no ticks. Without this, coming back to the tab would play everything missed in one jump.
const LONGEST_TICK_MS = 100;

// How long the screen stays on a step of the story at least, in milliseconds. Some steps of a
// recording take a few hundredths of a second. Played as fast as they happened, nobody could
// read their sentence. The player holds the recording's clock until the step has had this
// long. Pause stops the hold too: it is counted by the same clock as the replay.
const DWELL_MS = 2200;

// Where the recording says two things about one box at the same instant (the API test failed,
// and at once the box is cleared for the next try), the clock waits there this long, in
// milliseconds, so the first is seen before the second (loop-chain.js, instantHolds).
const INSTANT_MS = 2600;

// The opened boxes are brought up to date this often while a recording plays, in milliseconds.
const LEVELS_EVERY_MS = 160;

const WORDS = {
  loading: "Loading the recording.",
  path: (scenarios) => `Where you are: the base run, then ${countOf(scenarios, "scenario")}. Press one to jump to it.`,
  seen: "seen",
  own: "Only in this scenario",
  line: "What is happening now",
  // The next step (next-step.js): the button's words, and the two halves of the line beside it.
  // `what` says what is happening now. `does` says what a press will do.
  step: {
    first: "Run the first scenario",
    next: "Run the next scenario",
    back: "Back to the base run",
    base: {
      what: "You are watching the base run: one run of the agent, nothing going wrong.",
      rests: "The base run has ended: one run of the agent, nothing went wrong.",
      shown: "This is the base run at its end: one run of the agent, nothing went wrong.",
      ready: "The base run is ready and has not started: one run of the agent, nothing going wrong.",
      does: (next) => `The button runs scenario ${next.number}, "${next.claim}".`,
    },
    ready: (one) => `Scenario ${one.number}, "${one.claim}", is selected and has not started.`,
    starts: (label) => `"${label}" plays its recording.`,
    waits: "The recording has stopped and waits for you.",
    answers: (label) => `"${label}" plays the recorded answer.`,
    playing: "The recording is playing. There is nothing to press until it stops.",
    paused: "The recording is paused.",
    loading: "The recording is loading.",
    ended: (one) => `Scenario ${one.number} has ended.`,
    runs: (next) => `The button runs scenario ${next.number}, "${next.claim}".`,
    last: (one) => `Scenario ${one.number} has ended. It was the last one.`,
    toBase: "The button goes back to the base run.",
  },
  chain: "The heal loop, box by box",
  chart: "How long each box took",
  returns: "back to Agent writes",
  returnsWhen: "If the API test fails, the loop goes back to Agent writes once, with a stronger model.",
  recording: "Recording",
  about: "About this recording",
  aboutQuestion: "What is this a recording of?",
  real: "real model",
  scripted: "scripted model",
  box: "Level 2: inside one box",
  notReached: "Not reached in this recording yet. Play it, and this box fills in.",
  // A box the base run does not have: one run of the agent has no loop around it.
  apart: "The base run does not have this box: it is a stage of the heal loop, and one run of the agent has no loop around it. The scenarios use it.",
  // The one sentence over the chain while the base run is on it.
  baseChain: (used, all) => `The base run uses ${used} of the ${all} boxes, and the scenarios bring the rest to life.`,
  // Said once on the line when an answer plays a recording of its own.
  switched: "This answer has its own recording, made from a fresh start.",
  // The kinds of thing on this page, for the legend: each has its own look.
  kinds: [["legend-control", "a control"], ["legend-step", "a step"], ["legend-part", "a part"], ["legend-record", "a record"]],
  groupsOverlap: "Groups work at the same time: the loop's step runs the agent. A group's time counts its own steps once.",
  loneChart: "How long each step of the run took",
  noTime: "no time of its own",
  // In a part's pop-up: the words around what the data says.
  card: {
    does: "What it is",
    who: "Who does it",
    runs: "Where it runs",
    here: "In this recording",
    notUsed: "This recording does not use it.",
    notYet: "Not reached yet. Play the recording, and it lights when it works.",
    limits: "Its limits, and what the newest run used",
    limitOf: (used, most) => `${used} of ${most}`,
    limitNames: { steps: "steps", tokens: "tokens", cost_usd: "cost, in dollars", seconds: "time, in seconds" },
    told: "What happens here",
    records: "Its record",
    built: "See it on the page How it is built",
    pages: { "outside-server": ["../failures/#attacks", "See every attack page, and what stopped it"], dashboard: ["../system/", "See where the dashboard stands in the system"], "catch-table": ["../failures/#catch", "See the catch table, case by case"], "model-comparison": ["../failures/#models", "See the models side by side"], "fake-models": ["../failures/#catch", "See what the scripted models were used for"] },
  },
  // What each existing view is called on its button.
  opens: {
    "fake-docs-site": "Show the page",
    "fake-api": "Show the test requests",
    browser: "Show what the browser loaded",
    agent: "Show the agent's steps",
    "temporal-server": "Show the routine's steps",
    "run-log": "Show the run log and cost",
    langsmith: "Show what the model saw and wrote",
    grafana: "Show the timings",
    "versions-rollback": "Show the versions",
    "alert-catcher": "Show the alert cards",
    reviewer: "Show the request and the answer",
  },
  // What the three records say about the recording on the page, from its own record.
  storeCost: (cost) => `${cost} in this recording`,
  storeRuns: (runs) => `${count(runs)} ${runs === 1 ? "run" : "runs"} of the agent`,
  storeTraces: (kept, local) => [kept ? `${count(kept)} from LangSmith` : null, local ? `${count(local)} from a local copy` : null].filter(Boolean).join(", "),
  recordedAt: (date, time) => `Recorded on ${date} at ${time} UTC.`,
  whole: (parts, blocks) => `The whole system: ${count(parts)} parts in ${count(blocks)} groups`,
  wholeLine: "A card is lit while its part works. Press a card, or a group's name, to open it.",
  // The same line where the picture is as narrow as a phone: a part is a small tile there, and a group opens its parts.
  wholeLinePhone: "A part is lit while it works. Press a group to see its parts by name.",
  wholeChart: "Which group was busy when",
  status: { before: "Ready to play", playing: "Playing", paused: "Paused", quiet: "A wait, played fast", held: "Holding on this step", waiting: "Waiting for you", ended: "Ended" },
  again: "Play it again",
  of: (now, total) => `${now} of ${total}`,
  numbers: "See the numbers, on the overview",
  // Where the six numbers and their limits are: the project's overview, one folder up.
  overview: "../#numbers",
};

// The existing views each part leads to (level 3), by the ids inside.js knows. A part with no
// view of its own leads to the view of the part it works through.
const VIEWS_OF = {
  "fake-docs-site": ["fake-docs-site"], "fake-api": ["fake-api"], "break-switches": ["fake-docs-site"],
  agent: ["agent", "run-log"], model: ["langsmith"], "fetch-page": ["browser"], "validate-spec": ["agent"], "submit-spec": ["agent"], browser: ["browser"],
  "heal-loop": ["temporal-server"], "heal-detect": ["temporal-server", "browser"], "heal-diagnose": ["agent", "reviewer"], "heal-repair": ["fake-api"], "heal-decide": ["reviewer"], "versions-rollback": ["versions-rollback"], lessons: ["reviewer"], escalation: ["agent"], "notes-tips": ["versions-rollback"],
  "temporal-server": ["temporal-server"], "temporal-worker": ["temporal-server"],
  "website-allowlist": ["browser"], "output-rules": ["agent"],
  "run-log": ["run-log"], "otel-collector": ["grafana"], grafana: ["grafana"], langsmith: ["langsmith"],
  "heal-review": ["reviewer"], "discord-cards": ["alert-catcher"], "alert-catcher": ["alert-catcher"], "fake-models": ["agent"],
};
// The ten parts the scenarios' scripts know by name (part-words.js), and the card each one is now.
const CARD_OF = { docs: "fake-docs-site", api: "fake-api", agent: "agent", spec: "versions-rollback", routine: "heal-loop", stronger: "escalation", records: "run-log", notes: "notes-tips", alerts: "alert-catcher", reviewer: "heal-review" };

// A visitor whose device asks for less motion ("reduce motion"). The rule for them (changed
// after task 014d, because a device can report this without its owner having chosen it, and
// the demo then did not move at all):
//   - nothing starts by itself: the page opens on the base run, ready, with Play
//   - a press plays the recording in time, step by step, as for everyone else. They asked for it
//   - decorative motion stays off (no moving arrows, no glow, no sliding): the stylesheets do that
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
// The checks of this repo ask for the end of each step at once, so that a check does not
// have to wait through a recording (scripts/site_checks.py sets this before the page loads).
// No visitor gets this.
const instant = Boolean(globalThis.__showAtOnce);
// A phone held upright: the same condition as the stylesheets' `@media (max-width: 46rem)`.
const phone = matchMedia("(max-width: 46rem)");
const main = document.querySelector("main.harness");

// ---- The frame: every row of the page, built once. The base run and a scenario only fill them.

// The path: the base run, then scenarios 1 to 5. The one on screen is marked, the ones
// already seen carry a tick, and a press jumps to any of them. A press on the base run plays
// it. A press on a scenario selects it, and it waits for its first action.
const seen = new Set(); // the ids of those the visitor has watched since the page opened: played to an end, or played and left
const pathButtons = PATH.map((one) => {
  const mark = one.number ? el("span", { class: "path-number", text: String(one.number) }) : el("span", { class: "path-number" }, icon("play"));
  const tick = el("span", { class: "path-tick", hidden: true }, icon("check"), el("span", { class: "sr-only", text: `, ${WORDS.seen}` }));
  const button = el("button", { type: "button", class: "path-step control", "data-scenario": one.id }, mark, el("strong", { text: one.claim }), el("span", { class: "path-does", text: one.does }), tick);
  button.addEventListener("click", () => start(one, { byPress: true }));
  return button;
});
function showPath(here) {
  pathButtons.forEach((button, index) => {
    const one = PATH[index];
    if (one === here) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
    button.querySelector(".path-tick").hidden = !seen.has(one.id);
  });
}
// A scenario's own controls, in a row under the band. It is not there where a scenario has none.
const ownLabel = el("span", { class: "scenario-own-label", text: WORDS.own });
const own = el("div", { class: "scenario-own", role: "group", "aria-label": WORDS.own, hidden: true }, ownLabel);

// The band: the line, what a scenario shows under it, the next step, and the replay's own controls.
const line = el("p", { class: "now-line", "aria-live": "polite", tabindex: "-1" });
// ("guide-change" is the name the scenarios' own stylesheets know this place by.)
const evidence = el("div", { class: "now-evidence guide-change" });
const status = el("span", { class: "now-status" });
const clock = el("span", { class: "now-clock" });
const againButton = el("button", { type: "button", class: "quiet-button now-again", hidden: true }, icon("rotate-ccw"), el("span", { text: WORDS.again }));

// The next step: one button that is always the next thing to do, "Your turn", the line that
// says what a press will do, and the Auto next switch (next-step.js). `current` fills it.
const next = makeNextStep({ speed: () => player.speed, onPause: () => current?.toggle(), onAuto: () => current?.repaint() });

// The replay's controls: Play or Pause and the four speeds in the band, and the mini player
// under the header. It comes in once the chain has left the window, and also when it is the
// visitor's turn and the next-step button is not on screen (player.js).
const loopPlace = el("section", { class: "loop", "aria-label": WORDS.chain });
const pathNav = el("nav", { class: "path", "aria-label": WORDS.path(SCENARIOS.length) });
const player = makePlayer({ usual: USUAL_SPEED, onToggle: () => current?.toggle(), watch: loopPlace, top: pathNav, isActive: () => Boolean(current), lead: next.mini, alsoWhen: () => document.documentElement.dataset.turn === "true" && next.isOutOfSight() });
const controls = el("div", { class: "now-controls", role: "group", "aria-label": "The replay" }, status, clock, player.play, againButton, player.fast);

// The chain and its time chart. Pressing a box, its row or one of its bars opens the box.
const chain = drawChain({ name: WORDS.chain, boxes: BOXES, branch: BRANCH, returns: { from: "api", to: RETURNS_TO, words: WORDS.returns }, onPress: (id, button) => current?.pressBox(id, button) });
const chart = drawTimeChart({ name: WORDS.chart, rows: BOXES, onPress: (id, button) => current?.pressBox(id, button) });
// The chart on the page. It is the boxes' chart, but for one run on its own: then it is a
// chart of that run's steps, one row each, so no row is empty (`loneChartOf`).
let chartNow = chart;
function showChart(next) {
  if (next === chartNow) return;
  chartNow.root.replaceWith(next.root);
  chartNow = next;
}
function loneChartOf(recording, marks) {
  const steps = stepsOf(recording).filter((step) => step.box);
  const made = drawTimeChart({ name: WORDS.loneChart, rows: steps.map((step, index) => ({ id: String(index), name: step.name })), onPress: (id, button) => steps[Number(id)].open && current?.openStep(steps[Number(id)].open, button) });
  made.root.classList.add("timechart-steps");
  made.set(steps.map((step, index) => ({ row: String(index), from: step.from, to: step.to, state: step.state, says: `${step.name}${step.says ? `: ${step.says}` : ""}`, moment: step.moment, open: step.openEnded })), { marks });
  // Who did a step is read from the step's own record.
  made.setWho(Object.fromEntries(steps.map((step, index) => [String(index), step.who])));
  return made;
}
chain.root.querySelector(".chain-return").title = WORDS.returnsWhen;
const recordingLabel = el("p", { class: "chain-recording" });
// One sentence over the chain, only while the base run is on it: why seven boxes stay quiet.
const chainNote = el("p", { class: "chain-note", hidden: true });
const boxPanel = drawLevel2({ name: WORDS.box, onClose: () => current?.pressBox(null) });

// The whole system: the eight blocks with their small cards, and one time row per block.
// The blocks are drawn once the data is loaded (`start`), and every recording fills them.
const WHOLE = "whole-system";
const wholeTitle = el("h2", { id: WHOLE, tabindex: "-1" });
const blocksPlace = el("div", { class: "whole-blocks" });
const blockChart = drawTimeChart({ name: WORDS.wholeChart, rows: BLOCKS.map((block) => ({ id: block.id, name: block.name, icon: block.icon })), note: WORDS.groupsOverlap });
const wholeSection = el(
  "section",
  { class: "whole", "aria-labelledby": WHOLE },
  el("header", { class: "whole-head" }, wholeTitle, el("p", { class: "whole-line" }, el("span", { class: "whole-line-wide", text: WORDS.wholeLine }), el("span", { class: "whole-line-phone", text: WORDS.wholeLinePhone }))),
  blocksPlace,
  el("h3", { class: "whole-chart-name", text: WORDS.wholeChart }),
  blockChart.root,
);

pathNav.append(el("ol", {}, pathButtons.map((button) => el("li", {}, button))));
loopPlace.append(el("div", { class: "loop-head" }, recordingLabel, legendButton(WORDS.kinds)), chainNote, chain.root, el("h2", { class: "sr-only", text: WORDS.chart }), chart.root);
main.append(pathNav, el("section", { class: "now", "aria-label": WORDS.line }, el("div", { class: "now-said" }, line, evidence), next.root, controls), own, loopPlace, boxPanel.root, wholeSection);
document.body.append(player.mini);

// Put new words on the line. They fade in, so the eye notices that the line changed.
// The line is plain words: a mark such as [[agent|AI agent]] shows as its plain words. The
// words that can be pressed are one press away, in the opened box and on "Words used here".
let said = null;
// Words that stand before the line while an answer's own recording plays (see `use`, `switched`).
let lineLead = null;
function say(given) {
  const words = lineLead ? `${lineLead} ${given}` : given;
  if (said === words) return;
  said = words;
  line.textContent = plainTerms(words);
  if (!reducedMotion.matches) line.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 280, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
}

// ---- What plays: the base run, or one of the five scenarios.

// What the address asks for: ?scenario=3, ?box=detect, ?part=langsmith.
const asked = new URLSearchParams(location.search);
let current = null; // what is on the page: what makeStage gave back
let turn = 0; // counts the starts, so a slow load of an old one is dropped
let system = null;
let blocks = null; // the eight blocks of the whole system (system-blocks.js)

// What a stage that was switched off gives back for anything asked of it: something that can
// be called, read and waited for, and that never answers. So an old script stops quietly.
const NOTHING = new Proxy(function () {}, { get: (target, key) => (key === Symbol.toPrimitive ? () => "" : NOTHING), apply: () => NOTHING });

// Put the base run or a scenario on the page. `one` is an entry of PATH (scenarios.js).
//   byPress   the visitor asked for it: the address follows, and the keyboard goes to the line
//   run       press its first action at once. The base run always starts by itself. A scenario
//             does when the visitor pressed "Run the next scenario" (or Auto next did)
//   atEnd     show the base run at its end, with nothing playing: for an address that opens
//             a box or a part of it
//   wait      do not start the base run by itself: it is ready, and waits for its Play. For
//             a visitor with reduced motion
async function start(one, { byPress = false, run = false, atEnd = false, wait = false } = {}) {
  const mine = ++turn;
  current?.end();
  current = null;
  // The stylesheets can tell what is on the page: <html data-scenario="3">, or "base". A
  // scenario's own class ("scenario-3") is set by its script, and taken off here.
  const page = document.documentElement;
  page.dataset.scenario = one.id;
  page.dataset.turn = "false";
  for (const name of [...page.classList]) if (/^scenario-\d$/.test(name)) page.classList.remove(name);
  showPath(one);
  document.title = `agent-ops-harness: ${one.claim.toLowerCase()}`;
  if (byPress) history.replaceState(null, "", addressOf(one) || location.pathname);
  // Everything a recording fills is emptied.
  evidence.replaceChildren();
  own.replaceChildren(ownLabel);
  own.hidden = true;
  lineLead = null;
  chainNote.hidden = true;
  boxPanel.show(null);
  chain.select(null);
  chart.select(null);
  showChart(chart);
  player.reset();
  setPhase("loading");
  say(WORDS.loading);
  next.show({ label: null, what: WORDS.step.loading });

  main.setAttribute("aria-busy", "true");
  try {
    if (!system) {
      system = await getJson("harness/system.json");
      blocks = drawSystem(system, { onPress: (id, button) => current?.openCard(id, button) });
      blocksPlace.replaceChildren(blocks.root);
      wholeTitle.textContent = WORDS.whole(blocks.count.parts, blocks.count.blocks);
    }
    const { default: play } = await import(`./scenarios/${one.file}.js`);
    if (mine !== turn) return;
    current = makeStage(system, one, { run: run || (one === BASE && !wait), atEnd: atEnd && one === BASE });
    const firstScreen = new Promise((resolve) => (current.onFirstScreen = resolve));
    const whole = play(current.stage);
    const own_ = current;
    whole.catch((error) => own_.ended || showProblem(error));
    // The page is "ready" when it has drawn its first screen: when it first waits or plays.
    await Promise.race([firstScreen, whole]);
    // The keyboard goes to the line, so a screen reader reads it. Not when it is on the
    // next-step button: there it stays, so Enter alone leads through the whole page.
    if (byPress && mine === turn && !next.holdsFocus) line.focus({ preventScroll: true });
  } finally {
    if (mine === turn) main.removeAttribute("aria-busy");
  }
}

// The phase of what is on the page: loading, before, playing, waiting or ended. The
// stylesheets and the checks read it from <html data-phase>. <html data-turn> says whether
// the recording waits for the visitor.
function setPhase(phase) {
  document.documentElement.dataset.phase = phase;
}

// The map of ten tiles that the tour had is gone (task 010). A script may still
// tell it things (`stage.map.setStatus(...)`): this stands in its place and does nothing. What
// the page shows now is read straight from the recording, by loop-chain.js.
const NO_MAP = new Proxy({}, { get: (target, key) => (key === "full" || key === "simple" ? NO_MAP : () => undefined) });

// ---- The stage: what a script can do. The base run and every scenario use the same one.
//
//   stage.loadScene(name, { only })     load a scene's recordings (scene.js). `only` names the ones to load now
//   stage.loadMore(scene, name)         load one more recording of that scene
//   stage.use(recording, { upTo })      put a recording on the page. `upTo` shows everything before that time, at once
//   stage.simple({ parts, route })      what the scenario adds to the ten parts of the whole system: its own words
//                                       for a part, its own way to open one
//   stage.steps                         the story's steps (story-steps.js): set(list), add(list), upTo(count), rest()
//   stage.say(words)                    the line
//   stage.show(...elements)             the small place under the line: a change, a figure, a note. No argument empties it
//   stage.figure(value, words)          one large number with a few words, for stage.show
//   stage.lit(zone)                     which world of the map is lit: "world", "system", "people" or "all"
//   await stage.ask(buttons, options)   offer buttons and wait for a press: the first main one is the next-step button,
//                                       the others sit beside it as quieter buttons. Gives back the pressed button's key
//   await stage.play(index, options)    play one of the visitor's steps of the recording. Gives back how it stopped
//   await stage.end(options)            the ending: the line, a figure, and quieter buttons. The next-step button leads on
//   stage.more(label, element)          something of the scenario's own, one press away: a small control in the row
//                                       under the band. It opens `element` in a sheet. Gives back
//                                       { open(), close(), isOpen(), rename(words), button }
//   stage.busy(words)                   something is loading: the line says so and the buttons go away
//   stage.openPart(id, { pick })        open a part's pop-up. `pick(dialog)` may choose something in it once it is drawn
//   stage.map                           the map (joinMaps): setStatus, setFlag, setLight ...
//   stage.recording, stage.now          the recording on the page and its clock, in seconds
//   stage.step(index)                   that step of the recording: { from, until }
//
// `one` is what plays: the base run or a scenario (an entry of PATH). `run` says that its
// first action is pressed at once, `atEnd` that the base run is shown at its end (see `start`).
function makeStage(system, one, { run = false, atEnd = false } = {}) {
  const scenes = {};
  let ended = false; // true once the visitor has picked another one
  let recording = null;
  let now = BEFORE; // the recording's clock, in seconds
  let nextMoment = 0; // the first moment not yet shown
  let playing = null; // while a step plays: { step, lines, stopAt, done }
  let running = false; // false while the replay is paused or a part is open
  let lastTick = null;
  let firstScreen = true; // true until the visitor has pressed something
  let waits = false; // does the recording hold a wait that the player runs through?
  let heldFor = 0; // how long the screen has been on the running step of the story, in milliseconds
  let pressedBox = null; // the box of the chain that is opened
  let openedAlone = false; // has the box of a run on its own been opened for the visitor once?
  let total = 0; // how long the recording is, in seconds
  let sysBars = []; // when each of the 34 parts works in this recording (loop-chain.js)
  let usedParts = new Set(); // the parts this recording uses at all
  let pending = null; // while the recording waits for the visitor: its buttons, their note, and how to press one
  let ending = null; // at the ending: its quieter buttons, and how to press one
  let runAtOnce = run; // is the first action still to be pressed by the page itself?
  let added = {}; // what the scenario adds to the ten parts its script names (stage.simple)
  let levelsAt = 0; // when the opened boxes were last brought up to date
  let recordedNote = null; // the recording's honest line, from the script
  let limit = Infinity; // how many of the recording's events count: all of them, but for an instant shown in its order
  let holds = []; // the instants of this recording whose events are shown in their order
  let served = new Set(); // the instants that have been shown
  let instant = null; // the instant the clock waits at now, and for how long it has
  let instantFor = 0;
  let marks = []; // moments of the recording that belong to no box (the worker died)
  let stage = null;
  let session = null;

  // Open a part's pop-up: level 3. That stops the clock. Closing it starts the clock again if
  // it was running. `pick(dialog)` is called once the view is drawn, to choose a step inside it.
  const openPart = (partId, { pick = null } = {}) => {
    if (!recording) return;
    const wasRunning = running;
    running = false;
    const dialog = openInside(partId, { system, recording, now, answered: document.documentElement.dataset.phase === "ended" });
    dialog.addEventListener("close", () => wasRunning && playing && !ended && resume(), { once: true });
    if (pick) whenDrawn(dialog, () => pick(dialog));
  };

  // What a script says about one of the ten parts it names, with what it added.
  const about = (id) => ({ ...MAP_PARTS[id], ...added[id], id });

  // Is a model of a recording a scripted stand-in? The recording says so, and so does its name.
  const isScripted = (one) => Boolean(one.scripted || one.model.startsWith("fake:"));
  const providers = (system.where_it_runs?.pieces ?? []).filter((piece) => piece.runs_as === "hosted service").map((piece) => piece.name.match(/\((.+?)\)/)?.[1]).filter(Boolean);
  const hostOf = (one) => (isScripted(one) ? null : (providers.find((name) => name.toLowerCase() === one.model.split(":")[0]) ?? null));

  // What a part's line may name, read from the data: the agent's tools, the models of this
  // recording by their role, and how much has happened by this moment.
  const facts = () => {
    const agent = system.parts.find((part) => part.id === "agent");
    const tools = system.parts.filter((part) => agent?.talks_to.includes(part.id) && part.name.startsWith("Tool: ")).map((part) => toolName(part.name.replace("Tool: ", "")));
    const models = Object.fromEntries((recording?.info.models ?? []).map((one) => [one.role, { name: one.model.split(":").at(-1), scripted: isScripted(one), hosted: hostOf(one) }]));
    const seen = (id) => (recording?.inside[id] ?? []).filter((thing) => thing.t <= now);
    return {
      tools,
      models,
      model: models["the agent"] ?? null,
      tests: seen("fake-api").length,
      cards: seen("alert-catcher").length,
      version: seen("versions-rollback").at(-1)?.data.version ?? null,
      change: seen("fake-docs-site").length > 1 ? changeWords(seen("fake-docs-site").at(-1).data) : null,
    };
  };

  // ---- The story's steps. A step that starts gives the line its sentence.

  const story = makeStory({
    onReach: (step) => say(plainLine(step.plain, step.line)),
    onChange() {
      const step = story.shown;
      stage?.onSteps?.();
      showLevels(true);
    },
  });
  // The script's view of the steps: what tour-steps.js gave it, without the keys.
  const steps = Object.assign(Object.create(story), { unlock() {}, press() {}, peek() {}, time() {}, progress() {}, link() {} });
  // The longer words of the steps that belong to a box, or to a part: shown in the opened box.
  const reached = () => story.steps.filter((step) => step.state !== "none" && step.line);
  const stepsOfBox = (id) => reached().filter((step) => boxOfStep(step) === id);
  const notesOfBox = (id) => stepsOfBox(id).map((step) => step.line);
  // The steps name the ten parts of part-words.js: a card shows the words of the part that stands behind it.
  const stepsOfPart = (card) => reached().filter((step) => step.card === card || step.parts.some((name) => CARD_OF[name] === card));
  const notesOfPart = (card) => stepsOfPart(card).map((step) => step.line);
  // A step may have a record of its own, which its scenario draws: a sheet, with the words
  // for its button (`record: { open, label }`). It is a way down from the step's box and from
  // the cards of its parts, once the step is reached. (Scenario 5: "Show why it was called in".)
  const ownRecords = (steps) => steps.filter((step) => step.record?.open && step.record.label).map((step) => ({ label: step.record.label, onPress: step.record.open })).filter((one, index, all) => all.findIndex((other) => other.label === one.label) === index);

  // ---- Level 2: the opened box of the chain, and the opened part of the whole system.

  const firstSentence = (words) => String(words ?? "").match(/^.*?[.!?](?=\s|$)/)?.[0] ?? String(words ?? "");
  const isOf = (box) => (box.is ? firstSentence(system.parts.find((part) => part.id === box.is)?.what_it_does) : box.isWords);
  const openStep = (open, button) => (open.open ? open.open(button) : openPart(open.part, { pick: open.pick }));

  const thingOfBox = (id) => {
    const box = BOXES.find((one) => one.id === id);
    const at = chainAt(recording, now, limit).boxes[id];
    const inside = insideOf(id, recording, now, limit);
    // A box the base run does not have is a stage of the loop: it says so, and shows nothing of a run.
    const apart = at.look === "apart";
    const reached = !apart && (at.state !== "none" || Boolean(at.words));
    // The spec of this recording may open in the script's own way (the spec one run wrote).
    const spec = id === "published" ? about("spec") : null;
    const ownSpec = spec?.open && (spec.ready?.() ?? true) ? [{ label: spec.shows ?? "Read the spec", onPress: spec.open }] : [];
    return {
      key: `box:${id}`,
      level: WORDS.box,
      name: box.name,
      // The icon of the part the box stands for: the same one as on its card and in the header.
      icon: PART_ICONS[box.is] ?? null,
      belongs: box.belongs,
      is: isOf(box),
      // Who did it is the recording's: the symbol of the event that lit the box. A box that is not reached has none.
      who: inside.who,
      whoWords: inside.whoWords,
      tool: box.tool,
      state: at.state,
      words: at.words,
      count: at.count,
      said: inside.said,
      groups: inside.groups,
      change: inside.change,
      facts: inside.facts,
      notes: reached ? notesOfBox(id) : [],
      empty: reached ? null : apart ? WORDS.apart : WORDS.notReached,
      // A box the base run does not have has no record in it: its ways into the records are left out.
      records: apart ? [] : [...ownSpec, ...ownRecords(stepsOfBox(id)), ...box.opens.map(([part, label]) => ({ label, onPress: () => openPart(part) }))],
      openStep,
      // One run on its own: the page's time chart already shows these very steps.
      chartAbove: isLoneRun(recording),
    };
  };

  // ---- A small card of the whole system, pressed: its pop-up.
  // It says what the part does and where it runs, in the data's own words, how it stands in
  // this recording, and leads to the part's record: the views the site already has.
  const openCard = (id, opener = null) => {
    const part = system.parts.find((one) => one.id === id);
    if (!part || !recording) return;
    const words = WORDS.card;
    const here = statesAt(sysBars, now)[id] ?? null;
    const state = here?.state ?? "none";
    // One of the ten parts the scripts name may stand behind this card: its words, and its own way to open.
    const named = Object.keys(CARD_OF).filter((name) => CARD_OF[name] === id).map(about);
    const told = named.map((one) => one.says?.(facts()) ?? one.is).filter(Boolean);
    const door = (label, onPress) => {
      const button = el("button", { type: "button", class: "step-open quiet", "aria-haspopup": "dialog" }, el("span", { text: label }), icon("maximize-2"));
      button.addEventListener("click", () => onPress(button));
      return button;
    };
    const own = named.filter((one) => one.open && (one.ready?.() ?? true)).map((one) => door(one.shows ?? "Open it", one.open));
    // A step's own record, where the part has no way of its own to the same sheet.
    if (!own.length) own.push(...ownRecords(stepsOfPart(id)).map((record) => door(record.label, record.onPress)));
    const views = (VIEWS_OF[id] ?? []).map((view) => door(WORDS.opens[view], () => openPart(view)));
    const page = words.pages[id];
    // The agent's limits: what the newest run could use at most, and what it used.
    const run = id === "agent" ? recording.runs.filter((one) => recording.seconds(one.data.started_at) <= now).at(-1)?.data : null;
    const limits = (run?.limits ?? []).filter((limit) => words.limitNames[limit.limit]);
    const fact = (name, ...value) => el("div", {}, el("dt", { text: name }), el("dd", {}, value));
    // The same order as an opened box: what it is, who does it, where it runs, what happened
    // in this recording, the evidence, the ways into the record.
    openSheet({
      icon: PART_ICONS[id] ?? "circle-dashed",
      name: BLOCKS.find((block) => block.parts.includes(id))?.name ?? "",
      zone: "system",
      question: part.name,
      opener,
      source: "data/harness/system.json",
      body: [
        el(
          "dl",
          { class: "level2-facts level2-about card-facts" },
          fact(words.does, part.what_it_does),
          // Who does it is read from the event that lit the card. A part this recording has no event for shows none.
          here?.who ? fact(words.who, whoMark(here.who), el("span", { text: `${WHO[here.who].words[0].toUpperCase()}${WHO[here.who].words.slice(1)}, in this recording.` })) : null,
          // An address is in the mono face. A sentence about where it runs is plain words.
          fact(words.runs, el("span", { class: /\s/.test(part.address) ? null : "mono", text: part.address })),
          fact(words.here, usedParts.has(id) ? stateMark(state, STATES[state].words) : "", " ", usedParts.has(id) ? (here?.says ?? words.notYet) : words.notUsed),
          limits.length ? fact(words.limits, el("span", { class: "card-limits" }, limits.map((limit) => el("span", {}, el("strong", { text: words.limitOf(String(limit.used), String(limit.max)) }), ` ${words.limitNames[limit.limit]}`)))) : null,
        ),
        told.length || notesOfPart(id).length ? el("div", { class: "level2-notes" }, el("h3", { text: words.told }), [...told, ...notesOfPart(id)].map((note) => el("p", {}, withTerms(note)))) : null,
        el("div", { class: "card-doors" }, el("h3", { text: words.records }), el("div", { class: "level2-doors" }, own, views, page ? el("a", { class: "step-open quiet", href: page[0] }, el("span", { text: page[1] }), icon("arrow-right")) : null, el("a", { class: "step-open quiet", href: "../system/" }, el("span", { text: words.built }), icon("arrow-right")))),
      ],
    });
  };

  function showLevels(atOnce = false) {
    if (!recording) return;
    const time = performance.now();
    if (!atOnce && time - levelsAt < LEVELS_EVERY_MS) return;
    levelsAt = time;
    if (pressedBox) boxPanel.show(thingOfBox(pressedBox), now);
  }

  // Pressing a box opens it under the time chart. Pressing it again, or "Back to the chain", closes it.
  const pressBox = (id, opener = null) => {
    const closing = pressedBox;
    pressedBox = id && id !== pressedBox ? id : null;
    chain.select(pressedBox);
    chart.select(pressedBox);
    if (!pressedBox) {
      boxPanel.show(null);
      // The keyboard goes back to the box that was open.
      return (opener ?? chain.button(closing))?.focus?.({ preventScroll: true });
    }
    showLevels(true);
    boxPanel.root.scrollIntoView({ block: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });
  };
  // ---- "About this recording": the honest line, when it was made, and the three records.

  const showRecordingLabel = () => {
    const models = (recording.info.models ?? []).map((one) => el("span", { class: "chain-model", "data-scripted": String(isScripted(one)) }, el("span", { class: "chain-model-kind", text: isScripted(one) ? WORDS.scripted : WORDS.real }), " ", el("code", { text: one.model.split(":").at(-1) })));
    const about = el("button", { type: "button", class: "chain-about", "aria-haspopup": "dialog" }, icon("info"), el("span", { text: WORDS.about }));
    about.addEventListener("click", () => openAbout(about));
    recordingLabel.replaceChildren(el("span", { class: "chain-recording-word" }, icon("circle-play"), WORDS.recording), el("code", { class: "chain-recording-name", text: recording.name }), ...models, about);
  };
  const openAbout = (opener) => {
    const { info, runs } = recording;
    const local = recording.traces.filter((trace) => trace.data.source === "local").length;
    const values = { "run-log": WORDS.storeCost(dollars(info.cost_usd ?? 0)), langsmith: WORDS.storeTraces(recording.traces.length - local, local), grafana: WORDS.storeRuns(runs.length) };
    const made = new Date(info.recorded_at);
    const doors = STORES.map((id) => {
      const part = PARTS.find((one) => one.id === id);
      const button = el("button", { type: "button", class: "step-open quiet", "aria-haspopup": "dialog" }, icon(part.icon), el("span", {}, el("strong", { text: part.label }), " ", el("span", { class: "about-value", text: values[id] })), icon("maximize-2"));
      button.addEventListener("click", () => openPart(id));
      return button;
    });
    openSheet({
      icon: "circle-play",
      name: WORDS.recording,
      zone: "system",
      question: WORDS.aboutQuestion,
      body: [recordedNote ? el("p", { class: "about-note" }, withTerms(recordedNote)) : null, el("p", { class: "about-when", text: WORDS.recordedAt(made.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), timeOfDay(info.recorded_at)) }), el("div", { class: "about-doors" }, doors)],
      opener,
    });
  };

  // ---- A scenario's own controls: a small button in the row under the band.
  // It opens the scenario's own piece (a chooser, a table) in a sheet over the page.
  const drawer = (label, element) => {
    const name = el("span", { text: label });
    const button = el("button", { type: "button", class: "quiet-button scenario-own-button", "aria-haspopup": "dialog" }, name, icon("maximize-2"));
    let sheet = null;
    const open = ({ scroll = true } = {}) => {
      // A piece that the tour opened by itself under the page is one press away here.
      if (!scroll || sheet || ended) return;
      sheet = openUnder({ icon: "list", name: WORDS.own, question: name.textContent, body: element, opener: button });
      sheet.dialog.addEventListener("close", () => (sheet = null), { once: true });
    };
    const close = () => sheet?.close(true);
    button.addEventListener("click", () => open());
    own.hidden = false;
    own.append(button);
    return { button, block: element, rename: (words) => (name.textContent = words), open, close, isOpen: () => Boolean(sheet) };
  };

  // ---- The player.

  // One moment of the recording has been reached. While it plays, the moment may start a step
  // of the story, and the script may have words for it. What the page shows is not set
  // here: the chain, the charts and the blocks are read from the recording at the clock's time.
  const showMoment = (moment, quietly) => {
    if (quietly) return;
    story.see(moment);
    const words = playing?.lines?.(moment);
    if (words) say(words);
  };

  // Is something moving by itself now: the recording, or Auto next counting down to its press?
  // Then the one Play or Pause button says Pause.
  const isGoing = () => (Boolean(playing) && running) || (next.auto.counting && !next.auto.paused);

  // What the page shows at this moment: the chain, both time charts, the map's counts, the clock.
  const showCounts = () => {
    const at = chainAt(recording, now, limit);
    chain.show(at.boxes, { retry: at.retry, stopped: at.stopped });
    // Who did each box, from the event that lit it: the same symbol on its row of the chart.
    chart.setWho(Object.fromEntries(BOXES.map((box) => [box.id, at.boxes[box.id].who])));
    chartNow.show(now);
    blockChart.show(now);
    // The small cards: each part's state at this moment, from the recording's own events.
    blocks.show(statesAt(sysBars, now), usedParts, Boolean(playing) && running, { runs: runsSoFar(recording, now) });
    clock.textContent = now > 0 ? seconds(Math.min(now, total)) : "";
    // The mini player: the step that runs now, and how far the recording is on the shortened time line.
    const reachedBox = BOXES.filter((box) => at.boxes[box.id].t !== null).sort((a, b) => at.boxes[b.id].t - at.boxes[a.id].t);
    const box = BOXES.find((one) => at.boxes[one.id].state === "working") ?? BOXES.find((one) => at.boxes[one.id].state === "waiting") ?? reachedBox[0] ?? null;
    player.paint({
      step: box ? `${box.name}: ${at.boxes[box.id].words || STATES[at.boxes[box.id].state].words}` : WORDS.status.before,
      share: chartNow.place(Math.max(now, 0)),
      time: WORDS.of(seconds(Math.min(Math.max(now, 0), total)), seconds(total)),
      playing: isGoing(),
    });
    showLevels();
  };

  // Show everything before a time, at once and with nothing moving.
  const jumpTo = (time) => {
    now = time;
    // Nothing plays here, so no instant is held: every event up to this time counts.
    [limit, instant] = [Infinity, null];
    served = new Set(holds.filter((hold) => hold.t < time).map((hold) => hold.t));
    while (nextMoment < recording.moments.length && recording.moments[nextMoment].t < time) showMoment(recording.moments[nextMoment++], true);
    showCounts();
  };

  // Where a step ends: at the visitor's next action, or a little after the recording's last moment.
  const endOf = (step) => Math.min(step.until, (recording.moments.at(-1)?.t ?? 0) + 0.5);

  // Does the step stop at this moment? At a request for a person, or where the script says.
  const stopsAt = (moment) => (moment.request ? "request" : playing.stopAt?.(moment) ? "asked" : null);

  const showStatus = (word) => (status.textContent = WORDS.status[word] ?? "");

  // The step is over: show how it ended and give the script its answer.
  const finish = (how, moment = null) => {
    const { step, done } = playing;
    playing = null;
    running = false;
    lineLead = null;
    // After a request the clock goes to the visitor's answer, so an opened part shows all that led to it.
    // A hair before the visitor's next action, so what that action does (a page change) is not shown yet.
    if (how !== "asked") jumpTo(endOf(step) === step.until ? step.until - 0.001 : endOf(step));
    else showCounts();
    if (how !== "asked") story.settle();
    showLevels(true);
    done({ stopped: how, moment });
  };

  // Has the running step of the story been on the screen long enough?
  const heldEnough = () => story.current < 0 || heldFor >= story.holdOf(DWELL_MS);

  // The player's clock. Each tick moves the recording's clock on and shows the moments it passed.
  const tick = (timestamp) => {
    if (ended || !running || !playing) return;
    const { step } = playing;
    const sinceLastTick = Math.min(timestamp - (lastTick ?? timestamp), LONGEST_TICK_MS);
    lastTick = timestamp;
    const speed = player.speed;
    heldFor += sinceLastTick * Math.max(speed, 1);
    // The clock waits at an instant whose events are shown in their order.
    if (instant) {
      instantFor += sinceLastTick * Math.max(speed, 1);
      if (instantFor < INSTANT_MS) {
        showStatus("held");
        showCounts();
        return requestAnimationFrame(tick);
      }
      served.add(instant.t);
      instant = null;
    }
    limit = Infinity;
    // Nothing happens for a while: run through the quiet stretch fast.
    const upcoming = recording.moments[nextMoment];
    const nextAt = Math.min(upcoming?.t ?? Infinity, endOf(step));
    // Only a stretch in which no recorded step runs: a model that thinks for five seconds
    // is work, and plays at the chosen speed.
    const busy = stepsOf(recording).some((one) => !one.moment && one.state !== "waiting" && one.from <= now && now < one.to);
    const quiet = nextAt - now > QUIET_SECONDS && !busy;
    showStatus(quiet ? "quiet" : "playing");
    const before = now;
    now = quiet ? Math.min(now + (sinceLastTick / 1000) * QUIET_SPEED, nextAt - 0.5) : now + (sinceLastTick / 1000) * speed;
    const hold = holds.find((one) => !served.has(one.t) && one.t > before && one.t <= now && one.t < step.until);
    if (hold) [now, limit, instant, instantFor] = [hold.t, hold.limit, hold, 0];
    while (nextMoment < recording.moments.length && recording.moments[nextMoment].t <= now && recording.moments[nextMoment].t < step.until) {
      const moment = recording.moments[nextMoment];
      // The next moment starts a new step of the story, and the one on the screen has not had
      // its time yet: the recording's clock waits just before that moment.
      if (story.wouldReach(moment) >= 0 && !heldEnough()) {
        // Where that moment is an instant shown in its order, the clock waits inside it, on
        // what came first: the failed test stays on the chain while its sentence is read.
        const here = holds.find((one) => one.t === moment.t);
        if (here) [now, limit] = [here.t, here.limit];
        else now = moment.t - 0.0001;
        showStatus("held");
        showCounts();
        return requestAnimationFrame(tick);
      }
      nextMoment++;
      const reachedBefore = story.current;
      showMoment(moment, false);
      if (story.current !== reachedBefore) heldFor = 0;
      const how = stopsAt(moment);
      if (how) return finish(how, moment);
    }
    showCounts();
    // The last step of the story gets its time too, before the script goes on.
    if (now >= endOf(step)) {
      if (heldEnough()) return finish("end");
      now = endOf(step);
      showStatus("held");
    }
    requestAnimationFrame(tick);
  };

  const resume = () => {
    running = true;
    lastTick = null;
    requestAnimationFrame(tick);
  };

  // ---- The next step (next-step.js): what the one button says at this moment, the quieter
  // buttons beside it, and the line that says what is happening and what a press will do.
  //
  //   the base run, playing or ended    "Run the first scenario"
  //   a scenario, not started           its own first action
  //   the recording waits               the main answer, and the other answers beside it
  //   a scenario is playing             no button: "Playing", with Pause
  //   a scenario has ended              "Run the next scenario", with its name in small words
  //   scenario 5 has ended              "Back to the base run", and a quiet link to the numbers
  const after = PATH[PATH.indexOf(one) + 1] ?? null;
  const onward = () => (after ? start(after, { byPress: true, run: true }) : start(BASE, { byPress: true }));
  // The buttons a script offered that answer it: not a link, not one that only opens a pop-up.
  const answersOf = (buttons) => buttons.filter((button) => button.look !== "quiet" && !button.href && !button.open && !button.go);
  // A script's button as a quieter button beside the next step.
  const quieter = (button, onPress) => ({ label: button.label, href: button.href ?? null, press: button.open ? () => openPart(button.open) : button.go ? button.go : () => onPress(button.key) });

  const showNext = () => {
    const phase = document.documentElement.dataset.phase;
    const words = WORDS.step;
    const more = (ending?.more ?? []).map((button) => quieter(button, ending.press));
    const isTurn = Boolean(pending) && !playing;
    document.documentElement.dataset.turn = String(isTurn);
    if (one === BASE && (phase === "playing" || phase === "ended")) {
      // The base run: the next step is the first scenario, while it plays and once it rests.
      next.show({ label: words.first, sub: after.claim, press: onward, others: more, playing: phase === "playing", paused: !running, what: phase === "playing" ? words.base.what : atEnd ? words.base.shown : words.base.rests, does: words.base.does(after) });
    } else if (phase === "playing") {
      next.show({ label: null, playing: true, paused: !running, what: running ? words.playing : words.paused });
    } else if (phase === "ended") {
      const numbers = { label: WORDS.numbers, href: WORDS.overview };
      next.show({ label: after ? words.next : words.back, sub: after?.claim ?? null, press: onward, others: after ? more : [numbers, ...more], what: after ? words.ended(one) : words.last(one), does: after ? words.runs(after) : words.toBase, last: !after });
    } else if (pending) {
      // The recording waits for the visitor: the first answer is the next step.
      const [first] = answersOf(pending.buttons);
      const others = pending.buttons.filter((button) => button !== first).map((button) => ({ ...quieter(button, pending.press), answer: answersOf(pending.buttons).includes(button) }));
      const does = phase === "before" ? words.starts(first.label) : (pending.note ?? words.answers(first.label));
      // With reduced motion nothing has started by itself: one quiet line says why (`still`).
      next.show({ label: first.label, press: () => pending.press(first.key), others, turn: true, what: phase === "before" ? (one === BASE ? words.base.ready : words.ready(one)) : words.waits, does, still: phase === "before" && reducedMotion.matches });
    } else next.show({ label: null, what: words.loading });
    player.paint({ playing: isGoing() });
    player.place();
  };

  // Does the recording hold a wait that the player runs through?
  const hasWaits = () =>
    recording.steps.some((step) => {
      const own_ = recording.moments.filter((moment) => moment.t >= step.from && moment.t < step.until);
      const asked = own_.findIndex((moment) => moment.request);
      return own_.slice(0, asked < 0 ? own_.length : asked + 1).some((moment, index, list) => index > 0 && moment.t - list[index - 1].t > QUIET_SECONDS);
    });

  // The one button that is Play or Pause (every copy of it calls this).
  //   while Auto next counts down   it pauses the countdown, and lets it go on
  //   while the recording plays     it pauses, and plays on
  //   at the ending                 it plays the same one again
  //   while the recording waits     it presses the one answer there is. Where the visitor has a
  //                                 choice (approve or reject), it leads up to that choice
  const toggle = () => {
    if (next.auto.counting) return next.togglePause();
    if (playing) {
      if (running) running = false;
      else resume();
      showStatus(running ? "playing" : "paused");
      return showNext();
    }
    if (document.documentElement.dataset.phase === "ended") return start(one, { byPress: true, run: true });
    const answers = answersOf(pending?.buttons ?? []);
    if (answers.length === 1) return pending.press(answers[0].key);
    line.scrollIntoView({ block: "center", behavior: reducedMotion.matches ? "auto" : "smooth" });
    next.root.querySelector(".next-step")?.focus({ preventScroll: true });
  };
  againButton.hidden = true;
  againButton.onclick = () => start(one, { byPress: true, run: true });

  const real = {
    system,
    map: NO_MAP,
    scenario: one,
    // True when the base run is to be shown at its end, with nothing playing (see `start`).
    atEnd,
    steps,
    // A script may want to know when a step's state changes: stage.onSteps = () => ...
    onSteps: null,
    get recording() {
      return recording;
    },
    get now() {
      return now;
    },
    step: (index) => recording.steps[index],

    async loadScene(name, options) {
      scenes[name] = scenes[name] ?? (await loadScene(name, options));
      return scenes[name];
    },
    loadMore,

    // `switched` says that the visitor's answer plays a recording of its own: the line says so once.
    use(newRecording, { upTo = BEFORE, switched = false } = {}) {
      // The line says so for as long as that recording's step plays.
      lineLead = switched && recording && newRecording !== recording ? WORDS.switched : null;
      recording = newRecording;
      playing = null;
      running = false;
      nextMoment = 0;
      waits = hasWaits();
      const bars = barsOf(recording);
      marks = marksOf(recording);
      holds = instantHolds(recording);
      sysBars = systemBarsOf(recording);
      usedParts = new Set(sysBars.flatMap((bar) => [bar.row, ...bar.also]));
      total = Math.max(recording.info.seconds ?? 0, ...bars.map((bar) => bar.to));
      // The groups' chart: each step's time goes to the group of its own part, once. A stretch
      // that only lights a card (the whole loop, Temporal under it) claims no time.
      const blockOf = (part) => BLOCKS.find((block) => block.parts.includes(part))?.id;
      const blockBars = groupBarsOf(recording, blockOf);
      const silent = Object.fromEntries(BLOCKS.filter((block) => !blockBars.some((bar) => bar.row === block.id) && block.parts.some((part) => usedParts.has(part))).map((block) => [block.id, WORDS.noTime]));
      // Both time charts share one scale, so a group's bar stands under the box it worked for.
      chart.set(bars, { basis: [...bars, ...blockBars], marks });
      // One run on its own plays inside Agent writes. The chart then has one row per step of that run.
      showChart(isLoneRun(recording) ? loneChartOf(recording, marks) : chart);
      blockChart.set(blockBars, { basis: [...bars, ...blockBars], marks, silent });
      // A hair before `upTo`: what happens at that very time (the visitor's own next action) is not shown yet.
      jumpTo(upTo - 0.001);
      document.documentElement.dataset.recording = recording.name;
      chain.select(pressedBox);
      chart.select(pressedBox);
      showRecordingLabel();
      // The base run lights three boxes. One sentence over the chain says why the rest stay quiet.
      const lit = isBaseRun(recording) ? BOXES.filter((box) => chainAt(recording, Infinity).boxes[box.id].look !== "apart").length : 0;
      chainNote.hidden = !lit;
      chainNote.textContent = lit ? WORDS.baseChain(lit, BOXES.length) : "";
      showLevels(true);
    },

    // What the scenario adds to the ten parts of the whole system:
    //   parts  [{ id, says, open, ready, touched, shows }]  by the part's id
    //   route  (id, model) => a part's id: the scenario's own rule for where a thing of the recording shows
    simple({ parts = [] } = {}) {
      added = Object.fromEntries(parts.filter((one) => typeof one !== "string").map((one) => [one.id === "published" ? "spec" : one.id, one]));
      showLevels(true);
    },

    say,
    show(...elements) {
      evidence.replaceChildren(...elements.flat().filter(Boolean));
    },
    figure: (value, words) => el("p", { class: "figure-line" }, el("strong", { text: value }), ` ${words}`),
    dollars,
    lit() {},
    // A script may ask for a speed of its own before its first play (a very short recording
    // plays as fast as it happened). The visitor's own choice, made after that, stays.
    speed(wanted) {
      player.ask(wanted);
    },
    more: (label, element) => drawer(label, element),
    openPart,
    // Something is loading: say so on the line, and take the buttons away until the next ask.
    busy(words = WORDS.loading) {
      say(words);
      [pending, ending] = [null, null];
      showNext();
    },

    // Offer buttons and wait for the visitor. Each button is { key, label, look, href, open }:
    // `look` is "main" (the default), "outline" or "quiet". The first main one is the next-step
    // button. The others sit beside it as quieter buttons. A button with `open` (a part's id)
    // opens that part's pop-up, and the wait goes on.
    // `note` is one small line. Before the visitor has acted it is the recording's honest line, and
    // it goes behind "About this recording". While the recording waits for an answer, it says what
    // the answers do: it is the second half of the line beside the next-step button.
    // `phase` is "before" (the default the first time) or "waiting".
    ask(buttons, { note = null, phase = null } = {}) {
      setPhase(phase ?? (firstScreen ? "before" : "waiting"));
      const isBefore = document.documentElement.dataset.phase === "before";
      showStatus(isBefore ? "before" : "waiting");
      if (isBefore && note) recordedNote = note;
      showLevels(true);
      showCounts();
      return new Promise((resolve) => {
        const press = (key) => {
          firstScreen = false;
          pending = null;
          resolve(key);
        };
        [pending, ending] = [{ buttons, press, note: isBefore ? null : note }, null];
        // The first action is pressed by the page itself: the base run starts at once, and so
        // does a scenario the visitor asked to run ("Run the next scenario").
        const [first] = answersOf(buttons);
        if (isBefore && runAtOnce && first) {
          runAtOnce = false;
          return press(first.key);
        }
        runAtOnce = false;
        showNext();
        session.onFirstScreen?.();
        session.onFirstScreen = null;
      });
    },

    // Play one of the visitor's steps: from their action until the system has answered.
    // `lines(moment)` may give the line's words for a moment as it is shown.
    // `stopAt(moment)` may stop the step early, at a moment the script wants the visitor to see.
    // `from` starts the step later than its own start (to carry on after such an early stop).
        // `atOnce` shows the step's end with nothing playing.
    // It gives back { stopped, moment }: "request" (a person is asked), "asked" (stopAt said so) or "end".
    play(index, { lines = null, stopAt = null, from = null, atOnce = false } = {}) {
      firstScreen = false;
      pending = null;
      const step = recording.steps[index];
      setPhase("playing");
      [pending, ending] = [null, null];
      againButton.hidden = false;
      // A step that ended before this press needs no more time on the screen.
      heldFor = Infinity;
      // One run of the agent on its own plays inside Agent writes: that box opens by itself when
      // the run starts to play. Not before: when the page opens, nothing is open (task 014).
      // Not on a phone (task 014d): there an opened box fills the screen, so a box opens only
      // when the visitor presses it. The run's five steps still play on the time chart, and
      // the line under the chain says the box that works now.
      if (isLoneRun(recording) && !pressedBox && !openedAlone && !phone.matches) {
        openedAlone = true;
        pressedBox = "agent";
        chain.select(pressedBox);
        chart.select(pressedBox);
        showLevels(true);
      }
      return new Promise((done) => {
        playing = { step, lines, stopAt, done };
        if (from === null) jumpTo(step.from);
        session.onFirstScreen?.();
        session.onFirstScreen = null;
        if (instant || atOnce) {
          // Nothing plays: the page goes straight to where this step stops. That is for the
          // base run shown at its end (`atOnce`), and for the checks (`instant`).
          while (nextMoment < recording.moments.length && recording.moments[nextMoment].t < endOf(step)) {
            const moment = recording.moments[nextMoment++];
            now = moment.t;
            showMoment(moment, true);
            story.see(moment);
            const words = lines?.(moment);
            if (words) say(words);
            const how = stopsAt(moment);
            if (how) return finish(how, moment);
          }
          return finish("end");
        }
        showStatus("playing");
        resume();
        showNext();
      });
    },

    // The ending: what just happened, one figure, and quieter buttons. The next-step button
    // leads on by itself: to the next scenario, or back to the base run after the last one.
    // `more` is a list of quiet buttons { key, label } or { label, open }. It gives back the key of the one pressed.
    end({ words, figure = null, more = [] } = {}) {
      setPhase("ended");
      showStatus("ended");
      if (words) say(words);
      real.show(figure);
      story.finish();
      showCounts();
      showLevels(true);
      // It has been seen to an end: its place on the path gets its tick.
      seen.add(one.id);
      showPath(one);
      return new Promise((resolve) => {
        [pending, ending] = [null, { more, press: resolve }];
        showNext();
        session.onFirstScreen?.();
        session.onFirstScreen = null;
      });
    },
  };

  // The script gets the stage through a switch: once the visitor has picked another one,
  // whatever the old script still asks of its stage does nothing.
  stage = new Proxy(real, {
    get: (target, key) => (ended ? NOTHING : target[key]),
    set: (target, key, value) => {
      if (!ended) target[key] = value;
      return true;
    },
  });

  session = {
    stage,
    onFirstScreen: null,
    pressBox,
    openCard,
    openStep,
    toggle,
    // Auto next was switched, paused or has pressed: the Play or Pause button and the status follow.
    repaint() {
      player.paint({ playing: isGoing() });
      player.place();
    },
    get ended() {
      return ended;
    },
    // The visitor picked another one: this one stops where it is. If any of it has played,
    // the visitor has seen it: its place on the path gets its tick.
    end() {
      if (!firstScreen) seen.add(one.id);
      ended = true;
      running = false;
      playing = null;
    },
  };
  return session;
}

// Call `then` once a pop-up has drawn its view. inside.js marks the dialog with data-drawn when it has.
function whenDrawn(dialog, then) {
  if (dialog.dataset.drawn === "true") return then();
  const watcher = new MutationObserver(() => {
    if (dialog.dataset.drawn !== "true") return;
    watcher.disconnect();
    then();
  });
  watcher.observe(dialog, { attributes: true, attributeFilter: ["data-drawn"] });
}

// ---- The start: what the address asks for.
//   no scenario in it    the base run, which starts at once. With reduced motion it does not
//                        start by itself: the page shows it at its end
//   ?scenario=3          that scenario, selected and waiting for its first action
//   ?stop=4              an old address: the old first one is the base run, the old second to
//                        sixth are scenarios 1 to 5. The address is put right
//   ?box=detect, ?part=langsmith   that box or part opens at once. With no scenario named it
//                        opens on the base run at its end, so it has its result in it
//   #whole-system        scroll to the whole system

// A link on the page itself that names a scenario opens it here, with no new page.
document.addEventListener("click", (event) => {
  const link = event.target.closest?.('a[href^="?scenario="]');
  if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey) return;
  event.preventDefault();
  start(askedFor(new URLSearchParams(link.getAttribute("href").slice(1))), { byPress: true });
  pathNav.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "auto" : "smooth" });
});

const first = askedFor(asked) ?? BASE;
if (asked.has("stop")) {
  // An old address is put right: the scenario first, then whatever else it named (a box, a part).
  asked.delete("stop");
  const rest = asked.toString();
  const search = [first.number ? `scenario=${first.number}` : "", rest].filter(Boolean).join("&");
  history.replaceState(null, "", `${location.pathname}${search ? `?${search}` : ""}${location.hash}`);
}
start(first, { atEnd: instant || asked.has("box") || asked.has("part"), wait: reducedMotion.matches })
  .then(() => {
    if (asked.get("box") && BOXES.some((box) => box.id === asked.get("box"))) current?.pressBox(asked.get("box"));
    // A part of the whole system, by its id in the data (?part=langsmith): its pop-up opens.
    const part = asked.get("part");
    if (part && blocks?.card(part)) {
      blocks.card(part).scrollIntoView({ block: "center" });
      current?.openCard(part, blocks.card(part));
    }
    if (location.hash === `#${WHOLE}`) document.getElementById(WHOLE).scrollIntoView();
  })
  .then(markReady, showProblem);
