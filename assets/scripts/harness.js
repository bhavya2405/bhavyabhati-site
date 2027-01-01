// The page "Watch it run": one chain of boxes, and the situations that play on it (task 010,
// task 011). It is at projects/agent-ops-harness/run/. The project's first page is its
// overview (harness-overview.js), which holds the six numbers and their limits (task 012).
//
// Until task 010 this was a tour of six stops, each on its own screen. Now it is one page,
// and nothing on it moves. Its rows, from top to bottom, always in this order:
//   the header          on every page of the site (header.js)
//   the title           and one sentence
//   the situations      one button each: a control. Pressing one plays that situation's
//                       recording. A situation with a choice inside it (which failure, which
//                       attack page) has that choice as a small control in the row under them
//   the line            what is happening now, in one plain sentence, and the visitor's buttons
//   the chain           the heal loop, box by box: the harness's own picture of itself
//                       (chain.js, loop-chain.js). In its corner, one small Legend button
//   the time chart      one bar per recorded step of each box (timechart.js). For one run
//                       on its own: one row per step of that run, and no empty row
//   the opened box      level 2: press a box and it opens here, as the same picture one level
//                       down (level2.js). Its buttons open level 3: the views the site already has
//   the whole system    every part as a small card in its block (system-blocks.js), and one
//                       time row per block. Pressing a card opens its pop-up
//   the mini player     a thin bar that stays under the header once the chain is out of the
//                       window (player.js)
// Only what belongs to the situation on screen is on this page.
//
// What the page shows is never set by hand. The chain, both time charts, the cards and every
// "who" symbol are read from the recording at the clock's time, by loop-chain.js. Its rule:
// every light, bar, symbol and number is one recorded event of the one recording on screen.
// This file only keeps the clock, and gives a situation's script its stage.
//
// Each situation is its own small script in stops/ (stop-1.js to stop-6.js). A script reads
// like the story of its situation: say a line, wait for the visitor's button, play a step of
// a recording, say what happened. This file gives it the stage to do that on: the `stage`
// object made in `makeStage` below. The scripts are the ones the tour had, so every ending
// that played there still plays here.
//
// The page never decides what happens. The visitor's buttons choose which recording plays,
// and the recording's own events drive the chain, the time chart and the map.
//
// Front-end ideas used here, in plain words:
// - `requestAnimationFrame(tick)` asks the browser to call `tick` before it next draws the
//   screen, about 60 times a second. The player uses it as its clock.
// - `URLSearchParams` reads the part of the address after the question mark (?stop=3).
// - `aria-live` marks a line that a screen reader reads out when its text changes.
// - A `Promise` is a result that arrives later. `await stage.ask(...)` waits, without
//   freezing the page, until the visitor has pressed a button. It is the same idea as
//   `await` in Python's asyncio.
// - `import("./stops/stop-3.js")` loads a script file when it is needed, not when the page loads.
// - A `Proxy` stands in front of an object and sees every use of it. Here it switches a
//   situation's stage off when the visitor picks another situation: the old script may still
//   be waiting for something, and whatever it then asks of its stage does nothing.

import { drawChain, legendButton, stateMark, whoMark, STATES, WHO } from "./chain.js";
import { count, countOf, dollars, el, getJson, markReady, seconds, showProblem } from "./dom.js";
import { icon } from "./icons.js";
import { openInside } from "./inside.js";
import { drawLevel2 } from "./level2.js";
import { BOXES, BRANCH, RETURNS_TO, barsOf, chainAt, changeWords, groupBarsOf, insideOf, instantHolds, isLoneRun, marksOf, runsSoFar, statesAt, stepsOf, systemBarsOf } from "./loop-chain.js";
import { MAP_PARTS } from "./part-words.js";
import { PARTS } from "./parts.js";
import { makePlayer } from "./player.js";
import { loadMore, loadScene } from "./scene.js";
import { openSheet, openUnder } from "./sheet.js";
import { STOPS, stopAddress } from "./stops.js";
import { boxOfStep, makeStory, plainLine } from "./story-steps.js";
import { BLOCKS, PART_ICONS, drawSystem } from "./system-blocks.js";
import { plainTerms, withTerms } from "./terms.js";
import { drawTimeChart } from "./timechart.js";
import { timeOfDay, toolName } from "./views/shared.js";

// How fast a situation plays at first, against real time. The visitor can choose (player.js).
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

// A main button that has just appeared ignores presses for this long, in milliseconds. A new
// button appears where the last one was, so the second half of a double click would land on it.
const ARM_MS = 400;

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
  situations: (situations) => `${countOf(situations, "situation")}. Press one to play it.`,
  own: "Only in this situation",
  line: "What is happening now",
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
  wholeChart: "Which group was busy when",
  wholeDo: "This situation's button",
  status: { before: "Ready to play", playing: "Playing", paused: "Paused", quiet: "A wait, played fast", held: "Holding on this step", waiting: "Your turn", ended: "Ended" },
  again: "Play it again",
  of: (now, total) => `${now} of ${total}`,
  next: (claim) => `Next: ${claim}`,
  numbers: (numbers) => `See the ${numbers} numbers, on the overview`,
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
// The ten parts the situations' scripts know by name (part-words.js), and the card each one is now.
const CARD_OF = { docs: "fake-docs-site", api: "fake-api", agent: "agent", spec: "versions-rollback", routine: "heal-loop", stronger: "escalation", records: "run-log", notes: "notes-tips", alerts: "alert-catcher", reviewer: "heal-review" };

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const main = document.querySelector("main.harness");

// ---- The frame: every row of the page, built once. A situation only fills them.

// The six situations.
const situationButtons = STOPS.map((stop) => {
  const button = el("button", { type: "button", class: "situation control", "aria-pressed": "false" }, el("span", { class: "situation-number", text: String(stop.number) }), el("strong", { text: stop.claim }), el("span", { class: "situation-does", text: stop.does }));
  button.addEventListener("click", () => start(stop.number, { byPress: true }));
  return button;
});
// A situation's own controls, in a row that is there on every situation and empty where it has none.
const ownLabel = el("span", { class: "situation-own-label", text: WORDS.own, hidden: true });
const own = el("div", { class: "situation-own", role: "group", "aria-label": WORDS.own }, ownLabel);

// The line, what a situation shows under it, the visitor's buttons, and the replay's own controls.
const line = el("p", { class: "now-line", "aria-live": "polite", tabindex: "-1" });
// ("guide-change" is the name the situations' own stylesheets know this place by.)
const evidence = el("div", { class: "now-evidence guide-change" });
const actions = el("div", { class: "now-actions" });
const status = el("span", { class: "now-status" });
const clock = el("span", { class: "now-clock" });
const againButton = el("button", { type: "button", class: "quiet-button now-again", hidden: true }, icon("rotate-ccw"), el("span", { text: WORDS.again }));

// The replay's controls: Play or Pause and the four speeds beside the line, and the mini
// player under the header once the chain has left the window (player.js).
const loopPlace = el("section", { class: "loop", "aria-label": WORDS.chain });
const situationsNav = el("nav", { class: "situations", "aria-label": WORDS.situations(STOPS.length) });
const player = makePlayer({ usual: USUAL_SPEED, onToggle: () => current?.toggle(), watch: loopPlace, top: situationsNav, isActive: () => Boolean(current) });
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
const boxPanel = drawLevel2({ name: WORDS.box, onClose: () => current?.pressBox(null) });

// The whole system: the eight blocks with their small cards, and one time row per block.
// The blocks are drawn once the data is loaded (`start`), and every situation fills them.
const WHOLE = "whole-system";
const wholeTitle = el("h2", { id: WHOLE, tabindex: "-1" });
const wholeActions = el("div", { class: "whole-actions" });
const blocksPlace = el("div", { class: "whole-blocks" });
const blockChart = drawTimeChart({ name: WORDS.wholeChart, rows: BLOCKS.map((block) => ({ id: block.id, name: block.name, icon: block.icon })), note: WORDS.groupsOverlap });
const wholeSection = el(
  "section",
  { class: "whole", "aria-labelledby": WHOLE },
  el("header", { class: "whole-head" }, wholeTitle, el("p", { text: WORDS.wholeLine }), el("div", { class: "whole-do", role: "group", "aria-label": WORDS.wholeDo }, wholeActions)),
  blocksPlace,
  el("h3", { class: "whole-chart-name", text: WORDS.wholeChart }),
  blockChart.root,
);

situationsNav.append(el("ol", {}, situationButtons.map((button) => el("li", {}, button))), own);
loopPlace.append(el("div", { class: "loop-head" }, recordingLabel, legendButton(WORDS.kinds)), chain.root, el("h2", { class: "sr-only", text: WORDS.chart }), chart.root);
main.append(situationsNav, el("section", { class: "now", "aria-label": WORDS.line }, el("div", { class: "now-said" }, line, evidence), actions, controls), loopPlace, boxPanel.root, wholeSection);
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

// ---- Which situation plays.

// What the address asks for: ?stop=3, ?box=detect, ?part=langsmith.
const asked = new URLSearchParams(location.search);
let current = null; // the situation on the page: what makeStage gave back
let turn = 0; // counts the situations started, so a slow load of an old one is dropped
let system = null;
let blocks = null; // the eight blocks of the whole system (system-blocks.js)

// What a stage that was switched off gives back for anything asked of it: something that can
// be called, read and waited for, and that never answers. So an old script stops quietly.
const NOTHING = new Proxy(function () {}, { get: (target, key) => (key === Symbol.toPrimitive ? () => "" : NOTHING), apply: () => NOTHING });

async function start(number, { byPress = false } = {}) {
  const mine = ++turn;
  const stop = STOPS.find((one) => one.number === Number(number)) ?? STOPS[0];
  current?.end();
  current = null;
  // The stylesheets can tell which situation this is: <html data-stop="3">. A situation's own
  // class ("stop-3") is set by its script, and taken off here when another one starts.
  const page = document.documentElement;
  page.dataset.stop = String(stop.number);
  for (const name of [...page.classList]) if (/^stop-\d$/.test(name)) page.classList.remove(name);
  situationButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(STOPS[index] === stop)));
  document.title = `agent-ops-harness: ${stop.claim.toLowerCase()}`;
  if (byPress) history.replaceState(null, "", stopAddress(stop.number));
  // Everything a situation fills is emptied.
  actions.replaceChildren();
  wholeActions.replaceChildren();
  evidence.replaceChildren();
  own.replaceChildren(ownLabel);
  ownLabel.hidden = true;
  lineLead = null;
  boxPanel.show(null);
  chain.select(null);
  chart.select(null);
  showChart(chart);
  player.reset();
  setPhase("loading");
  say(WORDS.loading);

  main.setAttribute("aria-busy", "true");
  try {
    if (!system) {
      system = await getJson("harness/system.json");
      blocks = drawSystem(system, { onPress: (id, button) => current?.openCard(id, button) });
      blocksPlace.replaceChildren(blocks.root);
      wholeTitle.textContent = WORDS.whole(blocks.count.parts, blocks.count.blocks);
    }
    const { default: play } = await import(`./stops/${stop.file}.js`);
    if (mine !== turn) return;
    current = makeStage(system, stop);
    const firstScreen = new Promise((resolve) => (current.onFirstAsk = resolve));
    const whole = play(current.stage);
    const own_ = current;
    whole.catch((error) => own_.ended || showProblem(error));
    // The page is "ready" when the situation has drawn its first screen: when it first waits.
    await Promise.race([firstScreen, whole]);
    if (byPress && mine === turn) line.focus({ preventScroll: true });
  } finally {
    if (mine === turn) main.removeAttribute("aria-busy");
  }
}

function setPhase(phase) {
  document.documentElement.dataset.phase = phase;
}

// The map of ten tiles that the tour had is gone (task 010). A situation's script may still
// tell it things (`stage.map.setStatus(...)`): this stands in its place and does nothing. What
// the page shows now is read straight from the recording, by loop-chain.js.
const NO_MAP = new Proxy({}, { get: (target, key) => (key === "full" || key === "simple" ? NO_MAP : () => undefined) });

// ---- The stage: what a situation's script can do. Every situation uses the same one.
//
//   stage.loadScene(name, { only })     load a scene's recordings (scene.js). `only` names the ones to load now
//   stage.loadMore(scene, name)         load one more recording of that scene
//   stage.use(recording, { upTo })      put a recording on the page. `upTo` shows everything before that time, at once
//   stage.simple({ parts, route })      what the situation adds to the ten parts of the whole system: its own words
//                                       for a part, its own way to open one
//   stage.steps                         the story's steps (story-steps.js): set(list), add(list), upTo(count), rest()
//   stage.say(words)                    the line
//   stage.show(...elements)             the small place under the line: a change, a figure, a note. No argument empties it
//   stage.figure(value, words)          one large number with a few words, for stage.show
//   stage.lit(zone)                     which world of the map is lit: "world", "system", "people" or "all"
//   await stage.ask(buttons, options)   put buttons beside the line and wait for a press. Gives back the pressed button's key
//   await stage.play(index, options)    play one of the visitor's steps of the recording. Gives back how it stopped
//   await stage.end(options)            the situation's ending: the line, a figure, the way on, and quieter buttons
//   stage.more(label, element)          something of the situation's own, one press away: a small control in the row
//                                       under the six buttons. It opens `element` in a sheet. Gives back
//                                       { open(), close(), isOpen(), rename(words), button }
//   stage.busy(words)                   something is loading: the line says so and the buttons go away
//   stage.openPart(id, { pick })        open a part's pop-up. `pick(dialog)` may choose something in it once it is drawn
//   stage.map                           the map (joinMaps): setStatus, setFlag, setLight ...
//   stage.recording, stage.now          the recording on the page and its clock, in seconds
//   stage.step(index)                   that step of the recording: { from, until }
function makeStage(system, stop) {
  const scenes = {};
  let ended = false; // true once the visitor has picked another situation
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
  let pending = null; // while the situation waits for the visitor: its buttons, and how to press one
  let added = {}; // what the situation adds to the ten parts its script names (stage.simple)
  let levelsAt = 0; // when the opened boxes were last brought up to date
  let recordedNote = null; // the recording's honest line, from the situation's script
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

  // What a situation's script says about one of the ten parts it names, with what it added.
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
  // A step may have a record of its own, which its situation draws: a sheet, with the words
  // for its button (`record: { open, label }`). It is a way down from the step's box and from
  // the cards of its parts, once the step is reached. (Situation 6: "Show why it was called in".)
  const ownRecords = (steps) => steps.filter((step) => step.record?.open && step.record.label).map((step) => ({ label: step.record.label, onPress: step.record.open })).filter((one, index, all) => all.findIndex((other) => other.label === one.label) === index);

  // ---- Level 2: the opened box of the chain, and the opened part of the whole system.

  const firstSentence = (words) => String(words ?? "").match(/^.*?[.!?](?=\s|$)/)?.[0] ?? String(words ?? "");
  const isOf = (box) => (box.is ? firstSentence(system.parts.find((part) => part.id === box.is)?.what_it_does) : box.isWords);
  const openStep = (open, button) => (open.open ? open.open(button) : openPart(open.part, { pick: open.pick }));

  const thingOfBox = (id) => {
    const box = BOXES.find((one) => one.id === id);
    const at = chainAt(recording, now, limit).boxes[id];
    const inside = insideOf(id, recording, now, limit);
    const reached = at.state !== "none" || Boolean(at.words);
    // The spec of this recording may open in the situation's own way (the spec one run wrote).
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
      empty: reached ? null : WORDS.notReached,
      records: [...ownSpec, ...ownRecords(stepsOfBox(id)), ...box.opens.map(([part, label]) => ({ label, onPress: () => openPart(part) }))],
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

  // ---- A situation's own controls: a small button in the row under the six situations.
  // It opens the situation's own piece (a chooser, a table) in a sheet over the page.
  const drawer = (label, element) => {
    const name = el("span", { text: label });
    const button = el("button", { type: "button", class: "quiet-button situation-own-button", "aria-haspopup": "dialog" }, name, icon("maximize-2"));
    let sheet = null;
    const open = ({ scroll = true } = {}) => {
      // A piece that the tour opened by itself under the page is one press away here.
      if (!scroll || sheet || ended) return;
      sheet = openUnder({ icon: "list", name: WORDS.own, question: name.textContent, body: element, opener: button });
      sheet.dialog.addEventListener("close", () => (sheet = null), { once: true });
    };
    const close = () => sheet?.close(true);
    button.addEventListener("click", () => open());
    ownLabel.hidden = false;
    own.append(button);
    return { button, block: element, rename: (words) => (name.textContent = words), open, close, isOpen: () => Boolean(sheet) };
  };

  // ---- The player.

  // One moment of the recording has been reached. While it plays, the moment may start a step
  // of the story, and the situation may have words for it. What the page shows is not set
  // here: the chain, the charts and the blocks are read from the recording at the clock's time.
  const showMoment = (moment, quietly) => {
    if (quietly) return;
    story.see(moment);
    const words = playing?.lines?.(moment);
    if (words) say(words);
  };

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
      playing: Boolean(playing) && running,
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
    // The last step of the story gets its time too, before the situation goes on.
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

  // A button. A main button ignores presses for a moment after it appears (see ARM_MS).
  const button = ({ label, look = "main", href = null }, onPress) => {
    const className = look === "main" ? "button" : look === "outline" ? "button outline" : "quiet-button";
    const one = href ? el("a", { class: className, href, text: label }) : el("button", { type: "button", class: className, text: label });
    if (look !== "quiet" && !firstScreen) arm(one);
    one.addEventListener("click", (event) => {
      if (one.hasAttribute("data-arming")) return event.preventDefault();
      if (!href) onPress();
    });
    return one;
  };

  // Put buttons in their place: the main ones in a row, the quiet ones after them, one small line under them.
  const offer = (buttons, note, onPress) => {
    // A button with `open` opens that part's pop-up, one with `go` does something of the
    // page's own, and the wait goes on. Any other button ends the wait.
    const press = (one) => () => (one.open ? openPart(one.open) : one.go ? one.go() : onPress(one.key));
    const made = buttons.map((one) => ({ ...one, element: button(one, press(one)) }));
    const loud = made.filter((one) => one.look !== "quiet").map((one) => one.element);
    const quiet = made.filter((one) => one.look === "quiet").map((one) => one.element);
    actions.replaceChildren(el("div", { class: "now-buttons" }, loud, quiet), note ? el("p", { class: "now-note", text: note }) : "");
    // The main buttons once more, in the head of the whole system: a press does the same thing.
    wholeActions.replaceChildren(...buttons.filter((one) => one.look !== "quiet").map((one) => button(one, press(one))));
  };

  // Does the recording hold a wait that the player runs through?
  const hasWaits = () =>
    recording.steps.some((step) => {
      const own_ = recording.moments.filter((moment) => moment.t >= step.from && moment.t < step.until);
      const asked = own_.findIndex((moment) => moment.request);
      return own_.slice(0, asked < 0 ? own_.length : asked + 1).some((moment, index, list) => index > 0 && moment.t - list[index - 1].t > QUIET_SECONDS);
    });

  // The one button that is Play or Pause (both copies of it call this).
  //   while the recording plays     it pauses, and plays on
  //   before anything has played    it presses the situation's own button
  //   at the ending                 it plays the situation again
  //   while the situation waits     it presses the one button there is. Where the visitor has a
  //                                 choice (approve or reject), it leads up to that choice
  const toggle = () => {
    if (playing) {
      if (running) running = false;
      else resume();
      showStatus(running ? "playing" : "paused");
      return player.paint({ playing: running });
    }
    if (document.documentElement.dataset.phase === "ended") return start(stop.number, { byPress: true });
    const main_ = (pending?.buttons ?? []).filter((one) => one.look !== "quiet" && !one.href && !one.open && !one.go);
    if (main_.length === 1) return pending.press(main_[0].key);
    line.scrollIntoView({ block: "center", behavior: reducedMotion.matches ? "auto" : "smooth" });
    actions.querySelector("button, a")?.focus({ preventScroll: true });
  };
  againButton.hidden = true;
  againButton.onclick = () => start(stop.number, { byPress: true });

  const real = {
    system,
    map: NO_MAP,
    stop,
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
      showLevels(true);
    },

    // What the situation adds to the ten parts of the whole system:
    //   parts  [{ id, says, open, ready, touched, shows }]  by the part's id
    //   route  (id, model) => a part's id: the situation's own rule for where a thing of the recording shows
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
    // A situation may ask for a speed of its own before its first play (a very short recording
    // plays as fast as it happened). The visitor's own choice, made after that, stays.
    speed(wanted) {
      player.ask(wanted);
    },
    more: (label, element) => drawer(label, element),
    openPart,
    // Something is loading: say so on the line, and take the buttons away until the next ask.
    busy(words = WORDS.loading) {
      say(words);
      actions.replaceChildren();
      wholeActions.replaceChildren();
    },

    // Put buttons beside the line and wait for the visitor. Each button is { key, label, look, href, open }:
    // `look` is "main" (the default), "outline" or "quiet". A button with `open` (a part's id) opens
    // that part's pop-up, and the wait goes on.
    // `note` is one small line. Before the visitor has acted it is the recording's honest line, and
    // it goes behind "About this recording". While the situation waits for an answer, it says what
    // the answers do, and it sits under them.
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
        pending = { buttons, press };
        offer(buttons, isBefore ? null : note, press);
        session.onFirstAsk?.();
        session.onFirstAsk = null;
      });
    },

    // Play one of the visitor's steps: from their action until the system has answered.
    // `lines(moment)` may give the line's words for a moment as it is shown.
    // `stopAt(moment)` may stop the step early, at a moment the script wants the visitor to see.
    // `from` starts the step later than its own start (to carry on after such an early stop).
        // It gives back { stopped, moment }: "request" (a person is asked), "asked" (stopAt said so) or "end".
    play(index, { lines = null, stopAt = null, from = null } = {}) {
      firstScreen = false;
      pending = null;
      const step = recording.steps[index];
      setPhase("playing");
      actions.replaceChildren();
      wholeActions.replaceChildren();
      againButton.hidden = false;
      // A step that ended before this press needs no more time on the screen.
      heldFor = Infinity;
      // One run of the agent on its own plays inside Agent writes: that box opens by itself when
      // the run starts to play. Not before: when the page opens, nothing is open (task 014).
      if (isLoneRun(recording) && !pressedBox && !openedAlone) {
        openedAlone = true;
        pressedBox = "agent";
        chain.select(pressedBox);
        chart.select(pressedBox);
        showLevels(true);
      }
      return new Promise((done) => {
        playing = { step, lines, stopAt, done };
        if (from === null) jumpTo(step.from);
        if (reducedMotion.matches) {
          // With reduced motion nothing plays. The page goes straight to where this step stops.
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
      });
    },

    // The ending of the situation: what just happened, one figure, the way on, and quieter buttons.
    // `more` is a list of quiet buttons { key, label } or { label, open }. It gives back the key of the one pressed.
    end({ words, figure = null, more = [] } = {}) {
      setPhase("ended");
      showStatus("ended");
      if (words) say(words);
      real.show(figure);
      story.finish();
      showCounts();
      showLevels(true);
      const next = STOPS[stop.number] ?? null;
      const onward = next ? { label: WORDS.next(next.claim), go: () => start(next.number, { byPress: true }) } : { label: WORDS.numbers(STOPS.length), href: WORDS.overview };
      return new Promise((resolve) => {
        offer([onward, ...more.map((one) => ({ ...one, look: "quiet" }))], null, resolve);
        line.focus({ preventScroll: true });
      });
    },
  };

  // The script gets the stage through a switch: once the visitor has picked another
  // situation, whatever the old script still asks of its stage does nothing.
  stage = new Proxy(real, {
    get: (target, key) => (ended ? NOTHING : target[key]),
    set: (target, key, value) => {
      if (!ended) target[key] = value;
      return true;
    },
  });

  session = {
    stage,
    onFirstAsk: null,
    pressBox,
    openCard,
    openStep,
    toggle,
    get ended() {
      return ended;
    },
    // The visitor picked another situation: this one stops where it is.
    end() {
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

// Mark an element as just shown. Until the mark is taken off again, its presses are ignored (see ARM_MS).
function arm(element) {
  element.setAttribute("data-arming", "");
  setTimeout(() => element.removeAttribute("data-arming"), ARM_MS);
}

// ---- The start: the situation the address asks for (?stop=3), or the first one.
// An address may also open a box or a part at once: ?box=detect, ?part=routine.

// A link on the page itself that names a situation plays it here, with no new page.
document.addEventListener("click", (event) => {
  const link = event.target.closest?.('a[href^="?stop="]');
  if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey) return;
  event.preventDefault();
  start(new URLSearchParams(link.getAttribute("href").slice(1)).get("stop"), { byPress: true });
  document.querySelector(".situations").scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "auto" : "smooth" });
});

start(asked.get("stop") ?? STOPS[0].number)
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
