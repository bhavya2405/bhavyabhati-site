// The base run: one plain run of the agent, with nothing going wrong.
//
// It is what "Watch it run" plays by itself when a visitor arrives (task 014b). Until then it
// was the first of six numbered items, "It does the job". It is not a scenario: nothing is
// done to the system in it. A docs page goes in, the agent reads it with a real browser, the
// model writes an API spec, code checks the spec, and code accepts it when the model hands it in.
//
// The scene is "looking-inside". It runs nothing new: scene.js cuts one real run out of the
// longer recording that scenario 2 plays, and gives it here as the recording "one-run". The
// page says so once, under "About this recording". Nothing else here speaks of that longer
// recording: what is on the page is this one run (task 011).
//
// One run of the agent has no heal loop around it. On the chain it uses three of the ten
// boxes, each lit by its own recorded event (loop-chain.js, `baseRunAt`):
//   Docs page      the input, from the start. Done when the browser has read it
//   Agent writes   working, then done. It opens by itself, and the run's five steps play
//                  under it, one after the other, at level 2
//   Code checks    done when the run's own check step and accept step have passed
// The other seven boxes are stages of the loop. A single run does not have them, so they are
// not marked as reached: they say "used in the scenarios".
//
// The page starts this script's run at once. With reduced motion, and for an address that
// opens one of its boxes or parts, the run is shown at its end instead (`stage.atEnd`).
//
// Every step, time and name is read from the run's own record. Which tools a model call asked
// for is read from it too: the tool steps that follow the call. Which parts a step touches is
// read from the recording: from the dots it sends (scene.js works those out). Only the plain
// words in WORDS are written here.
//
// `stage` is made in harness.js, which lists what it can do.
//
// Front-end ideas used here, in plain words:
// - `element.dataset.state = "done"` writes the attribute data-state="done" on the element.
//   The stylesheets style by these attributes. The script never sets a color.
// - `dialog.querySelectorAll(".ar-step")` finds every element with that class inside the
//   pop-up. The panel's button uses it to press the right step inside a view, so the view
//   opens on the step the visitor asked about.
// - `void something()` runs it and gives back nothing, whatever it returns.

import { getJson, seconds } from "../dom.js";
import { openSheet } from "../sheet.js";
import { modelName, nth, toolName, yamlBlock } from "../views/shared.js";
import { modelIn, sheetLine } from "./story.js";

// The run is under seven seconds long. It plays as fast as it happened, so each step can be seen.
const RUN_SPEED = 1;
// A replayed step sends its dots in two goes: what leaves at its start, then what comes back at its end.
const LATE_MS = 520;

const WORDS = {
  // One run of the agent, on its own: the line says so, and that nothing on the page changes.
  before: "The base run: one run of the [[agent|AI agent]]. It reads a [[docs-page|docs page]] and writes the [[spec|API spec]], and nothing goes wrong.",
  action: "Play the base run",
  // The recording's honest line, behind "About this recording": which run this is, and which of
  // the longer recording's runs. Said once there: this run is taken from the rename recording.
  note: (run, place, all) => `[[run|Run ${run.run}]] of the agent (${modelName(run)}). The base run has no recording of its own yet: the run is taken from the rename recording that scenario 2 plays, the ${place} of its ${all} runs.`,
  // The words under the three worlds of the full map, for this stop.
  story: { world: "a docs page", system: "the agent writes a spec", people: "nobody is told or asked" },
  // The line when the run starts: what the visitor is watching. The steps' own sentences follow.
  playing: "The base run: one run of the agent, and nothing goes wrong. It uses three of the boxes, and the scenarios bring the rest to life.",
  // "Accepted" is not "right": the line says what code checked here. Whether the spec is right is
  // not in this one recording. And it says why seven boxes stayed quiet.
  ended: "Code checked the spec's form and [[accepted]] it. Whether it is right, only the [[api-test|API test]] can say: the base run uses three of the boxes, and the scenarios bring the rest to life.",
  endedOtherwise: "The run has ended.",
  // What the one number means: how much was read and written, and what the cost is for. All from the run's records.
  took: (page, spec, cost) => `from ${page} lines of docs to ${spec} lines of spec, for ${cost} of model calls`,
  // The docs page's line on this stop. The run was cut from a recording in which the page had just been changed.
  docs: () => "A [[vendor]]'s page about its [[api|API]], made up for my [[test-site|test site]].",
  // The repair routine did start this run, and the base run does not play that part.
  routine: "started this run: see scenario 2",
  // The docs page's word on the simple map, before the agent has read it and after.
  unread: "not read yet",
  read: "read",
  // Each step: who does it, one word for its key, one plain sentence for the panel, and the
  // longer words behind the panel's "More".
  // A key is a tool's own name. "model:" and a tool's name is a model call that asks for that tool.
  // The longer words are given the step's facts, all read from the run's records (`readSteps`):
  //   took    the step's own time
  //   asked   the tools a model call asked code to run
  //   call    which of the run's model calls this is, "1 of 2"
  //   page, spec   how many lines the docs page and the spec have
  //   validator, errors   the validator's name, and how many errors it found
  //   refusals   how many refused specs the run's limits allow
  // A tool is named as the records name it ("check the spec"). A word marked as [[tool]] can be
  // pressed for its own line (terms.js). "Plain code" is code with no AI in it.
  steps: {
    "model:fetch_page": ["the model", "asks", "The model asks code to fetch the docs page.", (fact) => `Model call ${fact.call}. Code sends the [[model]] its instructions and its task. In ${fact.took} the model asks code to run a [[tool]]: ${fact.asked}.`],
    fetch_page: ["a browser", "reads", "A real browser opens the docs page and reads its text.", (fact) => `Code runs that tool, [[fetch-page|fetch the page]], in ${fact.took}. A real [[browser]] opens the docs page, ${fact.page} lines of text, at the address code chose, not the model.`],
    "model:validate_spec": ["the model", "writes", "The model writes the API spec and asks code to check it.", (fact) => `Model call ${fact.call}. In ${fact.took} the model writes the [[spec|API spec]], ${fact.spec} lines, and asks code to run ${fact.asked}.`],
    "model:submit_spec": ["the model", "writes", "The model writes the API spec and hands it to code.", (fact) => `Model call ${fact.call}. In ${fact.took} the model writes the [[spec|API spec]], ${fact.spec} lines, and asks code to run ${fact.asked}.`],
    validate_spec: ["plain code", "checks", "Plain code checks the spec, so the model does not grade itself.", (fact) => `The model does not grade itself. Code runs [[validate-spec|check the spec]] in ${fact.took}: an OpenAPI validator${fact.validator ? `, ${fact.validator},` : ""} finds ${fact.errors} errors. Any error goes back to the model for another turn.`],
    model: ["the model", "thinks", "The model thinks.", (fact) => `Model call ${fact.call}. The model thinks, for ${fact.took}.`],
  },
  // The last step is the tool that hands the spec in. Its word is how that ended, read from the run's record.
  submit: {
    accepted: ["plain code", "accepts", "Plain code checks the spec once more and accepts it.", (fact) => `The model hands its spec to code, with [[submit-spec|submit the spec]]. In ${fact.took} code runs the validator again, then my [[content-rules|content rules]] and [[output-rules|output rules]], and [[accepted|accepts]] it. A refused spec goes back to the model, up to ${fact.refusals} times.`],
    otherwise: ["plain code", "refuses", "Plain code checks the spec once more and refuses it.", (fact) => `The model hands its spec to code, with [[submit-spec|submit the spec]]. In ${fact.took} code runs the validator again, then my [[content-rules|content rules]] and [[output-rules|output rules]], and refuses it.`],
  },
  // The tools one model call asked for, by their plain names: "check the spec", then "submit the spec".
  asked: (names) => names.map((name) => `"${name}"`).join(", then "),
  // The panel's button for three steps, named by what it shows (the other steps take the tour's
  // own names for the pop-up they open, tour.js).
  shows: { prompt: "Show the prompt and the answer", check: "Show what the check said", spec: "Read the spec" },
  // The spec's word follows the run: nothing yet, the model's draft, the draft handed in, and
  // then the run's own word for how it ended ("accepted").
  spec: {
    real: "what this run wrote",
    notYet: "not written yet",
    draft: "a draft",
    handedIn: "handed in",
    read: "Read it",
  },
  sheet: {
    name: "API spec",
    question: "What did the agent write?",
    // The sheet's one sentence, in two halves. Between them stands the model, with its name in the mono face.
    line: (run) => [`The spec that run ${run.run} wrote, with `, ". Code accepted it as well formed."],
  },
};

// How long a step took, written as every time on the site (`seconds` in dom.js): "49 ms", "1.11 s".
const tookOf = seconds;
// How many lines of a text hold something.
const linesOf = (text) => (text ?? "").split("\n").filter((one) => one.trim()).length;

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

export default async function baseRun(stage) {
  const scene = await stage.loadScene("looking-inside");
  const recording = scene.recordings["one-run"];
  const run = recording.runs[0];
  const map = stage.map;
  const accepted = run.data.end_kind === "accepted";

  // project.json lists the packages the system is built on: the OpenAPI validator's name is one of them.
  const project = await getJson("harness/project.json");
  const inRecording = recording.info.records.runs ?? [];
  const placeOfRun = inRecording.findIndex((file) => run.file.endsWith(file));
  const note = WORDS.note(run.data, nth(placeOfRun), inRecording.length);

  // The docs page as this run read it, from the page's own record.
  const page = recording.pages[0]?.data;
  const sizes = { page: linesOf(page?.text), spec: linesOf(run.data.spec) };

  // The spec opens as a sheet: from its part on the simple map, from its tile on the full
  // map, and from the last step's button ("Read the spec").
  const openSpec = (opener = null) => {
    const [lineStart, lineEnd] = WORDS.sheet.line(run.data);
    openSheet({ icon: "file-code", name: WORDS.sheet.name, zone: "system", question: WORDS.sheet.question, body: [sheetLine(lineStart, modelIn(run.data), lineEnd), yamlBlock(run.data.spec)], source: `data/${run.file}`, opener });
  };

  const validator = (project.stack?.packages ?? []).find((name) => name.includes("validator")) ?? null;
  const steps = readSteps(recording, run, openSpec, { ...sizes, validator });

  // ---- What the base run adds to the map. The spec is what this run wrote: it opens as a sheet,
  // from the top map and from the whole system below. The docs page says what was done to it.
  stage.simple({
    parts: [
      { id: "spec", touched: () => Boolean(run.data.spec), open: openSpec, ready: () => specIsThere, shows: WORDS.shows.spec },
      { id: "docs", says: () => WORDS.docs() },
    ],
  });
  stage.speed(RUN_SPEED);

  let phase = "before"; // "before", "playing" or "ended"
  let specIsThere = false; // true once every step of the run is over
  let lastPressed = null;
  let pending = []; // timers of dots still to be sent for a replayed step

  // The agent's box says which step is on, in the key's own words: "code checks". Before the
  // run, and with no key pressed, the box keeps its own word ("idle", "done").
  const sayStep = () => {
    const step = phase === "before" ? null : steps[stage.steps.pressed];
    map.simple.setStatus("agent", step ? `${step.who} ${step.word}`.trim() : null);
  };

  // Whenever a key changes: the spec follows.
  stage.onSteps = () => {
    const states = stage.steps.steps.map((step) => step.state);
    const done = states.filter((state) => state === "done").length;
    const over = done === steps.length;
    specIsThere = over && Boolean(run.data.spec);
    // The spec is there once every step is over. Its word is the run's own: "accepted". Before
    // that it is a draft from the first step that is given its text, and handed in during the
    // step that hands it in.
    const reached = (wanted) => steps.some((step, index) => wanted(step) && states[index] !== "none");
    const specWord = over ? run.data.end_kind : reached((step) => step.parts.includes("spec")) ? WORDS.spec.handedIn : reached((step) => step.givenSpec) ? WORDS.spec.draft : WORDS.spec.notYet;
    // The docs page has been read once the step that reads it is over. Both maps say so.
    const read = steps.some((step, index) => step.parts.includes("docs") && states[index] === "done");
    map.setLight("docs", read ? "done" : "idle");
    map.setStatus("docs", read ? WORDS.read : WORDS.unread);
    map.setLight("spec", !over ? "idle" : accepted ? "done" : "failed");
    map.setStatus("spec", specWord);

    const pressed = stage.steps.pressed;
    if (pressed === lastPressed) return;
    lastPressed = pressed;
    sayStep();
    for (const timer of pending) clearTimeout(timer);
    pending = [];
    const step = steps[pressed];
    if (!step) return;
    // The agent hands the spec over in its last step: a dot goes from the agent to the spec.
    // With reduced motion no dot flies, and the line is still marked as used (simple-map.js).
    if (step.parts.includes("spec")) map.fly(["agent", "spec"]);
    if (reducedMotion.matches) return;
    // After the run, pressing a key sends that step's dots once more.
    if (phase === "ended") for (const flight of step.flights) pending.push(setTimeout(() => map.fly(flight.route), flight.late ? LATE_MS : 0));
  };

  // ---- Put the recording on the map at its start.
  const reset = () => {
    phase = "before";
    stage.use(recording);
    map.setStory?.(WORDS.story);
    // Not "idle": the run's record names the loop of the repair routine that started it.
    if (run.data.loop) map.full.setStatus("temporal-server", WORDS.routine);
    stage.steps.set(steps);
  };

  // The run starts at once: the page presses this one button itself (harness.js, `run`).
  reset();
  stage.lit("all");
  stage.say(WORDS.before);
  await stage.ask([{ key: "go", label: WORDS.action }], { note });

  phase = "playing";
  stage.say(WORDS.playing);
  // A moment of the recording can put the agent's own word back ("working"). `lines` is
  // called after every moment: the box is told its step again, and the line stays as it is.
  // With reduced motion, and for an address that opens a box or a part, nothing plays: the
  // run is shown at its end.
  await stage.play(0, { speed: RUN_SPEED, lines: () => void sayStep(), atOnce: stage.atEnd });

  // The ending: what happened, and one number: how long the whole run took, from its record.
  // The agent's box goes back to its own word: "done". "Play it again" is the page's own
  // button: it starts this script afresh.
  phase = "ended";
  map.simple.setStatus("agent", null);
  await stage.end({
    words: accepted ? WORDS.ended : WORDS.endedOtherwise,
    figure: stage.figure(seconds(run.data.seconds), WORDS.took(sizes.page, sizes.spec, stage.dollars(run.data.cost_usd))),
  });
}

// ---- The steps of the run, read from its record and the recording's moments.
// Each is a step for the keys (tour-steps.js), with the dots it sends (`flights`).
// `known` is what the lines say that is the same for every step: how long the page and the spec
// are, and the validator's name.
function readSteps(recording, run, openSpec, known) {
  const runStart = recording.seconds(run.data.started_at);
  const allCalls = run.data.steps.filter((step) => step.kind === "llm_call").length;
  const refusals = run.data.limits?.find((one) => one.limit === "rejections")?.max;
  let modelCalls = 0;

  return run.data.steps.map((step, index) => {
    // A model call is named by the tool it asks for: the next step says which.
    const next = run.data.steps[index + 1];
    const isModel = step.kind === "llm_call";
    const key = !isModel ? step.name : WORDS.steps[`model:${next?.name}`] ? `model:${next.name}` : "model";
    const [who, word, plain, words] = step.name === "submit_spec" ? WORDS.submit[run.data.end_kind === "accepted" && step.outcome === "ok" ? "accepted" : "otherwise"] : (WORDS.steps[key] ?? ["", step.name.replaceAll("_", " "), null, () => ""]);
    // The tools a model call asked for: the tool steps that follow it, up to the next model call.
    const after = run.data.steps.slice(index + 1);
    const nextCall = after.findIndex((one) => one.kind === "llm_call");
    const asked = isModel ? after.slice(0, nextCall < 0 ? after.length : nextCall).map((one) => toolName(one.name)) : [];
    // Which model call this is: the first, the second ... of the run.
    const call = isModel ? modelCalls++ : null;
    // The validator's answer starts "valid: yes", then "errors (0):".
    const errors = step.returned?.match(/errors \((\d+)\)/)?.[1] ?? "no";
    const line = words({ ...known, took: tookOf(step.seconds), asked: WORDS.asked(asked), call: `${call + 1} of ${allCalls}`, errors, refusals });
    const from = runStart + step.at_seconds;
    const to = from + step.seconds;

    // The dots this step sends, from the recording's own moments: at its start, and at its end.
    const flights = recording.moments
      .filter((moment) => moment.fly && moment.t >= from - 0.0005 && moment.t <= to + 0.0005)
      .map((moment) => ({ route: moment.fly, late: moment.t > from + 0.0005 }));
    // Where those dots go says which parts the step touches: the docs page, for the step that reads it.
    const parts = ["agent"];
    if (flights.some((flight) => flight.route.includes("fake-docs-site"))) parts.push("docs");
    // The agent hands the spec over in its submit step.
    if (step.name === "submit_spec" && run.data.spec) parts.push("spec");

    // Where the panel's button leads, opened on this very step:
    //   a model call      the trace, on that call (the first, the second ... model call of the run)
    //   reading the page  the browser
    //   the check         the agent's run, on this step
    //   the submit        the spec itself
    const record = isModel
      ? { part: "langsmith", label: call === 0 ? WORDS.shows.prompt : null, pick: (dialog) => dialog.querySelectorAll(".tree button.kind-model")[call]?.click() }
      : step.name === "fetch_page"
        ? { part: "browser" }
        : step.name === "submit_spec" && run.data.spec
          ? { open: openSpec, label: WORDS.shows.spec }
          : { part: "agent", label: step.name === "validate_spec" ? WORDS.shows.check : null, pick: (dialog) => dialog.querySelectorAll("button.ar-step")[index]?.click() };

    return {
      who,
      word,
      plain,
      line,
      // The run plays inside Agent writes: every one of its steps is that box's.
      box: "agent",
      parts,
      // The step's own time, from the run's record: the number on its key.
      seconds: step.seconds,
      // The tiles of the whole system this step is about, for the step numbers on them (tour.js).
      // The step that reads the page is the browser's too. The spec's tile is "The spec".
      tiles: parts.flatMap((id) => (id === "docs" ? ["fake-docs-site", "browser"] : id === "spec" ? ["versions-rollback"] : [id])),
      flights,
      record,
      // This step is given the spec's text: the model's draft exists by now.
      givenSpec: Boolean(step.given?.yaml),
      // The step starts when its small name inside the agent lights up (scene.js adds that moment).
      when: (moment) => moment.chip?.[1] === true && Math.abs(moment.t - from) < 0.0005,
    };
  });
}
