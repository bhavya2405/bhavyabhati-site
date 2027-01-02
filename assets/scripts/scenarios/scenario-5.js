// Scenario 5: "A cheap model gets help." (It was stop 6 of the tour, and number 6 of six until task 014b.)
//
// The visitor renames a field on the docs page. The cheap local model writes a spec that fails
// the API test. The repair routine calls in a stronger model, whose spec passes, and asks a
// person. The visitor approves. A notes writer turns the difference between the two specs into
// tips. The page changes again, and this time the local model, with the notes, passes on its own.
//
// The scene is "stronger-model". It has three recordings, and each has the same four steps:
//   stand-ins-approved   the stronger model and the notes writer are scripted models (free)
//   sonnet-approved      the stronger model and the notes writer are a real model. It cost money
//   corrected            a person hands in a spec in place of the model's (scripted models)
// In all three the cheap local model is scripted. The stop says so in its first line, and puts
// the result that was measured on real docs pages beside it (data/spec-rl/project.json).
//
// The scenario is built like scenario 2: say a line, wait for the visitor, play a step of the recording,
// say what happened. What is its own:
// - The simple map shows the two models as two parts: "Local model" (the agent) and "Stronger
//   model". Both are the agent of the full map with another model in it, so the stop tells the
//   map which part a run belongs to, by the run's model (`route`, below). The notes are a part
//   too. To keep to six parts, the repair routine and the published spec are left to the
//   whole system: the visitor has met them in scenarios 1 to 4. A pressed part leads to them.
// - The story's keys stop three times: at the request, after the publish, and after the notes.
//   Each press is one thing a person did in the recording, and the small line beside the button
//   says what. The next steps appear when the visitor has pressed the main button (task 006).
// - A switch chooses which recording is replayed. It is one press away: "Play it with a real
//   stronger model" in the foot. Pressing it starts the stop again with the other recording.
// - At the ending, the proof (the result measured on real pages, and the tips) opens under
//   the foot, behind "The test behind 20 -> 32" (the two numbers are read from the data).
// - At the turn of the story (the stronger model is called in) the replay stays on that step
//   a little longer, so its line can be read. Nothing of the recording is skipped or changed.
//
// Task 007 (two fresh readers asked their questions). What changed for them:
// - A model is named as the recording names it. A scripted one is called a scripted model, with its name.
// - Every step key says who does the step: the local model, the API test, the routine, the notes writer.
// - Two sheets answer what the readers asked one press deep: why the stronger model was called
//   in (the step "calls in"), and what the notes hold and who wrote each line (the notes).
//   Both end with "How this part works": the project's own words, from data/harness/system.json.
//
// Front-end ideas used here, in plain words:
// - `Promise.race([a, b])` waits for several things at once and gives the answer of the first
//   one to finish. Here: a button of the band, or the switch above the map.
// - `a ??= b` sets `a` to `b` only when `a` is still empty. It is used to load a file once.
// - A word written as [[notes]] or [[api-test|API test]] in a line becomes a word that can be
//   pressed for its one line. The tour's frame does that (tour.js). The lines are in terms.js.
// - `disclosure(...)` (page.js) is the browser's own "press to open" pair, <details> and <summary>.

import { count, dollars, el, getJson, seconds } from "../dom.js";
import { icon } from "../icons.js";
import { disclosure, light, pair, panel, source } from "../page.js";
import { openSheet } from "../sheet.js";
import { asks, changeTable, changes, code, facts, sheetLine, withNames } from "./story.js";

const WORDS = {
  // Before the visitor acts: one sentence. What is new on this stop, and what this recording can
  // and cannot show. The local model is scripted in every recording of the scene.
  before: "This shows how [[notes]] reach a cheap [[local-model|local model]], not how much they help.",
  // The two quiet buttons of the foot. The first names the recording that is not on the map now.
  another: (other) => `Play it with ${other}`,
  otherIs: { scripted: "every model scripted", real: "a real stronger model" },
  // The measurement, by its own two numbers: runs passed without tips, and with them.
  proofButton: (headline) => `The test behind ${headline.a_passed} \u2192 ${headline.c_passed}`,
  // The three parts that are this stop's own: the name on the map, and one line for the map (`is`).
  local: { label: "Local model", is: "The agent, with a cheap local model in it." },
  stronger: { is: "Same agent, larger model." },
  notes: { is: "Given to the local model at its next run: no retraining." },
  // The same parts in the panel, with who plays the model in this recording.
  localSays: (who, real) => `The agent of the base run and of scenarios 1 to 4, with a cheap [[local-model|local model]] in it. Here: ${who}.${real ? ` In my second project, spec-rl: ${real}, a real one.` : ""}`,
  strongerSays: (who) => `The same agent with a larger model. The [[repair-routine|repair routine]] calls it in once, if the first spec fails a check. Here: ${who}.`,
  notesSays: (who) => `Kept for this docs page: where the local model's draft differed from the spec a person approved, and [[tips]] on that from the [[notes-writer|notes writer]], here ${who}. Whether they help on another page is not tested.`,
  // Why this stop has a reviewer: the change, not the stronger model.
  reviewerSays: "A [[reviewer|person]] who approves or rejects a change. Here it is you. A rename is a [[breaking-change|breaking change]], so a person is asked whichever model wrote the spec.",
  // A model in a sentence. `name` is its name in the recording.
  played: {
    script: (name) => `a [[scripted-model|script]] named ${name}`,
    real: (name) => `${name}, a [[real-model|real model]]`,
    cost: (runs, cost) => ` (${cost} for its ${runs} runs)`,
  },
  // A model as plain words, in front of its name. The name itself is set in the mono face.
  scriptNamed: "a script named",
  // The same beside a model's try, where there is little room.
  scriptWord: "script",
  showRoutine: "Show the repair routine",
  showPublished: "Show the published spec",
  // The local model's word on the simple map once the API has refused its spec.
  refused: "failed API test",
  // The notes' word on the simple map.
  notesState: { none: "not written yet", asked: "being written", saved: "saved" },
  // The story's steps: who does each, and one sentence for the panel.
  who: { local: "local model", test: "API test", routine: "the routine", writer: "notes writer" },
  steps: {
    changes: "A field is renamed on the docs page.",
    tries: "The local model reads the new page and writes a spec.",
    fails: (error) => `Code sends my [[test-site|test site]]'s API requests built from the local model's spec. The API refuses them${error ? `: ${error}` : ""}.`,
    callsIn: "The [[repair-routine|repair routine]] calls in the [[stronger-model|stronger model]], once. It reads the same page and writes its own spec.",
    passes: "The API accepts the requests built from the stronger model's spec.",
    asks: "The spec works, but the rename is a [[breaking-change|breaking change]]. The [[rules]] send it to a person, as in scenario 2.",
    publishes: { approved: "You approved. The stronger model's spec is published.", corrected: "The spec a person handed in is published in place of the model's. In the recording a scripted model had written it." },
    notes: (who) => `The [[notes-writer|notes writer]], here ${who}, turns the difference between the two specs into [[tips]]. It never gets the page, so it never reads text planted there.`,
    changesAgain: (did) => (did ? `What I did in the recording: \u201c${did}\u201d` : "The page changes again. The local model starts, and this time it has the notes."),
    passesAlone: "With the notes, the local model's spec passes on its own. A type change is breaking too, so a new request waits.",
  },
  rename: "Rename a field",
  // After the last step key while the stop waits at its second press: the story goes on. At the
  // third press there are eight keys, and these words would cut the keys' own words short.
  moreSteps: "more after your press",
  // The small line behind "Show what was recorded": what is real in this recording, and what is scripted.
  note: {
    system: "A recording of the real system on my test site: the repair routine, the checks, the API test and the review all ran.",
    scripted: "Every model in it is scripted.",
    real: (names, cost) => `The stronger model and the notes writer are ${names}, a real model, and cost ${cost}. The local model is scripted.`,
  },
  // The few words under each world's name on the map.
  story: { world: "a field is renamed", system: "a cheap model tries first", people: "a person approves" },
  // The people's words once the recording has ended on a second request.
  askedAgain: "a person is asked again",
  // The docs page's word on the simple map after the second change: the field, its old type and its new one.
  retyped: (name, before, after) => `changed again: ${name}, ${before} \u2192 ${after}`,
  // The switch above the map.
  switch: {
    label: "Recording",
    lead: "the stronger model and the notes writer are",
    scripted: "scripted",
    real: "a real model",
    note: "The local model is scripted in both:",
    realRuns: "Real local models, side by side",
    ended: "The number above is measured on real pages.",
    // The record's own name for each model's try, in the words this stop uses.
    by: { "first model": "local model", "stronger model": "stronger model" },
    link: "How I measured it",
  },
  // What the API test said about a spec. The keys are the record's own words.
  verdict: { verified: "API test passed", failed: "API test failed" },
  // The line while the repair routine plays. The keys "first model" and "stronger model" are the record's own words.
  starting: "The same rename as in scenario 2. This time the repair routine starts with the local model.",
  writes: {
    "first model": "The local model reads the new page and writes a spec.",
    "stronger model": "The stronger model reads the same page and writes its own spec.",
    withNotes: "The local model reads the page. This time it has the notes.",
  },
  escalated: "The API refuses the local model's spec. The repair routine calls in the stronger model.",
  passes: {
    "first model": "The local model's spec passes the API test. Nobody is called in.",
    "stronger model": "The stronger model's spec passes the API test.",
  },
  // The request waits.
  request: "The stronger model's spec passed. A rename is a [[breaking-change|breaking change]], so the [[rules]] ask you: may it go live?",
  approve: "Approve",
  correct: "Correct it",
  answers: "Approve: the stronger model's spec goes live. Correct it: a spec you hand in goes live. Either way, the notes come next.",
  answered: {
    approve: "You approved. The repair routine checks once more, then publishes.",
    correct: "Corrected. A spec handed in by a person is published in place of the model's.",
    correctFromReal: "Corrected. This ending was recorded with the scripted models.",
  },
  // The spec is published. The keys are the review's own outcome in the record.
  published: {
    approved: "Published. Code wrote down where the local model's draft was wrong.",
    corrected: "Published. In the recording nobody typed that spec: a scripted model had written it.",
  },
  askForNotes: "Ask for notes",
  notesNote: "The notes writer, a second model, turns this difference into tips. A repair asks for them itself when it starts: here I asked first, by hand.",
  asking: "The [[notes-writer|notes writer]] gets the two specs, never the page, and writes tips for the local model.",
  saved: "The [[notes]] are saved for this docs page. The local model gets them at its next run.",
  // Under the line once the notes are saved, one idea per row. How many tips there are, and who
  // wrote them: a script's tips are the same text whatever the draft got wrong, so the row says that.
  tipsCount: (count) => `${count} tips`,
  tipsFixed: "the fixed text of the script",
  tipsFrom: "written by",
  // The small label of the one tip that is shown: the one about the draft's own mistake, or the first.
  tipOn: (where) => `on the ${where}`,
  tipFirst: "the first one",
  readNotes: "Read the notes",
  changeAgain: "Change the page again",
  againNote: "Another change on the docs page.",
  again: "The page changes again. The repair routine starts with the local model.",
  // The ending.
  ended: "With the notes, the scripted model passed. The number is from spec-rl: a real local model, tips made the same way.",
  measured: (headline) => `of ${headline.c_runs} runs passed on ${headline.pages} real pages, without and with tips.`,
  otherAnswer: (word) => `Try \u201c${word}\u201d`,
  openRuns: (count) => `Open the ${count} runs`,
  // Words on the map at the ending.
  flag: "passed with notes",
  neverAnswered: "asked again: the recording ends here",
  // The block under the map at the ending.
  proof: {
    notesTitle: "The tips in this recording",
    writtenBy: "written by",
    openSpec: "Open the published spec",
    measuredTitle: "Measured on real pages, in spec-rl",
    // Who was measured, and on what, from the measurement's own list of models and its costs.
    // The model's name comes after these words, in the mono face.
    student: "local model",
    measuredWith: (writer, cost) => `My second project measured this with a real [[local-model|local model]], on [[snapshot|real pages]] that I had edited${writer ? `. ${writer} wrote the [[tips]], for ${cost} in all` : ""}.`,
    without: "without tips",
    withTips: "with tips",
    // The sign test in plain words first. Its p is a share: 0.002 is 2 times in 1,000.
    signTest: (headline) => `${headline.c_only} runs passed only with tips, ${headline.a_only} only without. Luck alone would split them this unevenly about ${count(headline.sign_test_p * 1000)} times in ${count(1000)}, by a [[sign-test|sign test]] (p = ${headline.sign_test_p}).`,
    models: "Compare with the paid models",
    limit: "An answer to the second request. That change is breaking too, so the rules asked again, and the recording ends while it waits.",
    limitWord: "Not recorded",
  },
  // The sheet with the notes.
  sheet: {
    name: "The notes",
    question: "What does the local model get at its next run?",
    // `from` and `by` are the change note's own words: whose spec was approved, and who approved it.
    // Between the two halves stands who wrote the tips, with the model's name in the mono face.
    line: (from, by) => [`Code compared the local model's draft with the approved spec: ${from}, approved by ${by}. Then `, " turned the differences into tips."],
    from: { escalation: "the stronger model's", person: "one a person handed in", local: "the local model's own" },
    approvedBy: { person: "a person" },
    wrong: "Where the local model's draft was wrong",
    // The two heads of that change: the draft on the left, the approved spec on the right.
    draft: "The local model's draft",
    approved: "The approved spec",
    given: "The notes, as the local model gets them at its next run",
    // Who wrote a part of the notes: a small label, and under some a small quiet line of help.
    byCode: "written by code",
    // The last line of the notes is in the record's own words. The help says what those words mean.
    // "escalation" and "fake:" are the record's words, so they are set in the mono face.
    byCodeFromHelp: "Whose spec was approved, and what wrote the draft. In the record, escalation is the stronger model and fake: is a script.",
    recordWords: ["escalation", "fake:"],
    byWriter: "written by the notes writer",
    byWriterFixed: "The fixed text of",
    call: "The notes writer's call",
    // The rows of that call: a small quiet label, then its value.
    callRows: { model: "model", outcome: "outcome", time: "time", tokens: "tokens", tokensOf: (input, output) => `${input} in, ${output} out`, cost: "cost" },
    source: (version, file) => `Read from the record of version ${version}, the file data/${file}.`,
  },
  // The sheet behind the step "calls in".
  calledIn: {
    name: "Stronger model",
    question: "Why was the stronger model called in?",
    show: "Show why it was called in",
    line: (why) => `The repair routine called it in because ${why}.`,
    tries: "Each model's try at this change",
    runs: (runs, tests) => `runs ${runs.join(" and ")}, then ${tests} test requests`,
    source: (loop, file) => `Read from the record of loop ${loop}, the file data/${file}.`,
  },
  // The project's own description of a part, in both sheets (data/harness/system.json).
  how: { title: "How this part works", starts: "How it starts", production: "In production" },
};

const SCENE = "stronger-model";
// The scene's recordings, by their names in the data.
const STAND_INS = "stand-ins-approved";
const REAL = "sonnet-approved";
const CORRECTED = "corrected";
// The roles in a recording's list of models, as the data names them.
const LOCAL = "the agent";
const STRONGER = "the stronger model";
const WRITER = "the notes writer";

// Other pages of this site, from the tour's page: the measurement in spec-rl, its table of
// models, and the harness's own comparison of real models.
const SPEC_RL = "../../spec-rl/data/#notes";
const SPEC_RL_MODELS = "../../spec-rl/data/#models";
const REAL_LOCAL_RUNS = "../failures/#models";

// The parts of data/harness/system.json that say how the stronger model and the notes work.
const HOW = { stronger: "escalation", notes: "notes-tips" };

// How long the replay stays on the turn of the story at least, in milliseconds.
const HOLD_MS = 1600;
const still = matchMedia("(prefers-reduced-motion: reduce)");

// What this stop adds to the map's parts (task 009: the map itself is the same on every stop).
// The agent runs with the local model here, and its tile names it. The stronger model and the
// notes are this stop's own two parts: they are lit in both of its recordings.
const PARTS = [
  { id: "agent", is: WORDS.local.is },
  { id: "stronger", is: WORDS.stronger.is, touched: () => true },
  { id: "notes", is: WORDS.notes.is, touched: () => true },
  { id: "reviewer" },
];

export default async function scenario5(stage) {
  const [scene, results] = await Promise.all([stage.loadScene(SCENE, { only: [STAND_INS] }), getJson("spec-rl/project.json")]);
  const headline = results.headline;
  // The real local model of the second project, from its own list of models.
  const realLocal = studentOf(results)?.name;

  // Load a recording once. The first one is loaded already. The other two are 650 kB each, so they wait until they are needed.
  const loading = {};
  const load = (name) => (loading[name] ??= stage.loadMore(scene, name));
  const infoOf = (name) => scene.info.recordings.find((one) => one.recording === name);

  // The switch is one press away: a quiet button in the foot opens it. The button names the
  // recording that is not on the map. The words under the three worlds of the full map are this stop's own.
  const chooser = drawSwitch([infoOf(STAND_INS), infoOf(REAL)]);
  const another = stage.more(WORDS.another(WORDS.otherIs.real), chooser.root);
  // The button's words are its first child (tour.js draws it: the words, then an arrow).
  const mark = (recording) => {
    chooser.mark(recording);
    // The button and the open drawer's own head are renamed together (tour.js, `rename`).
    another.rename(WORDS.another(modelOf(recording.info, STRONGER).scripted ? WORDS.otherIs.real : WORDS.otherIs.scripted));
  };
  stage.map.setStory?.(WORDS.story);

  // A part's line in the panel names who plays its model in the recording on the map. For a
  // real stronger model it adds what its runs cost, from the runs' own records.
  const played = (role) => {
    const model = modelOf(stage.recording.info, role);
    if (model.scripted) return WORDS.played.script(shortName(model.model));
    const runs = role === STRONGER ? stage.recording.runs.filter((run) => run.data.model === model.model) : [];
    const cost = runs.reduce((sum, run) => sum + (run.data.cost_usd ?? 0), 0);
    return WORDS.played.real(shortName(model.model)) + (runs.length ? WORDS.played.cost(runs.length, dollars(cost)) : "");
  };
  // What only this stop knows about its three own parts. The repair routine and the published
  // spec are not on this map, so a pressed part leads to them.
  const own = {
    agent: { says: () => WORDS.localSays(played(LOCAL), realLocal) },
    stronger: { says: () => WORDS.strongerSays(played(STRONGER)), also: [{ part: "temporal-server", label: WORDS.showRoutine }] },
    reviewer: { says: () => WORDS.reviewerSays },
    notes: { says: () => WORDS.notesSays(played(WRITER)), open: (opener) => readNotesNow?.(opener), ready: () => Boolean(readNotesNow), also: [{ part: "versions-rollback", label: WORDS.showPublished }] },
  };

  // The simple map. A run belongs to the part of its model: the stronger model's runs light
  // "Stronger model", every other run the local model. The agent's browser goes with it.
  let strongerModel = null;
  stage.simple({
    parts: PARTS.map((part) => ({ ...part, ...own[part.id] })),
    // The full map pins "stronger model called in" to the agent. Here the stronger model is a
    // part of its own, so the local model's part says what happened to it: the API refused its spec.
    flag: (words, state) => (words.includes("called in") ? [WORDS.refused, "failed"] : [words, state]),
    route: (id, model) => (id === "agent" || id === "browser" ? (model && model === strongerModel ? "stronger" : "agent") : null),
  });
  // The notes open as a sheet once they are written. Until then the notes' part has nothing to show.
  let readNotesNow = null;
  // The notes' own light: working while the notes writer is asked, done once the tips are saved.
  // It is read from the recording's own events, up to the moment on the map.
  const showNotes = () => {
    const events = stage.recording.info.events.filter((event) => event.t <= stage.now);
    const saved = events.some((event) => event.kind === "tips");
    const asked = events.some((event) => event.kind === "action" && event.command?.includes("write_tips.py"));
    stage.map.setLight("notes", saved ? "done" : asked ? "working" : "idle");
    stage.map.setStatus("notes", saved ? WORDS.notesState.saved : asked ? WORDS.notesState.asked : WORDS.notesState.none);
  };

  // What only the ending shows: the proof, behind a quiet button of the foot, and the switch's
  // link to the measurement. The proof opens by itself at the ending, without moving the page.
  const proofPlace = el("div", {});
  const proofDrawer = stage.more(WORDS.proofButton(headline), proofPlace);
  // The button is there only at the ending. The page's own rule for these buttons sets how they
  // are laid out, which would show a hidden one too: scenario-5.css hides it by this class.
  proofDrawer.button.classList.add("scenario-5-proof-open");
  proofDrawer.button.hidden = true;
  const showEnding = (block) => {
    proofPlace.replaceChildren(block ?? "");
    proofDrawer.button.hidden = !block;
    if (block) proofDrawer.open({ scroll: false });
    else proofDrawer.close();
    chooser.showEnding(Boolean(block));
    stage.map.setStory?.(block ? { ...WORDS.story, people: WORDS.askedAgain } : WORDS.story);
  };

  // Wait for the visitor: a button of the band, or the switch above the map, whichever is pressed first.
  // The switch gives back { switchTo: the other recording's name }. A button gives back its key.
  const waitFor = async (buttonPressed) => {
    const pressed = await Promise.race([buttonPressed, chooser.pressed()]);
    chooser.rest();
    return pressed;
  };

  // The line while a loop of the repair routine plays: who writes a spec, and what the API test said.
  // An "attempt" in a loop's record is one model's try: its two runs and the API test of its spec.
  const follow = (moment) => {
    const loops = stage.recording.loops.map((loop) => loop.data);
    const attempts = loops.flatMap((loop) => loop.attempts);
    // The second change starts from the first page, so the page's record also holds the rename the
    // other way round. The docs page says only what is new: the field whose type changed.
    if (moment.pageChanged) {
      const page = stage.recording.inside["fake-docs-site"].filter((one) => one.t <= moment.t).at(-1);
      const words = retypedIn(page?.data);
      if (words) stage.map.setStatus("fake-docs-site", words);
      return null;
    }
    if (moment.runStarted !== undefined) {
      if (loops.some((loop) => loop.notes_given_to_run === moment.runStarted)) return WORDS.writes.withNotes;
      return WORDS.writes[attempts.find((attempt) => attempt.runs[0] === moment.runStarted)?.by];
    }
    if (moment.escalated) return WORDS.escalated;
    if (moment.apiTest !== undefined) {
      const attempt = attempts.find((one) => one.repair_check.repair_check === moment.apiTest);
      return attempt?.repair_check.verdict === "verified" ? WORDS.passes[attempt.by] : null;
    }
    return null;
  };

  // The steps up to the request. The keys stop at "asks". Each says who does it. What the API
  // answered, and why the stronger model was called in, are read from the first loop's record.
  const storyOf = (recording) => {
    const loop = recording.loops[0];
    return [
      changes(WORDS.steps.changes),
      { who: WORDS.who.local, word: "tries", line: WORDS.steps.tries, parts: ["agent", "docs"], record: { part: "agent" }, when: (moment) => moment.runStarted !== undefined },
      { who: WORDS.who.test, word: "fails", line: WORDS.steps.fails(refusalOf(loop.data.attempts[0])), parts: ["agent", "api"], record: { part: "fake-api" }, endsAs: "failed", when: (moment) => moment.apiTest !== undefined },
      { who: WORDS.who.routine, word: "calls", line: WORDS.steps.callsIn, parts: ["routine", "stronger"], record: { open: (opener) => openCalledIn(stage.system, recording.info, loop, opener), label: WORDS.calledIn.show }, hold: HOLD_MS, when: (moment) => Boolean(moment.escalated) },
      { who: WORDS.who.test, word: "passes", line: WORDS.steps.passes, parts: ["stronger", "api"], record: { part: "fake-api" }, when: (moment) => moment.apiTest !== undefined },
      asks(WORDS.steps.asks),
    ];
  };

  // Replay one recording from the first screen. It gives back the name of the recording to replay next.
  async function replay(baseName) {
    const base = await load(baseName);
    const story = storyOf(base);

    // Before the visitor acts: one line, one button.
    strongerModel = modelOf(base.info, STRONGER).model;
    readNotesNow = null;
    stage.use(base);
    stage.steps.set(story);
    showNotes();
    mark(base);
    showEnding(null);
    stage.show();
    stage.lit("all");
    const realModels = base.info.models.filter((model) => !model.scripted);
    stage.say(WORDS.before);
    const realNames = [...new Set(realModels.map((model) => shortName(model.model)))].join(", ");
    const note = `${WORDS.note.system} ${realModels.length ? WORDS.note.real(realNames, dollars(base.info.cost_usd)) : WORDS.note.scripted}`;
    let pressed = await waitFor(stage.ask([{ key: "go", label: WORDS.rename }], { note, phase: "before" }));
    if (pressed.switchTo) return pressed.switchTo;

    // Step 0. The local model's spec fails the API test, the stronger model is called in, its spec passes,
    // and a person is asked. The replay stays a little longer on the turn (the step "calls in").
    stage.lit("system");
    stage.say(WORDS.starting);
    await stage.play(0, { lines: follow });

    // The visitor can answer, see the ending, and come back to give the other answer.
    for (;;) {
      // The request waits. Under the line: each model's try, and what the API test said.
      stage.lit("people");
      stage.say(WORDS.request);
      stage.show(drawAttempts(base.info, base.loops[0].data));
      pressed = await waitFor(
        stage.ask(
          [
            { key: "approve", label: WORDS.approve },
            { key: "correct", label: WORDS.correct, look: "outline" },
          ],
          { note: WORDS.answers, phase: "waiting" },
        ),
      );
      if (pressed.switchTo) return pressed.switchTo;

      // Step 1. The answer picks the recording: "corrected" is shown up to the same point, then its own ending plays.
      // "corrected" was recorded with the scripts. A visitor who comes from the recording with the real model is told.
      let answered = WORDS.answered[pressed];
      if (pressed === "correct") {
        const corrected = await load(CORRECTED);
        strongerModel = modelOf(corrected.info, STRONGER).model;
        stage.use(corrected, { upTo: corrected.steps[1].from, switched: corrected !== base });
        showNotes();
        mark(corrected);
        if (modelOf(corrected.info, STRONGER).model !== modelOf(base.info, STRONGER).model) answered = WORDS.answered.correctFromReal;
      }
      const recording = stage.recording;
      const outcomeWord = pressed === "correct" ? "corrected" : "approved";
      stage.steps.add([{ who: WORDS.who.routine, word: "publishes", line: WORDS.steps.publishes[outcomeWord], parts: ["routine", "spec"], record: { part: "versions-rollback" }, when: (moment) => moment.published !== undefined }], { more: WORDS.moreSteps });
      stage.lit("system");
      stage.show();
      stage.say(answered);
      await stage.play(1);

      // Published, with a change note: the local model's draft compared with the approved spec.
      const version = recording.versions.at(-1);
      const changeNote = version.data.change_note;
      const outcome = recording.decisions[0].data.review.outcome;
      stage.say(WORDS.published[outcome]);
      stage.show(drawWrong(changeNote));
      const writer = modelOf(recording.info, WRITER);
      pressed = await waitFor(stage.ask([{ key: "notes", label: WORDS.askForNotes }], { note: WORDS.notesNote, phase: "waiting" }));
      if (pressed.switchTo) return pressed.switchTo;

      // Step 2. The notes writer is asked for tips. They are saved with the published version.
      // The step starts when the map marks the published spec as being worked on (scene.js).
      const readNotes = (opener) => openNotes(stage.system, version, writer, opener);
      stage.steps.add([
        {
          who: WORDS.who.writer,
          word: "writes",
          line: WORDS.steps.notes(writer.scripted ? WORDS.played.script(shortName(writer.model)) : WORDS.played.real(shortName(writer.model))),
          parts: ["notes"],
          record: { open: readNotes, label: WORDS.readNotes },
          hold: HOLD_MS,
          when: (moment) => moment.flag?.[0] === "versions-rollback" && moment.flag?.[2] === "working",
        },
      ]);
      stage.show();
      stage.say(WORDS.asking);
      stage.map.setLight("notes", "working");
      stage.map.setStatus("notes", WORDS.notesState.asked);
      await stage.play(2);
      readNotesNow = readNotes;
      showNotes();
      backToTheLine(stage);
      stage.say(WORDS.saved);
      stage.show(drawFirstTip(changeNote, writer, readNotes));
      // What the next press does is the recording's own line for it: its first sentence beside the
      // button, all of it on the step's key.
      const didNext = recording.info.events.find((event) => event.kind === "action" && event.t === recording.steps[3].from)?.text ?? null;
      pressed = await waitFor(stage.ask([{ key: "again", label: WORDS.changeAgain }], { note: didNext ? firstSentence(didNext) : WORDS.againNote, phase: "waiting" }));
      if (pressed.switchTo) return pressed.switchTo;

      // Step 3. Another change on the page, and the routine starts again. The local model now gets the notes.
      // Its spec passes on its own. The change is breaking, so a request arrives, and the recording ends there.
      stage.steps.add([
        changes(WORDS.steps.changesAgain(didNext)),
        { who: WORDS.who.test, word: "passes", line: WORDS.steps.passesAlone, parts: ["agent", "notes", "api"], record: { part: "fake-api" }, when: (moment) => moment.apiTest !== undefined },
      ]);
      stage.show();
      stage.lit("system");
      stage.say(WORDS.again);
      stage.map.setFlag("agent", null);
      await stage.play(3, { lines: follow });
      showNotes();

      // The ending. The one number is the measured result on real pages, not a number of this scripted scene:
      // how many runs passed without notes, and how many with tips. Both are out of the same number of runs.
      // The ways on: the last screen, the other answer, and the measurement itself.
      stage.map.setFlag("agent", WORDS.flag, "done");
      stage.map.setStatus("reviewer", WORDS.neverAnswered);
      backToTheLine(stage);
      showEnding(drawProof({ results, changeNote, writer, runs: recording.runs.length, readNotes, openSpec: () => stage.openPart("versions-rollback"), openRuns: () => stage.openPart("agent") }));
      pressed = await waitFor(
        stage.end({
          words: WORDS.ended,
          figure: stage.figure(`${headline.a_passed} \u2192 ${headline.c_passed}`, WORDS.measured(headline)),
          more: [
            { key: "again", label: WORDS.otherAnswer(outcomeWord === "corrected" ? WORDS.approve : WORDS.correct) },
            { label: WORDS.switch.link, href: SPEC_RL },
          ],
        }),
      );
      if (pressed.switchTo) return pressed.switchTo;

      // Back to the moment the request waits: the keys stop at "asks" again.
      showEnding(null);
      strongerModel = modelOf(base.info, STRONGER).model;
      readNotesNow = null;
      stage.use(base, { upTo: base.steps[1].from });
      stage.steps.set(story);
      stage.steps.upTo(story.length);
      showNotes();
      mark(base);
    }
  }

  let name = STAND_INS;
  for (;;) name = await replay(name);
}

// ---- Small helpers.

// One model of a recording, by its role: { role, model, scripted }.
const modelOf = (info, role) => info.models.find((one) => one.role === role);

// "anthropic:claude-sonnet-5-5" is shown as "claude-sonnet-5-5", "fake:good" as "good".
const shortName = (model) => model.split(":").at(-1);

// A model as pieces for a sentence: a scripted one is "a script named" and its name, a real one
// its own name. The name is in the mono face, the plain words in the text face.
const inWords = (model) => (model.scripted ? [WORDS.scriptNamed, " ", code(shortName(model.model))] : [code(shortName(model.model))]);

// What plays a model, small beside its try, from a model's full name as a record has it
// ("fake:good"): "script" and its name. Whether it is scripted is looked up in the recording's list of models.
const playedBy = (info, model) => el("span", { class: "scenario-5-plays" }, info.models.find((one) => one.model === model)?.scripted ? [WORDS.scriptWord, " "] : null, code(shortName(model)));

// A name that is the record's own and not a plain word: it has a slash, an underscore or a colon in it.
const isCodeName = (name) => /[/_:]/.test(String(name ?? ""));
// The names of settings ("NOTES_MODEL") and the commands ("uv run python ...") in a sentence of the data.
const settingsIn = (text) => [...(String(text).match(/\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/g) ?? []), ...(String(text).match(/uv run python \S+(?: --[\w-]+ [\w-]+)*/g) ?? [])];

// What the API answered to the test requests built from one try's spec, where it refused them:
// the address that was asked for, and the API's own words ("/v1/customer not found").
function refusalOf(attempt) {
  const refused = attempt?.repair_check.test_calls.find((call) => call.spec === "new" && call.outcome === "rejected");
  return refused ? `${refused.path} ${refused.error}` : null;
}

// The local model that spec-rl measured. That project calls it the student.
const studentOf = (results) => results.models.find((model) => model.role.includes("student"));

// spec-rl writes "Claude Sonnet 5.5", the harness "claude-sonnet-5-5". On this stop the harness's way is used.
const codeName = (name) => name.toLowerCase().replaceAll(/[ .]/g, "-");

// The field whose type changed on a docs page, from the page's own list of changed lines. A
// field's line is "balance: integer. Optional.". It is the field with a line taken away and a
// line added. It gives null when there is none.
function retypedIn(page) {
  const typeIn = (change, name) => page.text_changes.find((one) => one.change === change && one.line.startsWith(`${name}: `))?.line.match(/^\w+: (\w+)/)?.[1];
  const names = (page?.text_changes ?? []).filter((one) => one.change === "added").map((one) => one.line.split(":")[0]);
  const name = names.find((one) => typeIn("removed", one));
  return name ? WORDS.retyped(name, typeIn("removed", name), typeIn("added", name)) : null;
}

// The first sentence of a text, with its full stop.
const firstSentence = (text) => `${text.split(". ")[0].replace(/\.$/, "")}.`;

// On a phone the full map is stacked, and the page was scrolled down to the request. Where the line
// has something new to read (the tips, the ending), the page goes back up to it.
function backToTheLine(stage) {
  if (stage.map.isSimpleMap()) scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" });
}

// The tips of a change note, as a list of lines: the lines that start with "- " after the line "Tips:".
// If the notes writer did not keep to that form, every line of its text is given back.
function tipsOf(changeNote) {
  const lines = String(changeNote.tips ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
  const start = lines.findIndex((line) => line.toLowerCase().startsWith("tips"));
  const tips = lines.slice(start + 1).filter((line) => line.startsWith("- ")).map((line) => line.slice(2));
  return start >= 0 && tips.length ? tips : lines;
}

// The data's "started_by" text may give an example value of a setting: "when the setting
// ESCALATION_MODEL names a model, for example anthropic:claude-sonnet-5-5". This site names a
// setting and never shows a value of one, so the clause is cut: from ", for example" up to the
// next comma or the end of the sentence. The data file itself is not changed.
const withoutExample = (text) => String(text ?? "").replace(/,? for example [^,]*?(?=,|\. |\.?$)/g, "");

// The project's own description of one part of the system, behind "How this part works".
// `id` is the part's id in data/harness/system.json.
// `open` draws it open: the sheet behind "calls in" is there for these very words.
function howItWorks(system, id, { open = false } = {}) {
  const part = system.parts.find((one) => one.id === id);
  if (!part) return null;
  // One idea per row: a small quiet label, then the data's own sentence. A setting's name and a
  // command in it are set in the mono face.
  const starts = withoutExample(part.started_by);
  const block = disclosure(WORDS.how.title, [facts([[part.name, part.what_it_does], [WORDS.how.starts, withNames(starts, settingsIn(starts))], [WORDS.how.production, part.in_production]]), source({ file: "harness/system.json" })]);
  block.open = open;
  return block;
}

// ---- The switch: which recording is replayed. It opens from the foot's "Play it with ...".

// One button for each recording, named by whether its stronger model and its notes writer are
// scripts or a real model, with their names as the recording's own list of models has them.
// - mark(recording)  press the button whose stronger model is the one in the recording on the map
// - pressed()        a wait for a press on the other button. It gives back { switchTo: that recording's name }
// - rest()           while a step plays, the other button cannot be pressed
// - showEnding(on)   at the ending the small line at the end of the row says something else
function drawSwitch(infos) {
  let onPress = null; // what a press does right now: nothing while a step plays
  const choices = infos.map((info) => {
    const stronger = modelOf(info, STRONGER);
    const names = [...new Set([stronger, modelOf(info, WRITER)].map((model) => shortName(model.model)))].join(", ");
    const button = el("button", { type: "button", "aria-pressed": "false" }, stronger.scripted ? WORDS.switch.scripted : WORDS.switch.real, el("span", { class: "chip-count", text: names }));
    button.addEventListener("click", () => button.getAttribute("aria-pressed") === "false" && onPress?.(info.recording));
    return { button, model: stronger.model };
  });
  // The button that is not pressed can be pressed only while the stop waits for the visitor.
  const update = () => choices.forEach(({ button }) => (button.disabled = !onPress && button.getAttribute("aria-pressed") === "false"));

  // The small line at the end of the row. Until the ending it names the scripted model that plays the local
  // model, and leads to the runs of real local models. At the ending it says where the number
  // comes from, with the way to the measurement.
  const before = el(
    "span",
    {},
    WORDS.switch.note,
    el("code", { class: "code-name", text: shortName(modelOf(infos[0], LOCAL).model) }),
    el("a", { class: "scenario-5-link", href: REAL_LOCAL_RUNS }, WORDS.switch.realRuns, icon("arrow-right")),
  );
  const atEnd = el("span", { hidden: true }, WORDS.switch.ended, el("a", { class: "scenario-5-link", href: SPEC_RL }, WORDS.switch.link, icon("arrow-right")));
  const root = el(
    "section",
    { class: "scenario-5-switch", "aria-label": WORDS.switch.label },
    el("p", { class: "scenario-5-switch-label" }, el("strong", { text: WORDS.switch.label }), ` ${WORDS.switch.lead}`),
    el("div", { class: "chips", role: "group", "aria-label": WORDS.switch.lead }, choices.map((choice) => choice.button)),
    el("p", { class: "note-line scenario-5-switch-note" }, before, atEnd),
  );

  return {
    root,
    mark(recording) {
      const model = modelOf(recording.info, STRONGER).model;
      choices.forEach((choice) => choice.button.setAttribute("aria-pressed", String(choice.model === model)));
      update();
    },
    pressed() {
      return new Promise((resolve) => {
        onPress = (name) => resolve({ switchTo: name });
        update();
      });
    },
    rest() {
      onPress = null;
      update();
    },
    showEnding(on) {
      before.hidden = on;
      atEnd.hidden = !on;
    },
  };
}

// ---- The small things under the line.

// One model's try, as one row: who (the small quiet label), then what plays the model and what
// the API test said about its spec, with the API's own word where it refused ("not found").
// `more` is put under them (the sheet behind "calls in" adds the runs and the test's own sentence).
function tryRow(info, attempt, more = null) {
  const check = attempt.repair_check;
  const refusal = refusalOf(attempt);
  const said = (WORDS.verdict[check.verdict] ?? check.verdict) + (check.verdict !== "verified" && refusal ? `: ${refusal}` : "");
  return [WORDS.switch.by[attempt.by] ?? attempt.by, el("span", { class: "scenario-5-try" }, playedBy(info, attempt.model), light(check.verdict === "verified" ? "done" : "failed", said), more)];
}

// Each model's try at the first change, one row each, in the order they happened.
function drawAttempts(info, loop) {
  return facts(loop.attempts.map((attempt) => tryRow(info, attempt)), "scenario-5-attempts");
}

// Where the local model's draft differs from the approved spec, as a before and an after, side
// by side: the draft's value on the left, the approved one on the right, each after its place.
// A side that has nothing there is left empty.
function drawWrong(changeNote) {
  const side = (one, value) => (value === null || value === undefined ? null : `${one.where}: ${value}`);
  return changeTable(WORDS.sheet.draft, WORDS.sheet.approved, changeNote.draft_compared_with_approved.map((one) => [side(one, one.draft), side(one, one.approved)]), "scenario-5-wrong");
}

// A button that opens the notes in a sheet.
function notesButton(readNotes) {
  const button = el("button", { type: "button", class: "quiet-button scenario-5-button", "aria-haspopup": "dialog" }, icon("scroll-text"), WORDS.readNotes);
  button.addEventListener("click", () => readNotes(button));
  return button;
}

// Who wrote the tips and how many, one of them, and the button that opens all of the notes: one
// idea per row. The tip shown is about the draft's own mistake: the first tip that has the word
// for the place that was wrong ("path"). If no tip has it, it is the first tip.
function drawFirstTip(changeNote, writer, readNotes) {
  const tips = tipsOf(changeNote);
  const where = changeNote.draft_compared_with_approved[0]?.where;
  const about = where && tips.find((tip) => tip.toLowerCase().includes(where.toLowerCase()));
  return el(
    "div",
    { class: "scenario-5-tip" },
    facts([
      [WORDS.tipsCount(tips.length), writer.scripted ? WORDS.tipsFixed : WORDS.tipsFrom, " ", code(shortName(writer.model))],
      [about ? WORDS.tipOn(where) : WORDS.tipFirst, about || (tips[0] ?? "")],
    ]),
    notesButton(readNotes),
  );
}

// ---- The sheet with the notes: where the draft was wrong, and the whole text the local model
//      gets, with who wrote each part of it.

function openNotes(system, version, writer, opener) {
  const changeNote = version.data.change_note;
  const call = changeNote.tips_calls.at(-1);
  // The notes are the notes writer's text with lines of code's own around it. A line that is
  // also in the writer's text (`tips`) is the writer's. Lines in a row by the same hand make one group.
  const fromWriter = new Set(String(changeNote.tips ?? "").split("\n").map((line) => line.trim()).filter(Boolean));
  const groups = [];
  for (const line of changeNote.notes_for_the_next_loop.split("\n").filter((one) => one.trim())) {
    // The last line says where the notes come from, in the record's own words. It gets a label of its own.
    const by = fromWriter.has(line.trim()) ? "writer" : line.startsWith("Approved from:") ? "code-from" : "code";
    if (groups.at(-1)?.by !== by) groups.push({ by, lines: [] });
    groups.at(-1).lines.push(line);
  }
  // Who wrote a group of lines: a small label, and for two of them a small quiet line of help.
  const labels = {
    code: [WORDS.sheet.byCode, null],
    "code-from": [WORDS.sheet.byCode, withNames(WORDS.sheet.byCodeFromHelp, WORDS.sheet.recordWords)],
    writer: [WORDS.sheet.byWriter, writer.scripted ? [WORDS.sheet.byWriterFixed, " ", inWords(writer), "."] : inWords(writer)],
  };
  // The record's own names in the notes (a path, a model's full name) are set in the mono face.
  // "required flag" can be pressed for its one line. Every other word stays as it is.
  const names = [...changeNote.draft_compared_with_approved.flatMap((one) => [one.draft, one.approved]), changeNote.draft_model].filter(isCodeName);
  const marked = (text) => withNames(text.replace("required flag", "[[required-flag|required flag]]"), names);
  // The text keeps its own lines. A line that starts with "- " is a point of a list, any other line a small heading.
  const given = el(
    "div",
    { class: "scenario-5-notes" },
    groups.map((group) =>
      el(
        "div",
        { class: "scenario-5-notes-group", "data-by": group.by },
        el("p", { class: "scenario-5-notes-by", text: labels[group.by][0] }),
        labels[group.by][1] ? el("p", { class: "scenario-5-notes-help" }, labels[group.by][1]) : null,
        group.lines.map((line) => (line.startsWith("- ") ? el("p", { class: "scenario-5-point" }, marked(line.slice(2))) : el("p", {}, marked(line)))),
      ),
    ),
  );
  // The notes writer's one call, one idea per row. Its time and its cost are written as everywhere on the site.
  const rows = WORDS.sheet.callRows;
  const callFacts = call
    ? facts([
        [rows.model, inWords({ model: call.model, scripted: call.model_is_scripted })],
        [rows.outcome, code(call.outcome)],
        [rows.time, seconds(call.seconds)],
        [rows.tokens, rows.tokensOf(count(call.input_tokens), count(call.output_tokens))],
        [rows.cost, dollars(call.cost_usd)],
      ])
    : null;
  const [lineStart, lineEnd] = WORDS.sheet.line(WORDS.sheet.from[changeNote.approved_from] ?? changeNote.approved_from, WORDS.sheet.approvedBy[changeNote.approved_by] ?? changeNote.approved_by);
  openSheet({
    icon: "scroll-text",
    name: WORDS.sheet.name,
    zone: "system",
    question: WORDS.sheet.question,
    body: [
      // The sheet's one sentence. It names the notes writer, so it is built here, with the name in the mono face.
      sheetLine(lineStart, inWords(writer), lineEnd),
      el("h3", { class: "eyebrow", text: WORDS.sheet.wrong }),
      drawWrong(changeNote),
      el("h3", { class: "eyebrow", text: WORDS.sheet.given }),
      given,
      call ? el("h3", { class: "eyebrow", text: WORDS.sheet.call }) : null,
      callFacts,
      howItWorks(system, HOW.notes),
    ],
    source: WORDS.sheet.source(version.data.version, version.file),
    opener,
  });
}

// ---- The sheet behind the step "calls in": why the stronger model was called in, each model's
//      try with its runs and its test requests, and the rule in the project's own words.

function openCalledIn(system, info, loop, opener) {
  // One row for each model's try: who, what plays it, what the API test said, and under them its runs and the test's own sentence.
  const tries = facts(loop.data.attempts.map((attempt) => tryRow(info, attempt, el("span", { class: "scenario-5-try-why", text: `${WORDS.calledIn.runs(attempt.runs, attempt.repair_check.test_calls.length)}: ${attempt.repair_check.why}` }))), "scenario-5-tries");
  openSheet({
    icon: "sparkles",
    name: WORDS.calledIn.name,
    zone: "system",
    question: WORDS.calledIn.question,
    line: WORDS.calledIn.line(loop.data.why_it_escalated),
    body: [el("h3", { class: "eyebrow", text: WORDS.calledIn.tries }), tries, howItWorks(system, HOW.stronger, { open: true })],
    source: WORDS.calledIn.source(loop.data.loop, loop.file),
    opener,
  });
}

// ---- The proof, at the ending: the measured result beside the scripted scene, and the tips.
//      It opens under the foot, behind "The test behind ...".

function drawProof({ results, changeNote, writer, runs, readNotes, openSpec, openRuns }) {
  const headline = results.headline;
  const button = (sign, words, onPress) => {
    const one = el("button", { type: "button", class: "quiet-button scenario-5-button", "aria-haspopup": "dialog" }, icon(sign), words);
    one.addEventListener("click", onPress);
    return one;
  };
  const link = (words, href) => el("a", { class: "scenario-5-link", href }, words, icon("arrow-right"));

  // The measurement's own list of models says which local model was measured, and who wrote its tips.
  const student = studentOf(results);
  const tipsWriter = results.models.find((model) => model.role.includes("writer of the tips"));

  const measured = panel({
    icon: "ruler",
    title: WORDS.proof.measuredTitle,
    raised: true,
    slot: student ? el("span", { class: "scenario-5-who" }, WORDS.proof.student, " ", code(student.name)) : null,
    body: [
      el("p", { class: "note-line" }, el("span", {}, withNames(WORDS.proof.measuredWith(tipsWriter && codeName(tipsWriter.name), dollars(results.paid_spend.tips_usd)), [tipsWriter && codeName(tipsWriter.name)]))),
      pair({
        before: { share: headline.a_passed / headline.a_runs, value: `${headline.a_passed} of ${headline.a_runs}`, label: WORDS.proof.without },
        after: { share: headline.c_passed / headline.c_runs, value: `${headline.c_passed} of ${headline.c_runs}`, label: WORDS.proof.withTips },
      }),
      el("p", { class: "scenario-5-sentence", text: headline.text }),
      el("p", { class: "scenario-5-sentence scenario-5-sign" }, withNames(WORDS.proof.signTest(headline))),
      el("div", { class: "scenario-5-buttons" }, link(WORDS.switch.link, SPEC_RL), link(WORDS.proof.models, SPEC_RL_MODELS), source({ file: "spec-rl/project.json", task: headline.task })),
    ],
  });

  const notes = panel({
    icon: "scroll-text",
    title: WORDS.proof.notesTitle,
    slot: el("span", { class: "scenario-5-who" }, WORDS.proof.writtenBy, " ", inWords(writer)),
    body: [
      el("ul", { class: "scenario-5-tips" }, tipsOf(changeNote).map((tip) => el("li", { text: tip }))),
      el("div", { class: "scenario-5-buttons" }, notesButton(readNotes), button("stamp", WORDS.proof.openSpec, openSpec), button("bot", WORDS.openRuns(runs), openRuns)),
    ],
  });

  return el("section", { class: "scenario-5-proof" }, measured, notes, el("p", { class: "limit" }, el("strong", { text: WORDS.proof.limitWord }), WORDS.proof.limit));
}
