// Scenario 3: "It fails out loud." (It was stop 4 of the tour, and number 4 of six until task 014b.)
//
// Here the system is broken on purpose, and the visitor picks how. Two failures were recorded as
// scenes and play on the map:
//
//   "crash"      The worker (the process that runs the repair routine's steps) is set to exit right
//                after the agent's first run, as if it were killed. The routine itself is kept by
//                Temporal, the engine under it. The visitor starts a new worker, it carries on, and
//                no run of the agent is paid for twice.
//                step 0  three actions of the demo: start the worker that will die, add a field to
//                        the docs page, start the routine. It ends when the worker dies.
//                step 1  start a normal worker.
//   "guardrail"  One run of the agent with a scripted model that answers in text and forgets to
//                submit its spec. The agent's own code sends it back until it does. One step.
//
// The stop opens on the crash, with one sentence and one button. Two things are one press
// away, as quiet buttons in the foot (task 006):
//   "2 recorded failures"  the chooser: the crash, or the model that forgets to submit
//   "Results of all 102"   the catch table: every failure I made on purpose, as one light per
//                          case. A light opens its recorded detail (catch-detail.js). The two
//                          failures of the map are in the table too, made again there with a
//                          scripted model, and the one the visitor chose is marked.
//
// What two fresh readers asked on this stop, and where the answer is now (task 007):
//   "What is a worker?"            the first sentence says it, and the word can be pressed
//   "Does it end at 'dies'?"       all eight keys of the crash are there from the start
//   "Who does each step?"          every key says who: the worker, a new worker, code ...
//   "Who restarts it?"             a small line beside "Start a new worker" says what did in the
//                                  recording. What production would do is in the panel's line
//                                  for "dies" (from data/harness/system.json, in plain words)
//   "Was the team told?"           the alerts part says "no card sent" while the worker is dead,
//                                  and the last step says what the one card does and does not say
//   "What was lost?"               "What the crash lost", a quiet button under the line: a short
//                                  sheet with what was kept and what was lost, each with a way
//                                  to the record where it can be seen
//   "Where is a red card?"         a failure that does send one opens from that sheet and from the
//                                  chooser. The other failure's ending has "If it never submits"
//   "Do real models forget too?"   the last step of the other failure says which one did, and in
//                                  how many runs, read from data/harness/models.json
//   "What do the lights mean?"     each group has a plain line, the legend says which lights are
//                                  failures and which are normal cases, and the line above the
//                                  lights says a case's page change in the table's own plain words
//
// Every run number, version, count and time on this stop is read from the recording or from the
// catch table. Only the plain words in WORDS and GROUPS are written here.
//
// `stage` is made in tour.js, which lists what it can do. scenario-2.js is the pattern.
//
// Front-end ideas used here, in plain words:
// - `Promise.race([a, b])` waits for whichever of two things happens first: here a press on the
//   band's button, or another pick in the chooser.
// - A step of the story may ask for more time on the screen (`hold`, in milliseconds): the
//   player in tour.js then keeps the replay on it that long, so its line can be read.
// - "Roving tabindex": of the many lights only one can be reached with the Tab key, and the arrow
//   keys move between them. So the keyboard passes the whole table in one step.
// - A word written as [[worker]] or [[temporal|Temporal]] becomes a word that can be pressed for
//   its one line. The lines are in terms.js, one file for the whole site.
// - A "regular expression" (new RegExp(...), /heartbeat/i) is a pattern to look for in a text.
//   `\b` in it means "the edge of a word", so "param_added" does not match inside a longer name.

import { catchEnd, catchLight, catchName, openCatchRow } from "../catch-detail.js";
import { count, dollars, el, getJson, seconds } from "../dom.js";
import { icon } from "../icons.js";
import { openSheet } from "../sheet.js";
import { term, withTerms } from "../terms.js";
import { nth } from "../views/shared.js";
import { alerts, changes, code, facts, notices, openSpecOf, parts, publishes, rewrites } from "./story.js";

const WORDS = {
  // The quiet button of an ending that plays the other recording. It says which failure that is.
  other: (pick) => `Play: ${pick[0].toLowerCase()}${pick.slice(1)}`,
  // The two quiet buttons of the foot. Both counts are read: the recordings of this stop, and the table's total.
  which: (recordings) => `${recordings} recorded failures`,
  everyFailure: (failures) => `Results of all ${failures}`,
  // A case of the catch table whose record holds a red card. It opens from the chooser and from "What the crash lost".
  redCard: "A failure that sends a red card",
  crash: {
    pick: "The worker dies mid-repair",
    before: "I kill the [[worker]], the program running the repair, after the agent's first run.",
    // The visitor's button plays a recording. Nothing is killed while they watch.
    // It names the action (task 014c): the recording starts a worker that exits right after the diagnosis, as if it were killed.
    action: "Kill the worker",
    // The honest line behind "Show what was recorded".
    note: "A recording of one repair on my test site, with the worker killed on purpose.",
    // The few words under each world's name on the map.
    story: { world: "a field is added", system: "its worker is killed mid-repair", people: "one card, after the repair" },
    // The button stands for three actions of the recording. This line says how the worker was made to die.
    started: "The recording starts a worker that is told to stop dead after the agent's first run. Then a field is added to the docs page.",
    died: "The [[worker]] is dead, halfway: the agent's first run is saved, the second run and the [[api-test|API test]] are still to do.",
    diedOtherwise: "The [[worker]] is dead, and the repair has stopped halfway.",
    // On the alerts, while the worker is dead: the recording has no card yet. And once the one card has come.
    noCard: "no card sent",
    oneCard: "one card sent",
    restart: "Start a new worker",
    // Beside that button: what the press stands for. The recording has it as one action, with its command.
    whoRestarts: "In the recording I started it with one command.",
    restarted: "A new worker starts. [[temporal|Temporal]] hands it the step that was cut off.",
    kept: "The cut-off step runs again and finds the first run's result already saved. So the agent is not run again for it.",
    // [the words for the whole system, the same in three words or fewer for the top map]
    keptStatus: ["first run's result found, not redone", "result kept"],
    // Pinned to the routine at the ending, so the crash can still be seen on the map.
    survived: "survived a crash",
    // The story's steps: who does each, and a line for the panel. The numbers in them are read from the records.
    steps: {
      changes: "A field is added to the docs page, and the [[repair-routine|repair routine]] starts.",
      notices: "The repair routine checks the page and finds the change.",
      // `found` is the diagnosis in the decision's record: { run, diagnosis, in_plain_words }.
      rewrites: (found) => `The agent's first run (run ${found.run}) reads the changed page and writes a new spec. Code compares it with the live spec and names the change (diagnosis ${found.diagnosis}): ${found.in_plain_words}.`,
      rewritesOtherwise: "The agent's first run reads the changed page and writes a new spec. Code names the change.",
      // `supervised` is true when the worker's own line in data/harness/system.json says that production
      // would run "several supervised copies". That is said here in plain words.
      dies: (supervised) => `The worker stops before it can report its step as done to [[temporal|Temporal]], an open-source program that keeps the list of finished steps.${supervised ? " In production several copies would run, and one that dies would be restarted without a person." : ""}`,
      // `kept` is read from Temporal's history and the decision's record (whatWasKept, below).
      resumes: (kept) =>
        `A new worker starts at once. [[temporal|Temporal]] ${kept.byHeartbeat ? "waits until the dead one has been silent for too long, and " : ""}gives the new one the cut-off step ${seconds(kept.gap)} after the death. The first run's result is in the [[run-log|run log]], so that run is not done again.`,
      resumesOtherwise: "A new worker starts. [[temporal|Temporal]] hands it the routine where it stopped.",
      tests: "The agent's [[second-run|second run]] must agree with the first. Then code sends test requests to the [[api|API]] on my [[test-site|test site]].",
      publishes: (version) => `The change is safe and the test passed, so the new spec is published as version ${version}, with nobody asked. Each recording starts with a reset, which makes a version too.`,
      publishesOtherwise: "The new spec is published. No run of the agent was repeated.",
      // `title` is the card's own title. Whether it names the crash is read from the card's text.
      alerts: (title, namesTheCrash) => `The team gets one [[alert-card|card]]: "${title}".${namesTheCrash ? "" : " It does not mention the crash."}`,
      alertsOtherwise: "The team gets a card.",
    },
    ended: "A new worker carried on from the saved first run. The new spec is live.",
    endedOtherwise: "A new worker carried on where the dead one stopped.",
    // The one number is how many of the agent's runs were done again. `before` and `after` are counted from the runs' start times.
    figure: (before, after) => `agent runs paid for twice: ${before} ran before the crash, ${after} after.`,
    figureOtherwise: "agent runs in all.",
    // "What the crash lost": a quiet button under the line, at the pause and at the ending. It opens
    // a short sheet. Every number in it is read from the records. `kept` is whatWasKept, below.
    cost: {
      button: "What the crash lost",
      name: "The crash",
      question: "What was lost in the crash, and what was kept?",
      line: "One row for each thing the crash could have taken, read from the records of this recording.",
      kept: "kept",
      lost: "lost",
      routine: {
        name: "The repair routine",
        // Which half of the recovery is Temporal's, and which is my own code's (the next row).
        dead: "Temporal's part: it holds the routine, with every step it finished.",
        resumed: (kept) => `Temporal's part: it handed the cut-off step to the new worker ${seconds(kept.gap)} after the death, and the routine finished.`,
        door: "Temporal's record of the crash",
      },
      paid: {
        name: "AI work paid for twice",
        none: (kept) => `None. My code's part: every step first looks in the run log for its own earlier result. The cut-off step found the first run's (run ${kept.run}, diagnosis ${kept.diagnosis}).`,
        // `calm` and `crash` are the costs of two recordings: the same change without a crash (scenario 1), and this one.
        compare: (calm, crash) => ` The same change without a crash, in scenario 1, cost ${calm}. This recording cost ${crash}.`,
      },
      trace: { name: (which) => `The ${which} run's trace`, door: "Open the traces" },
      timings: { name: (which) => `The ${which} run's timings`, text: (have, all) => `${have} of its ${all} spans arrived. The worker died before it sent the others.`, door: "Open the timings" },
      log: { name: "The run log", text: (run, steps, cost) => `Run ${run} is whole in it: its ${steps} steps, its end and its cost, ${cost}.`, door: "Open the run log" },
      // The team's side. `kinds` is how many kinds of card the system can send, and none of them is about a worker.
      team: {
        name: "A card about the crash",
        silent: (kinds) => `None. The one card came after the repair and does not mention the crash. The system can send ${kinds} kinds of card, and none is about a dead worker.`,
        door: "The card that was sent",
      },
      // `scripted` is true when every one of those rows ran a scripted model.
      kills: { name: "Kills in the catch table", text: (scripted) => `Every kill I tested${scripted ? ", each with a scripted model. The crash you played is the one with a real model" : ""}. Press one for its record.` },
    },
    part: "temporal-server",
  },
  guardrail: {
    pick: "A model forgets to submit",
    before: "A [[scripted-model|scripted model]] writes a spec and forgets to hand it in, so code must send it back.",
    // The recording's own action: "Run the agent once on the normal docs page." (task 014c).
    action: "Run the agent once",
    note: "A recording of one run of the agent on my test site. The agent's code is the real code, and that is what this run tests: a script always does what is written.",
    story: { world: "the docs page, unchanged", system: "a scripted model forgets to submit", people: "no card is needed" },
    // One run on its own: the line says so, and that nothing on the page changes (task 011).
    started: "One run of the agent, with a scripted model in place of the AI. Nothing on the docs page changes.",
    // Each step: who does it, one word for its key, and the panel's line.
    steps: {
      answers: ["the scripted model", "answers", "The scripted model reads the page and writes a spec. Then it answers in plain text and does not hand the spec in."],
      // `used` and `most` are the run's own count of reminders and its limit.
      reminded: ["code", "reminds", (used, most) => `The model answered in text and handed nothing in. The agent's own code, not the model, sends it back to the [[submit-spec|submit tool]]: reminder ${used} of the ${most} a run may get.`],
      submits: ["the scripted model", "submits", "The script's next answer hands the spec in, and code [[accepted|accepts]] it."],
      // Added to that line: the real model that forgot most often, from the comparison of models in data/harness/models.json.
      realToo: ({ name, needed, runs }) => ` Real models forget too: when I compared models, ${name} needed a reminder in ${needed} of its ${runs} runs.`,
    },
    ended: "Code sent the model back, and the spec was [[accepted]].",
    // `never` is the table's row of a model that only ever answers in text: how it ended, in the row's own words.
    endedNever: (most, never) => ` A model that never submits is stopped after ${most} reminders${never.alert_fired ? ", with a card to the team" : ""}.`,
    endedOtherwise: "The recording has ended.",
    figure: (reminders) => (reminders === 1 ? "reminder, then it submitted." : "reminders, then it submitted."),
    // Under the ending's line: the record of the model that never submits, with the card it sent.
    // (The run itself opens from every step's "Show the agent's steps".)
    neverCard: "If it never submits",
  },
  // The honest line of a recording, behind "Show what was recorded": which model, by its name in the recording.
  model: { real: (names) => `The model is real: ${names}.`, scripted: (names) => `The model is a scripted model: ${names}.` },
  pick: {
    // The sheet's own title says how many there are: this small label only says what is chosen here.
    label: "Which failure",
    real: "real model",
    scripted: "scripted model",
    // `run` is the run's own time, where the recording is one run and nothing else.
    length: (time, run) => `a ${time} recording${run ? `, ${run} of it the run` : ""}`,
    more: (failures) => `Results of all ${failures} failures`,
  },
  catch: {
    eyebrow: "The catch table",
    title: "Every failure I made on purpose",
    caught: "[[planted-failure|failures made on purpose]], caught",
    falseAlarms: (normal) => `[[false-alarm|false alarms]] in ${normal} normal cases`,
    // The failures that sent no card: how many there are, and how many of them needed none. For the rest the table sets no number of cards.
    carded: (others, none) => `of those failures sent the team an [[alert-card|alert card]]. Of the other ${others}, ${none} needed none and the rest have no number set`,
    note: "Each light is one case, a failure or a page change I made on purpose, run once, with a [[scripted-model|scripted model]] wherever a model runs: press it for its record. Caught means the system did what it had to with it: how it ended, and the cards it sent.",
    // The way to the rows, right after that note: a reader who wants the table need not pass the lights.
    asTable: { to: "../failures/", words: "Read them as a table" },
    wall: "Every case of the catch table, by group",
    // `scripted` is true when the marked row ran a scripted model.
    marked: (scripted) => `Marked, the failure this scenario plays, made here${scripted ? " with a scripted model" : ""}:`,
    // The line above the lights, for one case. How it ended is the table's own word, set in the mono face after this one.
    ended: "ended",
    cards: (sent, needed) => (needed === null ? `${sent} ${sent === 1 ? "card" : "cards"} sent` : sent === 0 && needed === 0 ? "no card, none needed" : `${sent} of the ${needed} ${needed === 1 ? "card" : "cards"} it had to send`),
    page: (words) => `the page: ${words}`,
    // After each of these two comes the model's own name, in the mono face.
    scripted: "the model: scripted, plays",
    realModel: "the model:",
    noModel: "no model runs",
    // The legend: which lights are failures, and which are normal cases.
    kinds: { failure: "Failures and changes made on purpose:", normal: "Normal cases, nothing wrong:" },
    source: "Where these numbers come from",
    links: [
      { to: "../failures/", title: "Every failure, caught", line: "The same cases row by row, also by the cards they sent, the attack pages with a real model, and the models compared." },
      // The address ends in the id of one entry of data/harness/edge_cases.json, and the page opens it.
      { to: "../edge-cases/#a-card-could-be-lost-when-a", title: "What went wrong", line: "A row of this table did fail once: a card was lost when a worker was killed. That problem, and the others." },
    ],
  },
};

// A plain line for each group of the catch table, shown small beside the table's own name.
// A group this list does not know is shown by its name alone.
const GROUPS = {
  "Agent runs": "one run of the agent",
  "Drift detection": "in the table: Drift detection",
  Diagnosis: "naming what changed",
  Repair: "the second run and the API test",
  Approval: "approving a spec",
  Decision: "publish, ask a person, or do nothing",
  "Heal loop": "in the table: Heal loop",
  "Security: websites": "the websites the agent may open",
  "Security: attacks": "attack pages, and a scripted model that obeys them",
  "Security: subtle attacks": "attack pages that look like docs, same model",
  Temporal: "crashes, waits and retries, on a Temporal server",
  Reviews: "what a person's review teaches the system",
};

// Two groups have the code's names. This site has its own words for both, so those come first and
// the table's name is the small line under them (GROUPS). `term` is the word's id in terms.js:
// the name can be pressed for its one line.
const GROUP_NAMES = {
  "Drift detection": { term: "drift", words: "Noticing a changed page" },
  "Heal loop": { term: "repair-routine", words: "The whole repair routine" },
};

// The parts of the simple map that say something of their own on this stop.
// `onMap` is the short line a part that is new on this stop shows on the map itself.
const PARTS_HERE = {
  routine: "The program that repairs the spec. A [[worker]] process carries out its steps, and [[temporal|Temporal]] remembers each finished one.",
  alerts: "A stand-in for the team's chat, on my laptop. It gets each [[alert-card|alert card]], and [[alert-catcher|none of them]] went to a real chat tool.",
  alertsOnMap: "A stand-in for the team's chat.",
};

// The case of the catch table whose record has a red card with its text and its color: the docs
// page answers with an error, so nothing is known, and the team is told.
const RED_CARD_ROW = "heal-loop-heal-http-500-fake-good";

// How long the replay stays on a step whose line needs reading, in milliseconds. The two
// recordings pass these moments in a fraction of a second, too fast to read a line.
const HOLD_MS = 2200;

// The simple map of this stop. The crash shows the repair and the card to the team. The model
// that forgets is one run of the agent, with no routine around it: the docs page, the agent
// and the spec, as in the base run. A part the recording does not touch is left out (tour.js).
const hasNoRoutine = (recording) => recording.loops.length === 0;

export default async function scenario3(stage) {
  // Three more files answer one question each: the kinds of card there are, whether a real model ever
  // forgets to submit, and what the same change cost without a crash (scenario 1's recording).
  const [crash, guardrail, table, alertKinds, models, calm] = await Promise.all([
    stage.loadScene("crash"),
    stage.loadScene("guardrail"),
    getJson("harness/catch_table.json"),
    getJson("harness/alerts.json"),
    getJson("harness/models.json"),
    getJson("harness/scenes/safe-change/scene.json"),
  ]);
  const facts = { table, cards: alertKinds.cards, forgot: whoForgot(models), calm: calm.recordings[0] };
  // Each scene has one recording. `row` is the id of the catch table's row that makes the same failure.
  const only = (scene) => scene.recordings[scene.info.recordings[0].recording];
  const failures = [
    { words: WORDS.crash, recording: only(crash), play: playCrash, steps: crashSteps, row: "temporal-temporal-worker-killed-after-diagnose" },
    { words: WORDS.guardrail, recording: only(guardrail), play: playGuardrail, steps: guardrailSteps, row: "agent-runs-forgets-to-submit" },
  ];

  const catchTable = drawCatchTable(table);
  const picker = drawPicker(failures, table);
  // Both are one press away: quiet buttons in the foot open them under it. Each button says how many it holds.
  const whichDrawer = stage.more(WORDS.which(count(failures.length)), picker.root);
  const catchDrawer = stage.more(WORDS.everyFailure(count(table.totals.failures)), catchTable.root);
  // The table is long and opens under the first screen. A press on its button brings its top into the window.
  const showTable = () => catchTable.root.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  catchDrawer.button.addEventListener("click", () => catchDrawer.isOpen() && showTable());
  // The chooser's own way down to the table opens the table.
  picker.onMore(() => catchDrawer.open());

  // The spec of the run on the map, for the stop without a routine. It opens once the run has ended.
  let specRun = null;
  stage.simple({
    parts: parts(
      "docs",
      "api",
      "agent",
      // The spec: what the one run wrote, where the recording is a run with no routine around
      // it. Elsewhere it opens the published versions, as on every stop.
      { id: "spec", open: (opener) => (specRun ? openSpecOf(specRun, opener) : stage.openPart("versions-rollback")), shows: "Show the spec" },
      // The panel's one line is the part's own. Behind "More": this stop's longer words.
      { id: "routine", says: () => PARTS_HERE.routine },
      { id: "alerts", is: PARTS_HERE.alertsOnMap, says: () => PARTS_HERE.alerts },
    ),
  });

  // The visitor can play one failure, then the other, as often as they like.
  for (let failure = failures[0]; ; ) {
    // Before they act: what this is, and the one button. A pick in the chooser shows the other failure.
    picker.show(failure);
    catchTable.mark(failure.row);
    specRun = null;
    stage.use(failure.recording);
    stage.map.setStory?.(failure.words.story);
    stage.steps.set(failure.steps(failure.recording, stage.system, facts));
    if (hasNoRoutine(failure.recording)) stage.map.setStatus("spec", "not written yet");
    stage.lit("all");
    stage.show();
    stage.say(failure.words.before);
    const pressed = await Promise.race([stage.ask([{ key: "go", label: failure.words.action }], { note: noteOf(failure), phase: "before" }), picker.nextPick()]);
    if (pressed !== "go") {
      failure = pressed;
      continue;
    }

    // The failure plays. The chooser steps aside and waits until it has ended.
    whichDrawer.close();
    picker.lock(true);
    const ending = await failure.play(stage, failure.recording, facts);
    picker.lock(false);
    // The run without a routine wrote a spec: its part says how the run ended, in the run's own word.
    if (hasNoRoutine(failure.recording) && failure.recording.runs[0]?.data.spec) {
      specRun = failure.recording.runs[0];
      stage.map.setLight("spec", specRun.data.end_kind === "accepted" ? "done" : "failed");
      stage.map.setStatus("spec", specRun.data.end_kind);
    }

    // What just happened, one number, and the ways on.
    const other = failures.find((one) => one !== failure);
    const next = await Promise.race([
      // The records open from under the line: "What the crash lost", or the other failure's "If it never submits".
      stage.end({ ...ending, more: [{ key: "other", label: WORDS.other(other.words.pick) }] }),
      picker.nextPick(),
    ]);
    failure = next === "other" ? other : next;
  }
}

// The honest line of a recording, behind "Show what was recorded": what it is, and which model
// ran, by its name in the recording.
function noteOf(failure) {
  const models = failure.recording.info.models;
  const names = [...new Set(models.map((one) => one.model.split(":").at(-1)))].join(", ");
  return `${failure.words.note} ${models.some(isScripted) ? WORDS.model.scripted(names) : WORDS.model.real(names)}`;
}

// ---- The crash: the worker dies in the middle of a repair, and a new one carries on.

// The story of the crash, all eight steps from the start: the visitor sees at once that the
// story goes on after "dies". Who does each step is on its key. The run numbers, the version,
// the card's title and the wait are read from the recording's records.
function crashSteps(recording, system) {
  const words = WORDS.crash.steps;
  // What production would do with the worker: its own line in system.json.
  const supervised = /several supervised copies/.test(system.parts.find((part) => part.id === "temporal-worker")?.in_production ?? "");
  const kept = whatWasKept(recording);
  const found = recording.decisions[0]?.data.diagnosis;
  const version = recording.versions.at(-1)?.data.version;
  // The line about the publish is true of a change the rules published on their own.
  const onItsOwn = recording.decisions[0]?.data.decision_made === "auto_published";
  const card = recording.cards[0]?.data;
  // Does the card's own text name the crash? Read from its title, its sentence and its fields.
  const namesTheCrash = card && /crash|worker|died|killed/i.test([card.title, card.description, ...(card.fields ?? []).map((field) => field.value)].join(" "));
  return [
    changes(words.changes),
    notices(words.notices),
    rewrites(found ? words.rewrites(found) : words.rewritesOtherwise),
    // No box of the chain stands for the worker: the two steps about it belong to its own card.
    { who: "the worker", word: "dies", line: words.dies(supervised), box: null, card: "temporal-worker", parts: [], record: { part: "temporal-server" }, endsAs: "failed", when: (moment) => Boolean(moment.workerDied) },
    // The four steps after the visitor has started a new worker.
    { who: "a new worker", word: "resumes", line: kept ? words.resumes(kept) : words.resumesOtherwise, box: null, card: "temporal-worker", parts: [], record: { part: "temporal-server" }, hold: HOLD_MS, when: (moment) => moment.routineStep === "worker" },
    // The second run starts: the first one was not repeated.
    { who: "code", word: "tests", line: words.tests, parts: ["agent", "routine", "api"], record: { part: "fake-api" }, when: (moment) => moment.runStarted !== undefined },
    publishes(version !== undefined && onItsOwn ? words.publishes(version) : words.publishesOtherwise),
    alerts(card ? words.alerts(card.title, namesTheCrash) : words.alertsOtherwise),
  ];
}

async function playCrash(stage, recording, facts) {
  const kept = whatWasKept(recording);
  const died = recording.info.events.find((event) => event.kind === "worker_died");
  // "What the crash lost", for under the line. `ended` says whether the new worker has finished.
  const costButton = (ended) => {
    const button = opensButton(WORDS.crash.cost.button, () => openCost(stage, recording, facts, { kept: ended ? kept : null, ended, opener: button }), "scenario-3-cost-open");
    return button;
  };

  // Step 0: the routine starts and works, then its worker dies.
  stage.say(WORDS.crash.started);
  await stage.play(0);

  // The worker is dead. The routine's part is red and says so. The alerts say what the recording
  // shows: no card has arrived. The line says which half of the repair is done.
  const cardsSoFar = recording.cards.filter((card) => died && recording.seconds(card.data.received_at) <= died.t).length;
  if (!cardsSoFar) stage.map.setStatus("alert-catcher", WORDS.crash.noCard);
  stage.say(kept ? WORDS.crash.died : WORDS.crash.diedOtherwise);
  stage.show(costButton(false));
  await stage.ask([{ key: "go", label: WORDS.crash.restart }], { note: WORDS.crash.whoRestarts, phase: "waiting" });

  // Step 1: a new worker. Temporal tries the cut-off step again, and it finds its work already done.
  stage.show();
  stage.say(WORDS.crash.restarted);
  const triedAgain = (moment) => Boolean(kept) && moment.routineStep === kept.step;
  await stage.play(1, {
    lines(moment) {
      // The one card arrives: the alerts say so in place of "no card sent".
      if (moment.card) stage.map.setStatus("alert-catcher", WORDS.crash.oneCard);
      if (!triedAgain(moment)) return null;
      stage.map.setStatus(WORDS.crash.part, ...WORDS.crash.keptStatus);
      return WORDS.crash.kept;
    },
  });
  // The crash stays on the map at the ending: a few words pinned to the routine.
  if (kept) stage.map.setFlag(WORDS.crash.part, WORDS.crash.survived, "done");

  // The ending. The number is how many of the agent's runs were done again: the runs in the records
  // that the routine's own record of its attempts does not use.
  const used = new Set(recording.loops.flatMap((loop) => loop.data.attempts.flatMap((attempt) => attempt.runs)));
  const repeated = recording.runs.filter((run) => !used.has(run.data.run)).length;
  const nothingTwice = kept && recording.versions.length > 0 && repeated === 0;
  const before = recording.runs.filter((run) => recording.seconds(run.data.started_at) < died?.t).length;
  return {
    words: nothingTwice ? WORDS.crash.ended : WORDS.crash.endedOtherwise,
    figure: [
      nothingTwice ? stage.figure(count(repeated), WORDS.crash.figure(count(before), count(recording.runs.length - before))) : stage.figure(count(recording.runs.length), WORDS.crash.figureOtherwise),
      costButton(true),
    ],
  };
}

// What the records say about the step the crash cut off. Temporal's history has a step that was
// started a second time (attempt 2). If that step gave back the diagnosis that was made before the
// worker died, its work was kept and not done again. Gives { step, diagnosis, run, gap, byHeartbeat },
// or null when the records do not show this. `gap` is how long after the worker's death the step
// was started again, in seconds. `byHeartbeat` is true when Temporal's history says the first try
// ended on a heartbeat that stopped coming.
function whatWasKept(recording) {
  const history = recording.temporal[0]?.data.events ?? [];
  const again = history.find((event) => event.kind === "activity_task_started" && event.attempt > 1);
  const answer = history.find((event) => event.kind === "activity_task_completed" && event.activity === again?.activity);
  const diagnosis = recording.decisions[0]?.data.diagnosis;
  const died = recording.info.events.find((event) => event.kind === "worker_died");
  if (!again || !diagnosis || !died) return null;
  const sameDiagnosis = answer?.returned?.[0]?.diagnosis_id === diagnosis.diagnosis;
  const madeBeforeTheCrash = recording.seconds(diagnosis.made_at) < died.t;
  if (!sameDiagnosis || !madeBeforeTheCrash) return null;
  return { step: again.activity, diagnosis: diagnosis.diagnosis, run: diagnosis.run, gap: recording.seconds(again.at) - died.t, byHeartbeat: /heartbeat/i.test(again.why_the_try_before_failed ?? "") };
}

// "What the crash lost": a short sheet over the page. Each row is one thing the crash could have
// taken: a small quiet label, then whether it was kept or lost, one sentence read from the
// records, and a way to the record where it can be seen (`facts` in story.js). The records say what was lost: a trace that is only a local copy
// (LangSmith never got it), and a run whose timings have fewer spans than they should.
// `kept` is whatWasKept once the new worker has finished, and null while the worker is dead.
function openCost(stage, recording, { table, cards, calm }, { kept, ended, opener }) {
  const words = WORDS.crash.cost;
  const which = (run) => nth(Math.max(0, recording.runs.findIndex((one) => one.data.run === run)));
  let sheet = null;
  // A way to a record: the tour's own pop-up of that part. The sheet steps aside for it.
  const door = (label, part) =>
    opensButton(label, () => {
      sheet.close();
      stage.openPart(part);
    });
  const row = (state, name, text, ...ways) => [name, state ? el("span", { class: "tag scenario-3-cost-state", "data-state": state, text: state }) : null, state ? " " : null, text, ways.flat().some(Boolean) ? el("span", { class: "scenario-3-cost-ways" }, ways) : null];

  const localTraces = recording.traces.filter((trace) => trace.data.source === "local");
  const shortTimings = (recording.telemetry?.data.runs ?? []).filter((run) => run.spans.length < run.spans_expected);
  // The runs that lost something. The run log has them whole when each record has its steps and its end.
  const hurt = [...new Set([...localTraces.map((trace) => trace.data.run), ...shortTimings.map((run) => run.run)])].map((number) => recording.runs.find((run) => run.data.run === number)?.data).filter((run) => run?.ended_at && run.steps?.length);
  // The kills of the catch table: every row whose name says "killed".
  const kills = table.rows.filter((one) => /killed/i.test(one.failure));
  const killButton = (one) => opensButton(`${groupName(one.group)}: ${catchName(one)}`, () => openCatchRow(one, { opener }));
  // The cost beside the same change without a crash. Said only when both recordings ran the same
  // command on the docs page, with the same model.
  const changeOf = (info) => info.events.find((event) => event.command?.includes("set_break.py"))?.command;
  const comparable = changeOf(calm) === changeOf(recording.info) && calm.models[0].model === recording.info.models[0].model;
  const compared = comparable ? words.paid.compare(dollars(calm.cost_usd), dollars(recording.info.cost_usd)) : "";
  // Does any kind of card the system can send speak of a worker? Read from the cards' own words.
  const noKind = !cards.some((card) => /worker/i.test(JSON.stringify(card)));

  const body = facts(
    [
      row(words.kept, words.routine.name, ended && kept ? words.routine.resumed(kept) : words.routine.dead, door(words.routine.door, WORDS.crash.part)),
      ended && kept ? row(null, words.paid.name, words.paid.none(kept) + compared) : null,
      // A lost trace says why in its own words: the `about` of its file.
      ...localTraces.map((trace) => row(words.lost, words.trace.name(which(trace.data.run)), trace.data.about, door(words.trace.door, "langsmith"))),
      ...shortTimings.map((run) => row(words.lost, words.timings.name(which(run.run)), words.timings.text(count(run.spans.length), count(run.spans_expected)), door(words.timings.door, "grafana"))),
      ...hurt.map((run) => row(words.kept, words.log.name, words.log.text(run.run, count(run.steps.length), dollars(run.cost_usd)), door(words.log.door, "run-log"))),
      ended && noKind ? row(null, words.team.name, words.team.silent(count(cards.length)), door(words.team.door, "alert-catcher"), redCardButton(table, opener)) : null,
      kills.length ? row(null, words.kills.name, words.kills.text(kills.every((one) => one.model?.startsWith("fake:"))), kills.map(killButton)) : null,
    ],
    "scenario-3 scenario-3-cost",
  );
  sheet = openSheet({ icon: "workflow", name: words.name, zone: "system", question: words.question, line: words.line, body, source: `data/${recording.folder}`, opener });
}

// ---- The guardrail: a model forgets to submit, and the agent's own code sends it back.

// The story of the one run. It takes about a second, so each step asks for time to be read.
function guardrailSteps(recording, system, { forgot }) {
  const words = WORDS.guardrail.steps;
  const run = { part: "agent" };
  // The run's own count of reminders, and the most a run may get, from its list of limits.
  const reminders = recording.runs[0]?.data.limits?.find((limit) => limit.limit === "reminders");
  const step = ([who, word, line], more) => ({ who, word, line: typeof line === "function" ? line(count(reminders?.used ?? 0), count(reminders?.max ?? 0)) : line, record: run, ...more });
  return [
    step(words.answers, { parts: ["agent", "docs"], hold: HOLD_MS, when: (moment) => moment.runStarted !== undefined }),
    step(words.reminded, { parts: ["agent"], hold: HOLD_MS, when: (moment) => moment.inRun === "reminder" }),
    step([...words.submits.slice(0, 2), words.submits[2] + (forgot ? words.realToo(forgot) : "")], { parts: ["agent", "spec"], when: (moment) => moment.light?.[0] === "agent" && moment.light[1] === "done" }),
  ];
}

async function playGuardrail(stage, recording, { table }) {
  stage.say(WORDS.guardrail.started);
  await stage.play(0);

  // The ending. The number is the run's own count of reminders. What happens to a model that
  // never hands its spec in is read from the table's row of that failure, and the run's own limit.
  const run = recording.runs[0].data;
  const accepted = run.status === "done" && run.reminders > 0;
  const most = run.limits?.find((limit) => limit.limit === "reminders")?.max;
  const never = table.rows.find((row) => row.id === "agent-runs-answers-in-text-only");
  // The sentence is said only if that row did end on this very limit.
  const stoppedAtTheLimit = accepted && most && never?.ended.includes(`${most} reminders`);
  // That failure's own record, one press away: it holds the card the team was sent.
  const card = opensButton(WORDS.guardrail.neverCard, () => openCatchRow(never, { opener: card }), "scenario-3-cost-open");
  return {
    words: accepted ? WORDS.guardrail.ended + (stoppedAtTheLimit ? WORDS.guardrail.endedNever(count(most), never) : "") : WORDS.guardrail.endedOtherwise,
    figure: [stage.figure(count(run.reminders), WORDS.guardrail.figure(run.reminders)), stoppedAtTheLimit ? card : null],
  };
}

// Which real model forgot to submit most often, from the comparison of models: { name, needed, runs }.
// The table writes "20 (20)": 20 reminders, in 20 runs. It is null when no model needed one.
function whoForgot(models) {
  const valuesOf = (start) => models.results.find((one) => one.measure.startsWith(start))?.values ?? {};
  const runs = valuesOf("Runs");
  const all = Object.entries(valuesOf("Reminders needed")).map(([model, value]) => ({ name: model.split(":").slice(1).join(":"), needed: Number(value.match(/\((\d+)\)/)?.[1] ?? 0), runs: Number(runs[model]) }));
  return all.filter((one) => one.needed > 0 && one.runs).sort((a, b) => b.needed - a.needed)[0] ?? null;
}

// ---- Small helpers of the stop.

const isScripted = (model) => model.scripted || model.model.startsWith("fake:");

// A quiet button that opens something over the page.
function opensButton(label, open, look = "") {
  const button = el("button", { type: "button", class: `quiet-button ${look}`.trim(), "aria-haspopup": "dialog" }, label, icon("maximize-2"));
  button.addEventListener("click", open);
  return button;
}

// The way to a red card: the record of a case that sent one. Null if the table has no such row.
function redCardButton(table, opener = null) {
  const row = table.rows.find((one) => one.id === RED_CARD_ROW);
  if (!row) return null;
  const button = opensButton(WORDS.redCard, () => openCatchRow(row, { opener: opener ?? button }), "scenario-3-cost-open");
  return button;
}

// A group of the catch table in this site's words, where it has its own (GROUP_NAMES).
const groupName = (group) => GROUP_NAMES[group]?.words ?? group;

// ---- The chooser: which failure. It opens from the foot's "2 recorded failures".

// Two buttons, one pressed, and a way down to the catch table. Each button says which model its
// recording used (a real one by its name, or a scripted one) and how long the recording is,
// all read from the recording: plain words in the text face, a model's name in the mono face.
// It gives back { root, show(failure), nextPick(), lock(on), onMore(open) }.
function drawPicker(failures, table) {
  let waiting = null; // the one who waits for the next pick
  const buttons = failures.map((failure) => {
    const info = failure.recording.info;
    const model = info.models.some(isScripted) ? WORDS.pick.scripted : [WORDS.pick.real, " ", [...new Set(info.models.map((one) => one.model.split(":").at(-1)))].map((name, index) => [index ? ", " : "", code(name)])];
    const button = el(
      "button",
      { type: "button", "aria-pressed": "false" },
      el("span", { class: "scenario-3-pick-mark", "aria-hidden": "true" }),
      el("span", { text: failure.words.pick }),
      el("span", { class: "scenario-3-pick-about" }, model, ", ", WORDS.pick.length(seconds(info.seconds), hasNoRoutine(failure.recording) ? seconds(failure.recording.runs[0].data.seconds) : null)),
    );
    button.addEventListener("click", () => waiting?.(failure));
    return button;
  });
  // The way down to the table is a link to its place on the page. The table sits behind a
  // quiet button of the foot, so the press opens it first (`onMore`).
  let openTable = null;
  const more = el("a", { class: "scenario-3-pick-more", href: "#catch-table" }, WORDS.pick.more(count(table.totals.failures)), icon("arrow-down"));
  more.addEventListener("click", () => openTable?.());
  const root = el(
    "div",
    { class: "scenario-3 scenario-3-pick" },
    el("p", { class: "scenario-3-pick-label", id: "scenario-3-pick-label", text: WORDS.pick.label }),
    el("div", { class: "chips", role: "group", "aria-labelledby": "scenario-3-pick-label" }, buttons),
    redCardButton(table),
    more,
  );
  return {
    root,
    onMore: (open) => (openTable = open),
    // Mark the failure that is on the map.
    show: (failure) => buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(failures[index] === failure))),
    // A promise for the next pick: it gives the picked failure.
    nextPick: () => new Promise((resolve) => (waiting = resolve)),
    // While a failure plays, the chooser cannot be pressed.
    lock: (on) => buttons.forEach((button) => (button.disabled = on)),
  };
}

// ---- The catch table. It opens from the foot's "Results of all 102".

// The totals as three large numbers, then every row of the table as one light, group by group.
// A light opens the row's recorded detail. It gives back { root, mark(rowId) }.
function drawCatchTable(table) {
  const { totals } = table;
  // A word of the label may be pressed for its one line: [[false-alarm|false alarms]].
  const stat = (figure, words) => el("p", { class: "stat big" }, el("strong", { text: figure }), el("span", {}, withTerms(words)));
  // How many of the failures sent the team a card, counted from the rows.
  const failed = table.rows.filter((row) => row.kind === "failure");
  const carded = failed.filter((row) => row.alert_fired).length;
  // The ones that sent none, and how many of those had to send none.
  const cardless = failed.filter((row) => !row.alert_fired);
  const neededNone = cardless.filter((row) => row.alerts_must_be === 0).length;

  // A case in plain words, for the line above the lights. The table names a page change by its
  // code name ("param_renamed") and says what each one is (`page_modes`). A name with an
  // underscore is a code name wherever it stands. A plain word such as "normal" or "slow" is one
  // only right after "page".
  // It gives back pieces: plain words, and the model's own name in the mono face.
  const plainOf = (row) => {
    const modes = Object.keys(table.page_modes).filter((mode) => new RegExp(mode.includes("_") ? `\\b${mode}\\b` : `\\bpage ${mode}\\b`).test(row.caused_by));
    const model = row.model === null ? [WORDS.catch.noModel] : row.model.startsWith("fake:") ? [WORDS.catch.scripted, " ", code(row.model.split(":").at(-1))] : [WORDS.catch.realModel, " ", code(row.model)];
    return [...modes.map((mode) => [WORDS.catch.page(table.page_modes[mode]), " · "]), model];
  };

  // The line above the lights. It names the light under the pointer or the keyboard, and
  // otherwise the marked one: the failure the visitor chose on the map.
  const readout = el("p", { class: "scenario-3-readout" });
  let marked = null;
  const tell = (row) => {
    const shown = row ?? marked;
    if (!shown) return readout.replaceChildren();
    const lead = row ? [] : [el("span", { class: "scenario-3-readout-lead", text: WORDS.catch.marked(Boolean(shown.model?.startsWith("fake:"))) })];
    // How it ended, and the cards it sent beside the cards it had to send. Some groups do not count cards.
    const cards = shown.alerts === null ? null : WORDS.catch.cards(shown.alerts, shown.alerts_must_be);
    // A run that a limit stopped is said in plain words (catchEnd): "stopped at its step limit".
    // Any other ending is the table's own word, so it is set in the mono face after "ended".
    const end = catchEnd(shown.ended)[0];
    readout.replaceChildren(
      ...lead,
      catchLight(shown),
      // The group in plain words, then the case's own name in the table, in the mono face.
      el("strong", {}, `${groupName(shown.group)}: `, code(catchName(shown))),
      el("span", {}, end === shown.ended ? [WORDS.catch.ended, " ", code(end)] : end, cards ? ` · ${cards}` : null),
      el("span", { class: "scenario-3-readout-plain" }, plainOf(shown)),
    );
  };

  // One light per row. Only one of them takes the Tab key, and the arrow keys move between them.
  const lights = table.rows.map((row) => {
    const light = el("button", { type: "button", class: "scenario-3-light", "data-result": row.result.toLowerCase().replaceAll(" ", "-"), tabindex: "-1", "aria-haspopup": "dialog", "aria-label": `${groupName(row.group)}: ${catchName(row)}, ${row.result}`, title: `${groupName(row.group)}: ${catchName(row)}` });
    light.addEventListener("click", () => openCatchRow(row, { opener: light }));
    // The readout follows a mouse and the keyboard. A finger opens the light at once, so it is not followed.
    light.addEventListener("pointerenter", (event) => event.pointerType === "mouse" && tell(row));
    light.addEventListener("pointerleave", (event) => event.pointerType === "mouse" && tell(null));
    light.addEventListener("focus", () => light.matches(":focus-visible") && tell(row));
    light.addEventListener("blur", () => tell(null));
    return { row, light };
  });
  const reach = (one) => lights.forEach(({ light }) => light.setAttribute("tabindex", light === one ? "0" : "-1"));
  reach(lights[0]?.light);
  lights.forEach(({ light }, index) => {
    light.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      const next = lights[index + (step ?? 0)]?.light;
      if (!step || !next) return;
      event.preventDefault();
      reach(next);
      next.focus();
    });
  });

  // The groups in the table's own order. Each is the table's name for it with a plain line
  // under it (GROUPS), its lights in a row, and its count.
  const wall = el(
    "div",
    { class: "scenario-3-wall", role: "group", "aria-label": WORDS.catch.wall },
    table.groups.map((group) => {
      const inGroup = lights.filter(({ row }) => row.group === group);
      return el(
        "div",
        { class: "scenario-3-group" },
        el("h3", { class: "scenario-3-group-name" }, GROUP_NAMES[group] ? term(GROUP_NAMES[group].term, groupName(group)) : group, GROUPS[group] ? el("span", { class: "scenario-3-group-what", text: GROUPS[group] }) : null),
        el("div", { class: "scenario-3-lights" }, inGroup.map(({ light }) => light)),
        el("span", { class: "scenario-3-group-count", text: count(inGroup.length) }),
      );
    }),
  );

  // How many rows have each result, counted from the rows. A result with no row is still named:
  // a zero beside MISSED is part of what the table says. The legend says which two results a
  // failure can have (the filled lights) and which two a normal case can have (the hollow ones).
  const results = { failure: ["caught", "MISSED"], normal: ["ok", "FALSE ALARM"] };
  const known = Object.values(results).flat();
  const others = [...new Set(table.rows.map((row) => row.result))].filter((result) => !known.includes(result));
  const tally = (result) => el("span", { class: "scenario-3-legend-one" }, catchLight({ result }), el("strong", { text: count(table.rows.filter((row) => row.result === result).length) }));
  const legend = el(
    "ul",
    { class: "scenario-3-legend" },
    Object.entries(results).map(([kind, words]) => el("li", {}, el("span", { class: "scenario-3-legend-kind", text: WORDS.catch.kinds[kind] }), words.map(tally))),
    others.length ? el("li", {}, others.map(tally)) : null,
  );

  const source = el(
    "details",
    { class: "source" },
    el("summary", { text: WORDS.catch.source }),
    el(
      "dl",
      { class: "kv" },
      [
        ["file", "data/harness/catch_table.json"],
        ["made from", table.source],
        ["run on", table.date],
        ["commit", table.commit],
        ["rows", count(totals.rows)],
        ["alerts sent", count(totals.alerts)],
        ["arrived as cards", count(totals.alerts_as_cards)],
        ["took", seconds(totals.seconds)],
        ["cost", dollars(totals.cost_usd)],
        ["models", "scripted"],
      ].flatMap(([name, value]) => [el("dt", { text: name }), el("dd", { text: value })]),
    ),
  );

  const root = el(
    "section",
    { class: "scenario-3 scenario-3-catch", id: "catch-table", "aria-labelledby": "scenario-3-catch-title" },
    el(
      "header",
      { class: "scenario-3-catch-head" },
      // "The catch table" can be pressed for its one line: what the table is.
      el("div", { class: "scenario-3-catch-title" }, el("p", { class: "eyebrow" }, term("catch-table", WORDS.catch.eyebrow)), el("h2", { id: "scenario-3-catch-title", text: WORDS.catch.title })),
      stat(`${count(totals.failures_caught)} of ${count(totals.failures)}`, WORDS.catch.caught),
      // The loud part: how many of those failures sent the team a card.
      stat(`${count(carded)} of ${count(failed.length)}`, WORDS.catch.carded(count(cardless.length), count(neededNone))),
      stat(count(totals.false_alarms), WORDS.catch.falseAlarms(count(totals.normal_cases))),
    ),
    el("div", { class: "scenario-3-catch-body" }, el("p", { class: "note-line" }, el("span", {}, withTerms(WORDS.catch.note), " ", el("a", { href: WORDS.catch.asTable.to, text: WORDS.catch.asTable.words }))), readout, wall, el("div", { class: "scenario-3-catch-foot" }, legend, source)),
    // The ways on: the full page of the table, and the page of the problems nobody planned.
    // Each is a link with its name, and one small quiet line that says what is there.
    el(
      "nav",
      { class: "scenario-3-catch-links", "aria-label": "More about the failures" },
      WORDS.catch.links.map((link) => el("a", { href: link.to }, el("strong", {}, link.title, icon("arrow-right")), el("span", { text: link.line }))),
    ),
  );

  return {
    root,
    // Mark the row that makes the same failure as the one on the map.
    mark(rowId) {
      marked = table.rows.find((row) => row.id === rowId) ?? null;
      lights.forEach(({ row, light }) => light.toggleAttribute("data-marked", row === marked));
      tell(null);
    },
  };
}
