// Load one recorded scene from data/harness/scenes/ and turn each recording into a timeline the map can play.
//
// A scene is one situation of the demo, for example "a vendor renames a field". It has one
// recording for each way it can end. A recording has a list of events with times, and files
// with the real records behind them: the runs, the traces, the spans, the Temporal history,
// the cards, the decision, the versions.
//
// This file adds nothing of its own. It reads those records and works out two things:
//
// 1. `moments`: what the map shows, in time order. A moment lights a part, sends a dot from
//    one part to another, or tells the tour what just happened. Every moment comes from a
//    real record and carries that record's time.
// 2. `inside`: for each part of the map, the list of real things that are in it (the spans,
//    the cards, the runs), each with a time. The count on a part and the view that opens
//    when the part is clicked both read this list, so they agree.
//
// Two honest limits of the times:
// - A step's time is when it ended in the agent. When its trace reached LangSmith, or its span
//   reached the telemetry, is not recorded. The map shows the dot at the step's own time.
// - The recording has no event for the start of the API test, so the moment the Live page's
//   "API test" box turned blue is used for it.
//
// Times are seconds since the visitor's first action, the same clock the recording uses (`t`).
// The part names used here ("run-log", "langsmith") are the ids of data/harness/system.json.

import { getJson } from "./dom.js";

// The three places a finished step of a run is written to: the run log, the trace, the telemetry.
const STEP_GOES_TO = ["run-log", "langsmith", "grafana"];

// The recording's event kinds that tell of something written to the run log.
const RUN_LOG_KINDS = new Set([
  "loop_started", "page_checked", "run_started", "run_ended", "diagnosis", "escalated", "api_test",
  "decision", "review", "lesson", "version", "change_note", "tips", "not_asked_again", "loop_ended",
]);

const byTime = (a, b) => a.t - b.t;

// Load a scene: its scene.json, and every record file of every recording.
// `only` is a list of recording names: load these and leave the others (the attack scene has eleven).
export async function loadScene(sceneName, { only = null } = {}) {
  const folder = `harness/scenes/${sceneName}/`;
  const scene = await getJson(`${folder}scene.json`);
  const recordings = {};
  await Promise.all(
    scene.recordings
      .filter((info) => !only || only.includes(info.recording))
      .map(async (info) => {
        recordings[info.recording] = await loadRecording(folder, info);
      }),
  );
  // A scene that runs nothing new ("looking inside") names a recording of another scene and
  // one run of it. Its one recording here is that run alone.
  if (scene.uses_recording) {
    const [, otherScene, otherRecording] = scene.uses_recording.match(/^\.\.\/([^/]+)\/([^/]+)\/recording\.json$/) ?? [];
    const runFile = scene.views?.map((view) => view.file.match(/\/runs\/run-(\d+)\.json$/)).find(Boolean);
    if (otherScene && runFile) {
      const other = await loadScene(otherScene, { only: [otherRecording] });
      recordings["one-run"] = oneRunOf(other.recordings[otherRecording], Number(runFile[1]));
    }
  }
  return { name: sceneName, folder, info: scene, recordings };
}

// Load one more recording of a scene that was loaded with `only`.
export async function loadMore(scene, recordingName) {
  if (!scene.recordings[recordingName]) {
    const info = scene.info.recordings.find((one) => one.recording === recordingName);
    scene.recordings[recordingName] = await loadRecording(scene.folder, info);
  }
  return scene.recordings[recordingName];
}

async function loadRecording(folder, info) {
  // Load a list of record files. Each comes back as { file, data }, so a view can name its file.
  const load = (paths) => Promise.all((paths ?? []).map(async (file) => ({ file: folder + file, data: await getJson(folder + file) })));
  const records = info.records;
  const [pages, loops, runs, traces, temporal, cards, decisions, versions, telemetry] = await Promise.all([
    load(records.pages), load(records.loops), load(records.runs), load(records.traces), load(records.temporal),
    load(records.cards), load(records.decisions), load(records.versions),
    records.telemetry ? load([records.telemetry]) : [],
  ]);
  pages.sort((a, b) => a.data.order_in_the_scene - b.data.order_in_the_scene);

  return build({
    name: info.recording,
    choice: info.choice,
    info,
    folder,
    pages, loops, runs, traces, temporal, cards, decisions, versions,
    telemetry: telemetry[0] ?? null,
    screenshots: (records.screenshots ?? []).map((shot) => ({ ...shot, file: folder + shot.file })),
  });
}

// Work out the timeline of a recording from its records.
function build(recording) {
  const { info } = recording;
  // The recording's clock starts at recorded_at. The record files hold full dates, so
  // seconds(date) puts any of them on the recording's clock.
  const start = Date.parse(info.recorded_at);
  recording.seconds = (date) => (Date.parse(date) - start) / 1000;

  recording.steps = recording.steps ?? visitorSteps(info.events);
  recording.inside = whatIsInsideEachPart(recording);
  recording.moments = momentsOf(recording);

  // A record with a broken time would freeze the player without a word. Say so here.
  const broken = recording.moments.find((moment) => Number.isNaN(moment.t));
  if (broken) throw new Error(`The recording "${info.recording}" has a record without a time.`);
  return recording;
}

// One run, cut out of a longer recording: the run's own records and nothing else. Its clock
// starts when the run started. Nothing is added: every record is the longer recording's own.
// `cutFrom` names the recording it was cut from, so the page can say so.
function oneRunOf(whole, runNumber) {
  const run = whole.runs.find((one) => one.data.run === runNumber);
  const startedAt = whole.seconds(run.data.started_at);
  const endedAt = startedAt + run.data.seconds;
  // The page as it was when the run read it: the last one that was there by then.
  const page = whole.inside["fake-docs-site"].filter((one) => one.t <= startedAt).at(-1);
  const events = whole.info.events
    .filter((event) => event.run === runNumber && event.kind !== "box" && event.t >= startedAt - 0.01 && event.t <= endedAt + 0.5)
    .map((event) => ({ ...event, t: event.t - startedAt, loop: undefined }));
  const telemetry = whole.telemetry && { ...whole.telemetry, data: { ...whole.telemetry.data, runs: whole.telemetry.data.runs.filter((one) => one.run === runNumber) } };
  return build({
    name: "one-run",
    choice: null,
    cutFrom: { scene: whole.info.scene, recording: whole.name, run: runNumber },
    info: { ...whole.info, recording: "one-run", recorded_at: run.data.started_at, seconds: run.data.seconds, cost_usd: run.data.cost_usd, events, loops: [] },
    folder: whole.folder,
    pages: page ? [{ file: page.file, data: page.data }] : [],
    loops: [],
    runs: [run],
    traces: whole.traces.filter((trace) => trace.data.run === runNumber),
    temporal: [],
    cards: [],
    decisions: [],
    versions: [],
    telemetry,
    screenshots: whole.screenshots.filter((shot) => shot.file.includes(`run-${runNumber}`)),
    // The visitor's one step: start the run.
    steps: [{ from: 0, until: Infinity }],
  });
}

// The visitor's steps. Each is a run of "action" events with nothing between them: the
// visitor does something, then the system answers until the next action. A step has the time
// it starts at and the time the next step starts at (Infinity for the last one).
function visitorSteps(events) {
  const steps = [];
  let lastWasAction = false;
  for (const event of events) {
    if (event.kind === "action" && !lastWasAction) steps.push({ from: event.t, until: Infinity });
    lastWasAction = event.kind === "action";
  }
  steps.forEach((step, index) => {
    if (steps[index + 1]) step.until = steps[index + 1].from;
  });
  return steps;
}

// An action is given as the command the demo types. The command's script says what the action does.
const ACTION_SCRIPTS = [
  ["set_break", "page"], // changes the docs page
  ["review.py", "answer"], // a person answers a request
  ["heal_workflow.py", "routine"], // starts the repair routine once
  ["schedule.py", "schedule"], // starts the schedule: the routine runs every minute
  ["run_agent.py", "run"], // runs the agent once, with no routine around it
  ["worker.py", "worker"], // starts a worker: the process that runs the routine's steps
  ["write_tips.py", "tips"], // asks the notes writer for tips
];
// What an action does: "page", "answer", "routine", "schedule", "run", "worker", "tips", or null.
export const actionKind = (event) => (event.kind === "action" ? (ACTION_SCRIPTS.find(([script]) => event.command?.includes(script))?.[1] ?? null) : null);
const changesThePage = (event) => actionKind(event) === "page";

// What happens inside a run that is worth a word on the agent's tile, by the kind of the recording's event.
const RUN_FLAGS = {
  reminder: ["reminded to submit", "waiting"],
  spec_rejected: ["spec refused by code", "failed"],
  tool_denied: ["tool call refused", "failed"],
  ignored_by_code: ["ignored by code", "stopped"],
  security: ["security event", "failed"],
};

// For each part of the map: the real things in it, each with the time `t` it is there from.
function whatIsInsideEachPart(recording) {
  const { info, seconds } = recording;
  const events = info.events;
  const eventTime = (kind, match = () => true) => events.find((event) => event.kind === kind && match(event))?.t ?? Infinity;

  // The docs page: the first page is there from the start. Page N+1 is there from the N-th action that changes the page.
  const pageChanges = events.filter(changesThePage).map((event) => event.t);
  const pages = recording.pages.map((page, index) => ({ t: index === 0 ? -Infinity : (pageChanges[index - 1] ?? Infinity), ...page }));

  // The agent's runs, and every finished step of them.
  const runs = recording.runs.map((run) => ({ t: seconds(run.data.started_at), ...run }));
  const runSteps = recording.runs.flatMap((run) =>
    run.data.steps.map((step) => ({
      t: seconds(run.data.started_at) + step.at_seconds + step.seconds,
      run: run.data.run,
      file: run.file,
      step,
    })),
  );

  // The browser read the page for the repair routine's own check, and for each run's fetch_page.
  const pageChecks = recording.loops
    .filter((loop) => loop.data.detect?.checked_at)
    .map((loop) => ({ t: seconds(loop.data.detect.checked_at), file: loop.file, check: loop.data.detect }));
  const pageReads = [...pageChecks, ...runSteps.filter(({ step }) => step.name === "fetch_page")];

  // What was written to the run log: the recording's own sentences, and one line for each step of a run.
  const entries = [
    ...events.filter((event) => RUN_LOG_KINDS.has(event.kind)).map((event) => ({ t: event.t, text: event.text, file: event.record ? recording.folder + event.record : null })),
    ...runSteps.map(({ t, run, file, step }) => ({ t, text: `Run ${run}, step ${step.step}: ${step.kind} ${step.name} (${step.outcome})`, file })),
  ];

  // A decision reaches the reviewer only when the routine waited for a person, at the time its card arrived.
  const requests = recording.decisions.flatMap((decision) => {
    const waiting = events.find((event) => event.kind === "waiting" && event.decision === decision.data.decision);
    if (!waiting) return [];
    const card = events.find((event) => event.kind === "card" && event.t >= waiting.t);
    const reviewedAt = eventTime("review", (event) => event.decision === decision.data.decision);
    return [{ t: card?.t ?? waiting.t, reviewedAt, ...decision }];
  });

  // The API tests. A loop keeps every try's test in its record, also a first try that failed and
  // led to no decision. A decision's own test is added when no loop record holds it.
  const testsOfLoops = recording.loops.flatMap((loop) => (loop.data.attempts ?? []).filter((attempt) => attempt.repair_check).map((attempt) => ({ file: loop.file, check: attempt.repair_check })));
  const known = new Set(testsOfLoops.map((one) => one.check.repair_check));
  const testsOfDecisions = recording.decisions.filter((decision) => decision.data.repair_check && !known.has(decision.data.repair_check.repair_check)).map((decision) => ({ file: decision.file, check: decision.data.repair_check }));
  const apiTests = [...testsOfLoops, ...testsOfDecisions].flatMap(({ file, check }) => (check.test_calls ?? []).map((call) => ({ t: seconds(check.made_at), file, call, check: check.repair_check })));

  const inside = {
    "fake-docs-site": pages,
    "fake-api": apiTests,
    browser: pageReads,
    agent: runs,
    "temporal-server": recording.temporal.flatMap((history) => history.data.events.map((event) => ({ t: seconds(event.at), file: history.file, event }))),
    "run-log": entries,
    // A trace read from the local copy has messages and no steps (see data/harness/README.md). It is shown whole once its run has ended.
    langsmith: recording.traces.flatMap((trace) =>
      (trace.data.steps ?? []).map((step) => ({ t: seconds(step.started_at) + step.seconds, run: trace.data.run, file: trace.file, step })),
    ),
    grafana: (recording.telemetry?.data.runs ?? []).flatMap((run) =>
      run.spans.map((span) => ({ t: seconds(span.started_at) + span.seconds, run: run.run, file: recording.telemetry.file, span })),
    ),
    "versions-rollback": recording.versions.map((version) => ({ t: eventTime("version", (event) => event.version === version.data.version), ...version })),
    "alert-catcher": recording.cards.map((card) => ({ t: eventTime("card", (event) => recording.folder + event.record === card.file), ...card })),
    reviewer: requests,
  };
  for (const things of Object.values(inside)) things.sort(byTime);
  return inside;
}

// The moments of a recording: what the map does, in time order.
function momentsOf(recording) {
  const { info, seconds } = recording;
  const moments = [];
  const add = (t, moment) => moments.push({ t, ...moment });
  const fly = (t, ...route) => add(t, { fly: route });
  const light = (t, part, state) => add(t, { light: [part, state] });

  // 1. The recording's own events.
  let aPersonIsAskedFor = false;
  for (const event of info.events) {
    const t = event.t;
    const does = actionKind(event);
    if (does === "page") add(t, { light: ["fake-docs-site", "changed"], pageChanged: true });
    if (does === "answer") fly(t, "reviewer", "temporal-server");
    if (does === "routine") add(t, { light: ["temporal-server", "working"], routineStep: "starting" });
    if (does === "schedule") add(t, { light: ["temporal-server", "waiting"], routineStep: "scheduled" });
    if (does === "worker") add(t, { light: ["temporal-server", "working"], routineStep: "worker" });
    if (does === "tips") add(t, { flag: ["versions-rollback", "tips being written", "working"] });

    if (["loop_started", "page_checked", "diagnosis", "api_test", "decision", "change_note", "loop_ended", "lesson", "escalated", "not_asked_again", "tips"].includes(event.kind)) {
      fly(t, "temporal-server", "run-log");
    }
    // A new loop starts clean: the flags of the loop before it come off.
    if (event.kind === "loop_started") {
      add(t, { loopStarted: event.loop, flag: ["temporal-server", null] });
      add(t, { flag: ["agent", null] });
    }
    if (event.kind === "run_started") {
      // A run inside a loop is started by the repair routine. A run on its own is started by the visitor.
      if (event.loop !== undefined) fly(t, "temporal-server", "agent");
      const run = recording.runs.find((one) => one.data.run === event.run)?.data;
      add(t, { light: ["agent", "working"], runStarted: event.run, model: run?.model ?? null, scripted: run?.model_is_scripted ?? null });
    }
    if (event.kind === "run_ended") {
      light(t, "agent", "done");
      if (event.loop !== undefined) fly(t, "agent", "temporal-server");
    }
    if (RUN_FLAGS[event.kind]) add(t, { flag: ["agent", ...RUN_FLAGS[event.kind]], inRun: event.kind, text: event.text });
    // The stronger model is called in: the next runs are its runs.
    if (event.kind === "escalated") add(t, { flag: ["agent", "stronger model called in", "working"], escalated: true, text: event.text });
    // The worker process died. The routine itself is kept by Temporal, so it is waiting, not lost.
    // The recording lists the worker's death at the same time as the visitor's next action, just before it.
    // A hair earlier puts it at the end of the step it ends, not at the start of the next one.
    if (event.kind === "worker_died") add(t - 0.001, { light: ["temporal-server", "failed"], routineStep: "died", workerDied: true, text: event.text });
    if (event.kind === "lesson") add(t, { flag: ["temporal-server", "lesson saved", "done"], lesson: true, text: event.text });
    if (event.kind === "not_asked_again") add(t, { flag: ["temporal-server", "already answered", "stopped"], notAskedAgain: true, text: event.text });
    if (event.kind === "tips") add(t, { flag: ["versions-rollback", "tips saved", "done"], tips: true, text: event.text });
    if (event.kind === "page_checked") add(t, { pageChecked: true, text: event.text });
    if (event.kind === "diagnosis") add(t, { diagnosis: event.diagnosis, text: event.text });
    if (event.kind === "api_test") add(t, { apiTest: event.repair_check, text: event.text });
    if (event.kind === "decision") add(t, { decision: event.decision, text: event.text });
    // The API test has no event for its start. The Live page's "API test" box turning blue is that start.
    if (event.kind === "box" && event.box === "api") {
      if (event.state === "blue") {
        light(t, "fake-api", "working");
        fly(t, "temporal-server", "fake-api");
      } else if (event.state !== "grey") {
        light(t, "fake-api", event.state === "green" ? "done" : "failed");
        fly(t, "fake-api", "temporal-server");
      }
    }
    if (event.kind === "waiting") aPersonIsAskedFor = true;
    if (event.kind === "card") {
      fly(t, "temporal-server", "alert-catcher");
      add(t, { light: ["alert-catcher", "done"], card: recording.folder + event.record });
      if (aPersonIsAskedFor) {
        // The card that asks for a review reaches the reviewer.
        fly(t, "alert-catcher", "reviewer");
        add(t, { light: ["reviewer", "waiting"], request: recording.folder + event.record });
      }
    }
    if (event.kind === "review") {
      aPersonIsAskedFor = false;
      const decision = recording.decisions.find((one) => one.data.decision === event.decision);
      const outcome = decision?.data.review?.outcome ?? null;
      // A rejection is an answer, not a failure: the reviewer's light is "stopped", not "failed".
      add(t, { light: ["reviewer", outcome === "rejected" ? "stopped" : "done"], reviewed: outcome });
      fly(t, "temporal-server", "run-log");
    }
    if (event.kind === "version") {
      fly(t, "temporal-server", "versions-rollback");
      add(t, { light: ["versions-rollback", "done"], published: event.version });
    }
    // How a loop ended, in the loop's own word: unchanged, auto_published, rejected, failed...
    if (event.kind === "loop_ended") {
      const loop = recording.loops.find((one) => one.data.loop === event.loop)?.data;
      add(t, { loopEnded: event.loop, outcome: loop?.outcome ?? null, text: event.text });
    }
  }

  // 2. Temporal's own history: which step of the repair routine it is on.
  for (const history of recording.temporal) {
    const loop = recording.loops.find((one) => one.data.loop === history.data.loop);
    for (const event of history.data.events) {
      const t = seconds(event.at);
      if (event.kind === "workflow_execution_started") light(t, "temporal-server", "working");
      if (event.kind === "activity_task_started") {
        add(t, { light: ["temporal-server", "working"], routineStep: event.activity });
        if (event.activity === "check") {
          light(t, "browser", "working");
          fly(t, "temporal-server", "browser", "fake-docs-site");
        }
      }
      if (event.kind === "activity_task_completed" && event.activity === "check") {
        fly(t, "fake-docs-site", "browser", "temporal-server");
        light(t, "browser", "done");
      }
      if (event.kind === "timer_started") add(t, { light: ["temporal-server", "waiting"], routineStep: "waiting" });
      if (event.kind === "workflow_execution_signaled") light(t, "temporal-server", "working");
      if (event.kind === "workflow_execution_completed") {
        // The routine ends "done" when its loop published a version, "failed" when the fix
        // failed, and "stopped" when it published nothing for another reason.
        const outcome = loop?.data.outcome ?? null;
        const published = loop?.data.published_version !== null && loop?.data.published_version !== undefined;
        const state = published ? "done" : outcome === "failed" ? "failed" : outcome === "needs_review" ? "waiting" : "stopped";
        add(t, { light: ["temporal-server", state], routineStep: `ended:${outcome}` });
      }
    }
  }

  // 3. Every step of every run: a model call, or a tool call.
  for (const run of recording.runs) {
    const runStart = seconds(run.data.started_at);
    for (const step of run.data.steps) {
      const from = runStart + step.at_seconds;
      const to = from + step.seconds;
      // The small name inside the agent's box that lights up: the model, or the tool (fetch_page -> fetch-page).
      const chip = step.kind === "llm_call" ? "model" : step.name.replaceAll("_", "-");
      add(from, { chip: [chip, true] });
      add(to, { chip: [chip, false] });
      if (step.name === "fetch_page") {
        light(from, "browser", "working");
        fly(from, "agent", "browser", "fake-docs-site");
        fly(to, "fake-docs-site", "browser", "agent");
        light(to, "browser", "done");
      }
      // The finished step is written down in three places.
      for (const place of STEP_GOES_TO) fly(to, "agent", place);
    }
  }

  // A store lights up once it holds something.
  for (const part of STEP_GOES_TO) {
    const first = recording.inside[part][0];
    if (first) light(first.t, part, "done");
  }

  // Sort by time. The sort keeps the order above for moments at the same time.
  return moments.sort(byTime);
}
