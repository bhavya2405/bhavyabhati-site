// Scenario 1: "It repairs itself." (It was stop 2 of the tour, and number 2 of six until task 014b.)
//
// In the recording, one optional field is added to the docs page, and then nothing is done by
// hand. A schedule runs the repair routine every minute. Its next check finds the change, the
// agent writes a new spec twice, code tests it on the API, and because nothing old breaks, the
// rules publish the new spec and the team gets a green card. Nobody is asked.
//
// The scene is "safe-change". It has one recording, with two actions of the demo:
//   step 0  start the schedule. Its first check finds no change, and calls no AI.
//   step 1  add the field. About a minute later the next check finds it and repairs the spec.
//
// The scenario starts empty (task 011): nothing of the recording is shown before the visitor
// presses. The first button plays step 0, the schedule's first quiet check. The second plays
// step 1, the change and its repair.
//
// What is on the simple map: the docs page and the agent of the base run, and four parts that are
// new here: the repair routine, the API, the published spec and the alerts (the team's channel).
// That is six parts, the most a stop shows. The story is six keys.
// The card the team gets is one press away ("Show the chat card" at the ending, or the Alerts part).
//
// Two runs of the agent write the new spec, and they must agree. Both belong to step 3, "the
// agent rewrites". Step 4, "code tests", starts when code sends its first request to the API.
//
// Two fresh readers went through this stop (task 007) and asked: which field? Who decides that
// a change is safe? Is the API real? What does the wait mean? So every word here that can be a
// real value is one: the field's name, the wait, the count of test requests, the version
// numbers and the cost are read from the recording's own records in `factsOf`. Only the plain
// words in WORDS are written here. A word in [[double brackets]] can be pressed for its one
// line (terms.js).
//
// `stage` is made in tour.js, which lists what it can do. scenario-2.js is the pattern for a stop
// that waits for an answer.
//
// One front-end idea used here: `document.documentElement` is the page's <html> element. The
// script puts the class "scenario-1" on it, so the rules in styles/scenarios/scenario-1.css (which all start
// with .scenario-1) apply on this stop and on no other.

import { dollars, seconds } from "../dom.js";
import { nth } from "../views/shared.js";
import { changes, noteOf, notices, parts, publishes, rewrites, tests } from "./story.js";

// How long the screen stays on each step of the story at least, in milliseconds. The steps of
// this recording follow each other fast, and each has a sentence to read. (Two readers in a row
// said that a shorter time was too short.)
const HOLD_MS = 3800;

const WORDS = {
  // One short sentence (the first screen may hold two, and the foot has the other). "changed" can
  // be pressed: its line says how code sees a change. Which field is added is in step 1.
  before: () => "Every minute here, the [[repair-routine|repair routine]] checks whether the docs page [[fingerprint|changed]].",
  start: "Start the schedule",
  // The button names what the press does to the system, as the recording's own action says
  // it: "Add an optional field, website, to the docs page." (task 014c).
  action: "Add a field",
  // After step 0: what the first check found, from the loop's own record. And what the next press plays.
  firstCheck: (fact) => `The first check found the page unchanged. It called no AI and cost ${fact.checkCost}.`,
  nextPress: "Plays the next recorded action: I add one optional field to the docs page.",
  // Behind "Show what was recorded": what this recording is, and what it starts from.
  // One sentence, in place of the one every stop shares (story.js). What a reset does is the
  // scene's own `starts_after`.
  note: (fact) => `A recording of the real system at work, on my test site, made right after a reset, which puts the first spec back by publishing it as a new version: here, version ${fact.versionBefore}.`,
  // The few words under each world's name on the full map.
  story: { world: "a field is added", system: "it fixes the spec itself", people: "the team is told, nobody is asked" },
  // Step 0, when the visitor plays the recording from its start.
  scheduleStarted: "The schedule is started. Watch its first check.",
  // The clock runs fast through the wait. The line says so, because the jump looked like a fault.
  playing: "The field is on the page. The wait for the next check is played fast.",
  // The story's six steps: one or two sentences each, for the panel.
  steps: {
    changes: (fact) => `In the recording, I add one optional field to the [[docs-page|docs page]]: ${fact.field}. Nobody tells the system.`,
    notices: (fact) => `${fact.wait} after the change, the [[schedule]] starts the next check. The page's text has a new [[fingerprint]]: code sees that, with no AI. Any edit does it, even a typo, and the agent then runs.`,
    // The runs are given the page and not the old spec: their traces show every message they got.
    rewrites: (fact) => `${fact.runs} [[second-run|separate runs]] of the agent each write a whole new spec, without seeing the old one. They agree. Code finds what changed: ${fact.field} is new${fact.breaks ? "" : ", nothing old is gone"}.`,
    tests: (fact) =>
      `Code sends the API ${fact.calls} [[api-test|test requests]]: one with every field and one with only the required ones, from the new spec and from the old. It accepts ${fact.accepted === fact.calls ? `all ${fact.calls}` : `${fact.accepted} of ${fact.calls}`}.`,
    decides: (fact) => `The [[rules]] are fixed code, not the model. A field was added, and the API still accepts ${fact.oldAccepted} of ${fact.oldCalls} requests built from the old spec: a [[safe-change|safe change]], so they publish and ask nobody.`,
    publishes: (fact) => `The routine publishes the new spec as [[published-spec|version ${fact.versionAfter}]] and sends a [[alert-card|card]] to the team's chat channel, here a stand-in on my laptop. Nobody is asked.`,
  },
  // The step this stop adds to the shared ones: the rules, on the key and in the panel. Its
  // record is the decision. On this stop nobody is asked, so the button is named for what shows.
  rules: { who: "rules in code", word: "decide" },
  rulesRecord: "Show the rule and its evidence",
  // The few words under a part's name on the map, where the state's own word says too little.
  status: {
    // Each of the routine's is [the words for the whole system, the same in three words or fewer for the top map].
    lastCheck: ["page unchanged: no AI ran", "no change"],
    nextCheck: (fact) => [`waits ${fact.wait} for its next check, played fast`, `waits ${fact.wait}`],
    run: (number, all) => [`agent run ${number} of ${all}: they must agree`, `${nth(number - 1)} agent run`],
    testing: ["testing the spec on the API", "tests the spec"],
    added: (fact) => `+ ${fact.field}`,
    accepted: (fact) => `${fact.accepted}/${fact.calls} accepted`,
    version: (number) => `version ${number}`,
    // How many cards the team has got so far, counted from the recording's cards. Short words:
    // on a phone the part is narrow. The card itself is one press away.
    cards: (sent) => [sent === 1 ? "one chat card sent" : `${sent} chat cards sent`, sent === 1 ? "card sent" : `${sent} cards sent`],
  },
  // A part's line: on the map while the part is new (`is`), and in the panel when it is pressed
  // (`says`). The agent and the API keep the lines every stop shares (simple-map.js).
  parts: {
    // `laterStop1` is true when the recording of the base run was made after this one: then its page has
    // a renamed field, and its version number is higher.
    docs: (fact) => `A made-up [[vendor]]'s page about its [[api|API]], on my [[test-site|test site]]. In this recording I add one optional field to it: ${fact.field}.${fact.laterStop1 ? " The base run plays a later recording, where scenario 2's rename is already on the page." : ""}`,
    routine: (fact) => `[[repair-routine|Plain code]], no AI, started every minute here by a [[schedule]]. Its check before the change found the page's text the same, by its [[fingerprint]]: it called no AI and cost ${fact.checkCost}.`,
    publishedIs: "The live spec, not a draft.",
    // `version` is the version this recording has published by now, if it has published one (simple-map.js).
    published: (fact, version) =>
      `The [[published-spec|live spec]], the one other programs would use: here a file on my laptop. Each publish gives it a new number: ${fact.versionBefore} before the change${version ? `, ${version} after` : ""}.${fact.laterStop1 ? " The base run plays a later recording, so its number is higher." : ""}`,
  },
  ended: "[[safe-change|Old requests still work]], so the [[rules]] published it. Nobody was asked.",
  endedOtherwise: "The recording has ended.",
  // Most of the time is the wait for the next check, so the wait is named beside the whole.
  took: (fact) => `from change to spec, ${fact.wait} of it waiting, for ${fact.repairCost}`,
  nobodyAsked: "nobody asked",
  more: { alert: "Show the chat card" },
};

// The two actions of the recording, by their place in it.
const START_THE_SCHEDULE = 0;
const ADD_THE_FIELD = 1;

export default async function scenario1(stage) {
  document.documentElement.classList.add("scenario-1");
  // The base run plays one run out of the rename's recording. Only its date is needed here, so none of its records are loaded.
  const [scene, rename] = await Promise.all([stage.loadScene("safe-change"), stage.loadScene("breaking-change", { only: [] })]);
  const recording = scene.recordings[scene.info.recordings[0].recording];

  // The repair: the loop that published a version.
  const repair = recording.loops.find((loop) => loop.data.published_version !== null)?.data;
  const fact = { ...factsOf(recording, repair), laterStop1: Date.parse(rename.info.recordings[0].recorded_at) > Date.parse(recording.info.recorded_at) };
  const map = stage.map;

  // The parts. Three of them say more here than the line every stop shares: which field the
  // page gets, what the routine's quiet check cost, and what "published" means, each with this
  // recording's own values.
  stage.simple({
    parts: parts(
      { id: "docs", says: () => WORDS.parts.docs(fact) },
      "api",
      "agent",
      { id: "spec", is: WORDS.parts.publishedIs, says: ({ version }) => WORDS.parts.published(fact, version) },
      { id: "routine", says: () => WORDS.parts.routine(fact) },
    ),
  });

  // The story. Five steps are the shared ones, with this stop's own sentences. The fifth is
  // this stop's own: the rules decide. Its record is the decision, with the evidence it had.
  const story = [
    { ...changes(WORDS.steps.changes(fact)), plain: "In the recording, I add one optional field to the docs page." },
    { ...notices(WORDS.steps.notices(fact)), plain: "The routine's next check, started by its schedule, finds the change." },
    // The routine starts both runs, so it is lit with the agent. The runs write the spec.
    { ...rewrites(WORDS.steps.rewrites(fact)), plain: `${fact.runs} separate runs of the agent each write a new spec, and they agree.`, parts: ["routine", "agent", "docs", "spec"] },
    // The test starts when the API gets its first request: the second run is part of step 3.
    { ...tests(WORDS.steps.tests(fact)), parts: ["routine", "api"], when: (moment) => moment.light?.[0] === "fake-api" && moment.light[1] === "working" },
    { ...WORDS.rules, plain: "Rules in code decide: nothing old breaks, so they publish and ask nobody.", line: WORDS.steps.decides(fact), parts: ["routine"], record: { part: "reviewer", label: WORDS.rulesRecord }, when: (moment) => moment.decision !== undefined },
    // The step's sentence names the card too, so the alerts are lit with it.
    { ...publishes(WORDS.steps.publishes(fact)), plain: "The routine publishes the new spec and tells the team with a card.", parts: ["routine", "spec", "alerts"] },
  ].map((step) => ({ ...step, hold: HOLD_MS }));

  // The scenario starts empty. "Play it again" is the page's own button: it starts this
  // script afresh, so the loop below goes round once.
  for (;;) {
    // Before the visitor acts: nothing has happened. One line, one button.
    stage.use(recording);
    stage.steps.set(story);
    stage.show();
    stage.say(WORDS.before(fact));
    await stage.ask([{ key: "go", label: WORDS.start }], { note: noteOf(recording, WORDS.note(fact)), phase: "before" });

    // Step 0: the schedule is started, and its first check finds the page unchanged.
    stage.say(WORDS.scheduleStarted);
    await stage.play(START_THE_SCHEDULE);
    stage.say(WORDS.firstCheck(fact));
    await stage.ask([{ key: "go", label: WORDS.action }], { note: WORDS.nextPress, phase: "waiting" });

    // The field is added. From here the system works alone, to the end of the recording.
    stage.say(WORDS.playing);
    await stage.play(ADD_THE_FIELD, {
      // Nothing is said on the line while it plays. A moment only puts a few words on a part.
      lines(moment) {
        // The page has changed, and the routine is not running: the schedule waits for its minute.
        if (moment.pageChanged) {
          map.simple.setStatus("docs", WORDS.status.added(fact));
          map.setStatus("temporal-server", ...WORDS.status.nextCheck(fact));
        }
        // Which of the repair's runs of the agent this is. The routine's step that makes a run
        // (`routineStep`, from moments.js) comes a moment before the run starts, with shared
        // words of its own ("first agent run"). The same words are put there, so they do not change twice.
        const run = moment.runStarted ?? fact.runOfStep[moment.routineStep];
        if (run !== undefined && repair.runs.includes(run)) map.setStatus("temporal-server", ...WORDS.status.run(repair.runs.indexOf(run) + 1, fact.runs));
        // The API's light goes to "working" when the test starts (scene.js).
        if (moment.light?.[0] === "fake-api" && moment.light[1] === "working") map.setStatus("temporal-server", ...WORDS.status.testing);
        if (moment.apiTest !== undefined) map.simple.setStatus("api", WORDS.status.accepted(fact));
        if (moment.published !== undefined) map.simple.setStatus("spec", WORDS.status.version(moment.published));
        // The card arrives: the alerts say which one, in place of "done".
        if (moment.card) map.setStatus("alert-catcher", ...WORDS.status.cards(recording.cards.findIndex((card) => card.file === moment.card) + 1));
      },
    });

    // The ending: what happened, and one number: the time from the change to the published
    // version. Both times are the recording's own (the action, and the version's event).
    const nobodyWasAsked = recording.inside.reviewer.length === 0;
    if (nobodyWasAsked) map.setStatus("reviewer", WORDS.nobodyAsked);
    const publishedAlone = repair?.outcome === "auto_published" && nobodyWasAsked;
    const publishedAt = recording.inside["versions-rollback"][0]?.t;
    await stage.end({
      words: publishedAlone ? WORDS.ended : WORDS.endedOtherwise,
      figure: publishedAlone ? stage.figure(seconds(publishedAt - recording.steps[ADD_THE_FIELD].from), WORDS.took(fact)) : null,
      more: [{ label: WORDS.more.alert, open: "alert-catcher" }],
    });
  }
}

// The real values the words of this stop name, each read from the recording's own records:
//   field          the name of the field that was added (the diagnosis of the repair)
//   breaks         true if the diagnosis found anything that breaks old requests
//   wait           from the change to the start of the routine's next check (the recording's events)
//   runs           how many runs of the agent the repair made
//   runOfStep      which run each of the routine's two steps with a run makes (the diagnosis
//                  names its run, the test names the second run)
//   calls, accepted         the test requests of the API test: all, and those the API accepted
//   oldCalls, oldAccepted   the same for the requests built from the old spec
//   versionBefore, versionAfter   the published version before the change and after it
//   checkCost      what the check before the change cost: the loop that found the page unchanged
//   repairCost     what the repair cost
function factsOf(recording, repair) {
  const attempt = repair.attempts.at(-1);
  const added = attempt.diagnosis.changes.filter((change) => change.kind === "added").map((change) => change.name);
  const calls = attempt.repair_check.test_calls;
  const nextCheck = recording.info.events.find((event) => event.kind === "loop_started" && event.loop === repair.loop);
  const quietCheck = recording.loops.find((loop) => loop.data.outcome === "unchanged")?.data;
  return {
    field: added.join(", "),
    breaks: attempt.diagnosis.changes.some((change) => change.breaking),
    wait: seconds(nextCheck.t - recording.steps[ADD_THE_FIELD].from),
    runs: repair.runs.length,
    runOfStep: { diagnose: attempt.diagnosis.run, repair: attempt.repair_check.second_run },
    calls: calls.length,
    oldCalls: calls.filter((call) => call.spec === "old").length,
    oldAccepted: calls.filter((call) => call.spec === "old" && call.outcome === "accepted").length,
    accepted: calls.filter((call) => call.outcome === "accepted").length,
    versionBefore: repair.detect.approved_version,
    versionAfter: repair.published_version,
    checkCost: dollars(quietCheck?.cost_usd ?? 0),
    repairCost: dollars(repair.cost_usd),
  };
}
