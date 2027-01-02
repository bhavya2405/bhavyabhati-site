// Scenario 2: "It knows when to ask." (It was stop 3 of the tour, and number 3 of six until task 014b.)
//
// A field is renamed on the docs page. The system writes a new spec that works, and still stops
// and asks a person, because requests built from the old spec are refused. The visitor answers.
//
// The stop plays two changes. The second is optional: the foot's chooser offers it by name.
//
//   1. A rename (the scene "breaking-change"). It has one recording for each answer: "approved"
//      and "rejected". Both are the same scene played again from a reset, so they tell the same
//      story up to the request. The stop plays "approved" until the visitor answers, then the
//      recording of their answer. That path is `theRename`.
//   2. A change that only looks like a rename (the scene "learning", one recording). One field
//      is removed and an unrelated one is added. The visitor rejects it and says it is not a
//      rename, and the system keeps that. That path is `notARename`. Its records are loaded only
//      when the visitor chooses it.
//
// The story's keys stop at "asks": that is where the stop waits for the visitor. The steps
// after it appear once the visitor has answered (task 006), and until then the tour says "more
// after your answer" after the last key (tour-steps.js).
//
// Task 007 changed the words, not the story. Two fresh readers asked: is my answer real, who
// decides, what does the reviewer see, how long may they take, what is a lesson? So:
//   - every name, count, time and note is read from the records: the field's names, how many
//     test requests were refused, how long the routine waits, the note typed with the answer
//   - a press says what it plays ("Plays the recorded answer"), because nothing here is live
//   - "See what would break" opens the request's record before the visitor answers
//   - the second change moved from a button in the band to the chooser in the foot
//   - the ending's one number is a time, as in the base run and scenario 1, with the cost beside it
//   - the band and the map say "the old spec" and "the new spec", not a version number: each
//     recording starts from a reset, so the numbers differ from one answer to the other and
//     read as if the answer had moved them. The numbers are one press away, in the steps
//
// This script is the pattern for a stop that waits for an answer: say a line, wait for the
// visitor, play a step of the recording, say what happened. `stage` is made in tour.js, which
// lists what it can do.
//
// Front-end ideas used here, in plain words:
// - `document.documentElement` is the page's <html> element. The script puts the class "scenario-2"
//   on it, so the rules in styles/scenarios/scenario-2.css (which all start with .scenario-2) apply on this
//   stop and on no other.
// - `Promise.race([a, b])` waits for whichever of two things happens first: here a press on one
//   of the band's buttons, or a pick in the chooser. It is like `asyncio.wait` in Python with
//   `return_when=FIRST_COMPLETED`.
// - A word written as [[rules]] or [[lesson]] becomes a word that can be pressed for its one
//   line (terms.js).
// - <del> and <ins> are the HTML tags for removed and added text. A screen reader can say so.

import { countOf, el, seconds } from "../dom.js";
import { actionKind } from "../scene.js";
import { cutCardText, nth, timeOfDay } from "../views/shared.js";
import { answers, asks, changeTable, changes, code, facts, notices, parts, publishes, rewrites, tests, withNames } from "./story.js";

const WORDS = {
  before: "[[rules|Rules in code]] let a safe change publish, but one that [[breaking-change|breaks other programs]] waits for a person.",
  // The button names what the press does to the system, as the recording's own first action
  // says it: "Rename the email field to email_address on the docs page." (task 014c).
  action: "Rename a field",
  // The recording's honest line, behind "Show what was recorded". It is true for every recording of the stop.
  note: (count, models) =>
    `${count} recordings on my test site, with the model ${models}: the rename answered with Approve, the same rename answered with Reject, and a second change. Before each, a reset puts the first spec back by publishing it as a new version, so the version numbers go up from one recording to the next.`,
  real: "real",
  scripted: "scripted",
  // The few words under each world's name on the full map.
  story: { world: "a field is renamed", system: "it writes and tests a new spec, then stops", people: "you approve or reject" },
  // What each answer is for, in one sentence under the buttons. Each answer has its own
  // recording, and the review's own record says that a person gave it. The note of the
  // rejected one says how that person knew: "the vendor says this rename is a mistake".
  answers: "Approve if the vendor means the rename, reject if the vendor says it is a mistake. A person's recorded answer then plays.",
  evidence: "See what would break",
  playing: "The field is renamed, and the repair routine is started at once, with no wait for its schedule.",
  // The few words on the published spec: which spec is live.
  // Each is [the words for the whole system, the same in three words or fewer for the top map].
  live: { before: ["live", "live"], after: ["the new spec is live", "new spec live"], still: ["the old spec is live", "old spec live"] },
  // The small names in front of a piece of evidence, and the two heads of a change.
  changeToCome: "the change in this recording",
  changeOnPage: "on the docs page",
  changeBefore: "Before",
  changeAfter: "After",
  // The story's steps: one sentence each, for the panel. A step's numbers are read from the records.
  steps: {
    changes: (request) => `On the docs page of my [[test-site|test site]], the [[field]] ${request.removed} is renamed ${request.added}.`,
    notices: "The [[repair-routine|repair routine]], started at once here and not by its [[schedule]], checks the page: the [[fingerprint]] of its text has changed.",
    rewrites: (runs) => `[[second-run|${runs} separate runs]] of the agent each write a whole new spec, and they must agree. Code, not the model, then compares it with the published one, name by name.`,
    tests: "Code sends the API [[api-test|test requests]] built from the new spec and from the old one, each with every field and with only the required ones.",
    // What happens after the wait is the review step's own words in system.json: nothing is published, and a red card is sent.
    asks: (request) =>
      `The new spec works, but the API refuses ${request.oldRefused} of ${request.oldAll} requests built from the old one. So the [[rules]] send a [[alert-card|card]] to the team's chat and wait for a person's command${request.wait ? `: after ${request.wait} with none, nothing is published and a red card says so` : ""}.`,
    // `typed` is true when the recording has the answer as a command. `signaled` is true when Temporal's history has the signal.
    // How long the routine waited is in the record, counted there from the routine's own timer.
    answer: (request, { typed, signaled }) =>
      `Your press plays the recorded answer${typed ? ", one command with a note" : ""}: ${request.review.outcome} by a ${request.review.by} at ${timeOfDay(request.review.at)} UTC, "${request.review.note}".${signaled ? " The command wakes the waiting [[repair-routine|routine]]: in [[temporal|Temporal]], a signal." : ""}`,
    publishes: (request) =>
      `Code checks the page and the API again, then publishes [[published-spec|version ${request.decision.published_version}]]. The API had changed before you were asked: what waited for you is the new spec, because publishing it is a decision about other people's code.`,
    keeps: (request, live) =>
      `Nothing is published: version ${live} stays live, although the API refuses ${request.oldRefused} of ${request.oldAll} requests built from it. The routine keeps your answer, so the same page ends its next check with no AI run and no card.`,
  },
  // The line right after the visitor's answer, while the ending plays.
  answered: {
    approve: "You approved. Code checks the page and the API again, then publishes.",
    reject: "You rejected. Your answer is recorded, and nothing is published.",
  },
  ended: {
    approved: (told) => `You approved. The new spec is live${told ? ", and the team is told by a card" : ""}.`,
    rejected: "You rejected. The old spec stays live, and this page is not asked about twice.",
    otherwise: "The recording has ended.",
  },
  // What the one number means: a time, as in the base run and scenario 1, with the cost beside it.
  took: (cost) => `until it asked you, for ${cost}`,
  otherAnswer: (outcome) => `See it ${outcome} instead`,
  // What two parts say when pressed on this stop. The end of each line is the project's own sentence, from system.json.
  parts: {
    reviewerIs: "A person. You will be asked: approve or reject?",
    reviewer: (inProduction) => `Here it is you: each answer plays its own [[recording]], where a person typed it as a command on my laptop. In production: ${lowerFirst(inProduction)}`,
    // The last sentence is a known limit, from edge_cases.json ("A loop waiting for review blocks all checks of its target").
    routine: (theRules) => `[[repair-routine|Plain code]], no AI. Its [[rules]]: ${lowerFirst(theRules)} While it waits, it does not check the page again.`,
  },
  // The chooser in the foot: which of the stop's two changes is on the map.
  pick: {
    label: "Which change",
    // While the rename is on the map the foot offers the second change, and says that it is not needed.
    offer: (name) => `Optional change: ${name}`,
    foot: (place, all, name) => `Change ${place} of ${all}: ${name}`,
    // Small on each button: how many recordings it has, and which model ran. The model's name is set in the mono face.
    recordings: (count) => countOf(count, "recording"),
    model: { real: "real model", scripted: "scripted model" },
  },
  rename: { pick: "A rename" },

  // The second change. Every screen of it has one line, one button and one small note.
  other: {
    pick: "A change that only looks like a rename",
    short: "a false rename",
    loading: "Loading the recording.",
    back: "Back to the rename",
    story: { world: "a field goes, an unrelated one comes", system: "it asks, then keeps your answer", people: "you say it is not a rename" },
    // 0. Before the visitor acts.
    before: (request) => `The second change: ${request.removed} is removed from the docs page, and an unrelated [[field]], ${request.added}, is added.`,
    // The buttons that go on with the recording count its rounds: one check of the page is one
    // round. So the visitor knows how many are left, and that these presses are not answers.
    round: (number, all) => `Play round ${number} of ${all}`,
    changing: "The page is changed, and the repair routine is started at once.",
    diagnosed: "Code compares the two specs and guesses a rename.",
    // 1. The first request.
    asked: "Code guesses a rename. It is not one: the two fields are unrelated.",
    reject: "Reject: not a rename",
    rejectNote: (note) => `The one answer recorded for this change, with the note "${note}". The old spec stays, and the system is told why.`,
    // After the last key, while the story goes on only after the visitor's next press.
    more: "more after your press",
    rejecting: "You rejected it and said it is not a rename.",
    // 2. The lesson is saved.
    lesson: "The old spec stays live. Your answer is saved as a [[lesson]], for code and not for the model.",
    rewordNote: (action) => `Plays the next recorded action: "${action}"`,
    rewording: "The page is reworded, so its [[fingerprint]] is new. The repair routine is started again.",
    diagnosedAgain: "This time code's hint says it is not a rename.",
    // 3. The second request.
    askedAgain: "It asks again, and no longer calls it a rename.",
    rejectAgain: "Reject",
    rejectAgainNote: (note) => `The one answer recorded here, with the note "${note}". The old spec stays.`,
    rejectingAgain: "You rejected again. Your answer is recorded.",
    // 4. The same page once more.
    samePage: "The old spec stays live. Nothing on the page has changed since.",
    againNote: "Plays the next recorded action: the repair routine is started once more, on the very same page.",
    running: "The repair routine is started on the same page.",
    // The ending. The number is how many times the AI ran in the last round.
    ended: "The same page came back. The routine found your answer, ran no AI and asked nobody.",
    runs: (round) => `AI runs the ${round} time.`,
    // Under the repair routine's name at the ending. Its flag says "already answered".
    nobody: "nobody asked",
    // The most telling part at the ending: the routine's last round, step by step.
    open: "See that last round, step by step",
    // The small names in front of a piece of evidence. The hint is made by code, not by the model.
    hint: "code's hint",
    hintBefore: "code's hint, first time",
    hintNow: "code's hint, now",
    saved: "saved",
    // This path's own steps, for the keys.
    steps: {
      changes: (request) => `On the docs page, ${request.removed} is removed and an unrelated [[field]], ${request.added}, is added.`,
      rewrites: (request) => `[[second-run|${request.runs} separate runs]] of the agent each write a whole new spec. Code compares it with the published one and adds a hint of its own: ${request.decision.diagnosis.hint}.`,
      asks: (request) => `The API refuses ${request.oldRefused} of ${request.oldAll} requests built from the old spec${request.oldRefusedKind ? `, the one with ${request.oldRefusedKind}` : ""}. So the [[rules]] ask a person, and code's hint goes with the question.`,
      learns: (lesson) =>
        `Your answer is saved in the [[run-log|run log]], as its [[lesson]] number ${lesson.lesson}: ${lesson.removed_name} and ${lesson.added_name} are not a rename. Code reads it the next time it compares two specs for this docs page. The model never does.`,
      rewords: (request) => `The whole docs page is reworded, so its [[fingerprint]] is new. The change in it is the same: ${request.removed} gone, ${request.added} new.`,
      rewritesAgain: (lesson) => `The agent reads the reworded page. Code finds [[lesson]] ${lesson.lesson} by the two names, so its hint changes.`,
      asksAgain: "The decision is the same as the first time: requests built from the old spec are refused, so a person is asked. Only code's hint is different.",
      records: (note) => `Your press plays the recorded answer: rejected again, with the note "${note}". Nothing is published.`,
      remembers: "Same page, same [[fingerprint]]: the routine finds your answer and stops. It runs no AI and asks nobody.",
    },
  },
};

// The kinds of test request, by the record's own names ("full", "minimal"), in plain words.
const REQUEST_KINDS = { full: "every field", minimal: "only the required fields" };

// What a quiet button of the ending gives back.
const OTHER_ANSWER = "other-answer";
const SECOND_CHANGE = "second-change";

export default async function scenario2(stage) {
  document.documentElement.classList.add("scenario-2");
  // The second change's scene is loaded without its records: only what the chooser and the
  // honest line need. `notARename` loads the records when the visitor chooses it.
  const [scene, second] = await Promise.all([stage.loadScene("breaking-change"), stage.loadScene("learning", { only: [] })]);

  // The stop's recordings, for the honest line and the chooser: how many, and which model.
  const infos = [...scene.info.recordings, ...second.info.recordings];
  const note = WORDS.note(infos.length, modelsOf(infos));

  // The simple map of this scenario, for both changes: the parts of scenario 1, and the reviewer.
  // The published spec stays on the map in every recording: an answer that publishes nothing is
  // told by its word, "unchanged". Two parts say more here than on other stops: who the
  // reviewer would be, and the routine's rules, both in the project's own words (system.json).
  // The rules are the last sentence of the routine's deciding step. A part the data does not have keeps the map's own line.
  const real = (id) => stage.system.parts.find((part) => part.id === id);
  const theRules = real("heal-decide")?.what_it_does.split(". ").at(-1);
  const inProduction = real("heal-review")?.in_production;
  stage.simple({
    parts: parts(
      "docs",
      "api",
      "agent",
      { id: "spec", touched: () => true },
      { id: "routine", ...(theRules ? { says: () => WORDS.parts.routine(theRules) } : {}) },
      { id: "reviewer", is: WORDS.parts.reviewerIs, ...(inProduction ? { says: () => WORDS.parts.reviewer(inProduction) } : {}) },
    ),
  });

  // The two changes, as the chooser shows them. `play(stop, again)` plays one until the visitor
  // picks a change, and gives that change back.
  const rename = { words: WORDS.rename, infos: scene.info.recordings, play: (stop, again) => theRename(stop, scene, again) };
  const other = { words: WORDS.other, infos: second.info.recordings, play: (stop) => notARename(stop, second) };
  const all = [rename, other];

  // The chooser is one press away: a quiet button in the foot opens it, and says which change is on the map.
  const picker = drawPicker(all);
  const footWords = (change) => (change === rename ? WORDS.pick.offer(other.words.short) : WORDS.pick.foot(all.indexOf(change) + 1, all.length, change.words.short));
  const which = stage.more(footWords(rename), picker.root);
  // A pick closes the chooser and goes back up: opening it had moved the page down to show it,
  // and the picked change starts at the top of the first screen, with its line and its button.
  picker.onPick(() => {
    which.close();
    bringIntoView(document.body);
  });

  // What both changes need: the stage, the chooser, the list of changes, and the stop's honest line.
  // `reached` is true once the visitor has seen the rename's request.
  const stop = { stage, picker, all, rename, other, note, reached: false };

  // The visitor can play one change, then the other, as often as they like.
  // `again` is true when they picked the change that was already on the map: it starts over.
  for (let change = rename, again = false; ; ) {
    picker.show(change);
    which.rename(footWords(change));
    const next = await change.play(stop, again);
    again = next === change;
    change = next;
  }
}

// ---- The first change: a rename. It waits for the visitor's answer.
//
// It gives back the change to show next: the one the visitor picked in the chooser, or the
// second change when they asked for it at the ending.
// Once the visitor has seen the request, coming back from the second change shows the request
// again, not the start. A pick of "A rename" while it is on the map starts it over (`again`).
async function theRename(stop, scene, again) {
  const { stage, picker } = stop;
  const first = scene.recordings[scene.info.choices[0].recording];
  const story = (request) => [{ ...changes(WORDS.steps.changes(request)), plain: "A field is renamed on the docs page." }, notices(WORDS.steps.notices), bothRuns(WORDS.steps.rewrites(request.runs), request.runs), testsTheApi(WORDS.steps.tests), asks(WORDS.steps.asks(request))];
  // The keys stop at "asks": that is where the stop waits for the visitor. The tour then says
  // "more after your answer" after the last key (tour-steps.js). The steps after it appear
  // once the visitor has answered: which ones they are depends on the answer.

  if (again || !stop.reached) {
    // Before the visitor acts: one line, the change this recording makes, one button.
    stage.use(first);
    sayWhichIsLive(stage, WORDS.live.before);
    stage.map.setStory?.(WORDS.story);
    stage.steps.set(story(readRequest(first)));
    stage.lit("all");
    stage.say(WORDS.before);
    // Nothing under the line before the visitor acts: which field is renamed is in step 1, one press away.
    stage.show();
    const pressed = await Promise.race([stage.ask([{ key: "go", label: WORDS.action }], { note: stop.note, phase: "before" }), picker.nextPick()]);
    if (pressed !== "go") return pressed;

    // The system works until it asks a person.
    picker.lock(true);
    stage.show();
    stage.say(WORDS.playing);
    await stage.play(0);
    picker.lock(false);
    stop.reached = true;
  } else {
    // Back from the second change: the recording as it is when the request waits, with the keys up to "asks".
    stage.use(first, { upTo: first.steps[1].from });
    sayWhichIsLive(stage, WORDS.live.before);
    stage.map.setStory?.(WORDS.story);
    const keys = story(readRequest(first));
    stage.steps.set(keys);
    stage.steps.upTo(keys.length);
  }

  // The visitor can answer, see the ending, and then play the other answer.
  // `answer` is set when the ending's "Play the other answer" was pressed: the request is not asked again.
  for (let answer = null; ; ) {
    const asked = answer === null;
    if (asked) {
      // The request waits. The line is the real card's own sentence, with the change it is about.
      const request = readRequest(stage.recording);
      stage.lit("people");
      stage.say(cutCardText(request.card));
      stage.show(under(drawChange(WORDS.changeOnPage, request)));
      const choices = scene.info.choices.map((choice, index) => ({ key: choice.choice, label: capital(choice.choice), look: index === 0 ? "main" : "outline" }));
      answer = await Promise.race([stage.ask([...choices, { label: WORDS.evidence, open: "reviewer", look: "quiet" }], { note: WORDS.answers, phase: "waiting" }), picker.nextPick()]);
      if (typeof answer !== "string") return answer;
    }

    // Their answer picks the recording. A recording that is not on the map at the request is put
    // on from its start: the player then goes straight to the answer's own moment, and the
    // clock carries on from the request.
    const chosen = scene.recordings[scene.info.choices.find((choice) => choice.choice === answer).recording];
    const answered = readRequest(chosen);
    // How the answer was given and how it got to the routine, as the records have it.
    const typed = Boolean(chosen.info.events.find((event) => actionKind(event) === "answer")?.command);
    const signaled = chosen.temporal.some((history) => history.data.events.some((event) => event.kind === "workflow_execution_signaled"));
    // The version that was live when the routine checked the page: it stays live after a rejection.
    const live = chosen.loops.find((loop) => loop.data.loop === answered.decision.loop)?.data.detect?.approved_version;
    if (!asked || chosen !== stage.recording) {
      // The answer has its own recording, made from a fresh start: the page says so (harness.js).
      stage.use(chosen, { switched: true });
      sayWhichIsLive(stage, WORDS.live.before);
      stage.map.setStory?.(WORDS.story);
    }
    // The keys up to "asks" as ended, with this recording's own numbers, then the two steps of the answer.
    const keys = story(answered);
    stage.steps.set(keys);
    stage.steps.upTo(keys.length);
    stage.steps.add([
      answers(WORDS.steps.answer(answered, { typed, signaled })),
      answer === "approve"
        ? { ...publishes(WORDS.steps.publishes(answered)), plain: "Code checks the page and the API again, then publishes the new spec." }
        : { who: "the routine", word: "keeps", plain: "Nothing is published, and the old spec stays live.", line: WORDS.steps.keeps(answered, live), parts: ["routine", "spec"], record: { part: "reviewer" }, when: (moment) => Boolean(moment.reviewed) },
    ]);
    picker.lock(true);
    stage.lit("system");
    stage.show();
    stage.say(WORDS.answered[answer] ?? WORDS.answered.reject);
    await stage.play(1);
    picker.lock(false);

    // The ending: what happened, and one number: how long the system took to get to its
    // question, with what the recording cost. Both are the recording's own.
    const outcome = answered.review.outcome;
    stage.map.setStatus("versions-rollback", ...(stage.recording.versions.length === 0 ? WORDS.live.still : WORDS.live.after));
    const told = stage.recording.cards.some((card) => card.data.kind === "review");
    const otherChoice = scene.info.choices.find((choice) => choice.choice !== answer);
    const next = await Promise.race([
      stage.end({
        words: outcome === "rejected" ? WORDS.ended.rejected : outcome === "approved" ? WORDS.ended.approved(told) : WORDS.ended.otherwise,
        figure: stage.figure(seconds(answered.request.t - stage.recording.steps[0].from), WORDS.took(stage.dollars(stage.recording.info.cost_usd))),
        // The second change is offered in the foot, on every screen of this stop ("Optional change").
        more: [{ key: OTHER_ANSWER, label: WORDS.otherAnswer(readRequest(scene.recordings[otherChoice.recording]).review.outcome) }],
      }),
      picker.nextPick(),
    ]);
    if (typeof next !== "string") return next;
    if (next === SECOND_CHANGE) return stop.other;
    // "Play the other answer": straight on with that answer.
    answer = otherChoice.choice;
  }
}

// ---- The second change: "reject, and say it is not a rename".
//
// The scene is "learning", and it has one recording. In it the visitor does five things, one
// after the other, and the system answers each:
//   0  change the page (a field goes, an unrelated one comes) and start the repair routine: it asks
//   1  reject, and say it is not a rename: a lesson is saved
//   2  reword the whole page and start the routine again: code's hint has changed, and it asks
//   3  reject
//   4  start the routine on the very same page: no AI runs and nobody is asked
// The keys grow with each answer: a step appears when the visitor has got to it.
// Every screen offers "Back to the rename". When the visitor presses it, or picks a change in
// the chooser, this function is over and gives back the change to show next.
async function notARename(stop, scene) {
  const { stage, picker } = stop;
  const words = WORDS.other;

  // Nothing to press while the recording loads.
  picker.lock(true);
  stage.busy(words.loading);
  stage.show();
  const recording = await stage.loadMore(scene, scene.info.choices[0].recording);
  picker.lock(false);
  // The two requests of this recording, with the records the reviewer got.
  const [firstRequest, secondRequest] = [readRequest(recording, 0), readRequest(recording, 1)];
  // The lesson the first answer taught, as the decision's record keeps it.
  const lesson = firstRequest.decision.lessons_taught[0];
  // One round is one check of the page by the routine: a loop of the recording.
  const round = (number) => words.round(number, recording.loops.length);
  // The recording's own sentence for the action that rewords the page.
  const rewordAction = recording.info.events.filter((event) => actionKind(event) === "page")[1]?.text ?? "";

  // One screen: a line, one button with its small note, and the quiet way back.
  // It gives back true when the visitor goes on. Otherwise `leaveFor` is the change to show next.
  let leaveFor = null;
  const press = async (label, small, phase = "waiting") => {
    const pressed = await Promise.race([stage.ask([{ key: "go", label }, { key: "back", label: words.back, look: "quiet" }], { note: small, phase }), picker.nextPick()]);
    leaveFor = pressed === "go" ? null : pressed === "back" ? stop.rename : pressed;
    return pressed === "go";
  };
  // Play one of the visitor's steps. While it plays, the chooser cannot be pressed.
  // `lines(moment)` may give the line's words for a moment, as in tour.js.
  const play = async (index, lines = null) => {
    picker.lock(true);
    await stage.play(index, { lines });
    picker.lock(false);
  };
  // On a phone the full map is stacked: bring the part that matters into view.
  const bring = (part) => stage.map.isSimpleMap() && bringIntoView(part ? stage.map.full.root.querySelector(`[data-part="${part}"]`) : document.body);

  // 0. Before the visitor acts: the change this recording makes.
  stage.use(recording);
  sayWhichIsLive(stage, WORDS.live.before);
  stage.map.setStory?.(words.story);
  stage.steps.set([{ ...changes(words.steps.changes(firstRequest)), plain: "A field is removed from the docs page, and an unrelated one is added." }, notices(WORDS.steps.notices), bothRuns(words.steps.rewrites(firstRequest), firstRequest.runs), testsTheApi(WORDS.steps.tests), asks(words.steps.asks(firstRequest))]);
  stage.lit("all");
  stage.say(words.before(firstRequest));
  stage.show(under(drawChange(WORDS.changeToCome, firstRequest)));
  bring(null);
  if (!(await press(round(1), stop.note, "before"))) return leaveFor;

  // The system works until it asks a person. Code's comparison carries a hint: a possible rename.
  const hintThen = (name, from) => evidence(name, firstRequest.decision.diagnosis.hint, firstRequest, from);
  stage.lit("system");
  stage.show();
  stage.say(words.changing);
  await play(0, (moment) => {
    if (moment.diagnosis) stage.show(under(hintThen(words.hint)));
    return moment.diagnosis ? words.diagnosed : null;
  });

  // 1. The first request, with code's own hint.
  stage.lit("people");
  stage.say(words.asked);
  stage.show(under(hintThen(words.hint)));
  if (!(await press(words.reject, words.rejectNote(firstRequest.review.note)))) return leaveFor;

  stage.steps.add([{ who: "the routine", word: "learns", plain: "Your answer is saved as a lesson, for code and not for the model.", line: words.steps.learns(lesson), parts: ["reviewer", "routine"], record: { part: "reviewer" }, when: (moment) => Boolean(moment.lesson) }], { more: words.more });
  stage.lit("system");
  stage.show();
  stage.say(words.rejecting);
  await play(1);

  // 2. The lesson is saved: the routine carries a flag. The words are the recording's own.
  stage.lit("all");
  stage.say(words.lesson);
  stage.show(under(evidence(words.saved, recording.moments.find((moment) => moment.lesson)?.text, firstRequest, "person")));
  bring("temporal-server");
  if (!(await press(round(2), words.rewordNote(rewordAction)))) return leaveFor;

  // The routine runs again on the reworded page. This time code's hint uses the lesson.
  const hintNow = () => evidence(words.hintNow, secondRequest.decision.diagnosis.hint, secondRequest, "person");
  stage.steps.add([
    { ...changes(words.steps.rewords(firstRequest), "rewords"), who: "I", plain: "I reword the whole docs page. The change in it is the same." },
    { ...rewrites(words.steps.rewritesAgain(lesson)), plain: "The agent reads the reworded page, and code finds the lesson." },
    { ...asks(words.steps.asksAgain), plain: "The routine asks again, and no longer calls it a rename." },
  ]);
  stage.lit("system");
  stage.show();
  stage.say(words.rewording);
  await play(2, (moment) => {
    if (moment.diagnosis) stage.show(under(hintNow()));
    return moment.diagnosis ? words.diagnosedAgain : null;
  });

  // 3. The second request: the hint of the first time, and the hint now.
  stage.lit("people");
  stage.say(words.askedAgain);
  stage.show(under(hintThen(words.hintBefore, "past"), hintNow()));
  if (!(await press(words.rejectAgain, words.rejectAgainNote(secondRequest.review.note)))) return leaveFor;

  stage.steps.add([{ who: "you", word: "reject", plain: "Your press plays the recorded answer: rejected again.", line: words.steps.records(secondRequest.review.note), parts: ["reviewer", "routine"], record: { part: "reviewer" }, when: (moment) => Boolean(moment.reviewed) }], { more: words.more });
  stage.lit("system");
  stage.show();
  stage.say(words.rejectingAgain);
  await play(3);

  // 4. The page is the same as a moment ago. The visitor starts the routine once more.
  stage.lit("all");
  stage.say(words.samePage);
  bring("fake-docs-site");
  if (!(await press(round(3), words.againNote))) return leaveFor;

  // It checks the page, finds the answer a person already gave, and stops. The line is the recording's own sentence.
  stage.steps.add([{ who: "the routine", word: "stops", plain: "Same page: the routine finds your answer and stops.", line: words.steps.remembers, parts: ["routine"], record: { part: "temporal-server" }, when: (moment) => Boolean(moment.notAskedAgain) }]);
  stage.lit("system");
  stage.say(words.running);
  await play(4, (moment) => (moment.notAskedAgain ? moment.text : null));

  // The ending: one number, read from the record of the last round: how many times the AI ran in it.
  const lastRound = recording.loops.at(-1).data;
  stage.map.setStatus("temporal-server", words.nobody);
  stage.map.setStatus("versions-rollback", ...WORDS.live.still);
  bring(null);
  const next = await Promise.race([
    stage.end({
      words: words.ended,
      figure: stage.figure(String(lastRound.runs.length), words.runs(nth(recording.loops.length - 1))),
      more: [
        { key: "back", label: words.back },
        { label: words.open, open: "temporal-server" },
      ],
    }),
    picker.nextPick(),
  ]);
  return next === "back" ? stop.rename : next;
}

// ---- Two of the shared steps, as this scenario tells them (scenario 1 tells them the same way).
//
// The agent runs twice before the test, so both runs belong to "the agent rewrites", and the
// routine that starts them is lit too. "Code tests" starts when the API gets its first request.
const bothRuns = (line, runs) => ({ ...rewrites(line), plain: `${runs} separate runs of the agent each write a new spec, and they must agree.`, parts: ["routine", "agent", "docs", "spec"] });
const testsTheApi = (line) => ({ ...tests(line), parts: ["routine", "api"], when: (moment) => moment.light?.[0] === "fake-api" && moment.light[1] === "working" });

// The word on the simple map's published spec: which spec is live now.
const sayWhichIsLive = (stage, words) => stage.map.simple.setStatus("spec", ...words);

// ---- What the page says about one request, read from its records.
//
// `index` is which request of the recording: the second change has two.
// The answer (`review`) is in the record from the start, because the recording is whole. The
// stop uses it only after the visitor has answered.
function readRequest(recording, index = 0) {
  const request = recording.inside.reviewer[index];
  const decision = request.data;
  const namesOf = (kind) => decision.diagnosis.changes.filter((one) => one.kind === kind).map((one) => one.name).join(", ");
  // The test requests built from the old spec, and how many of them the API refused.
  const old = (decision.repair_check?.test_calls ?? []).filter((call) => call.spec === "old");
  const refused = old.filter((call) => call.outcome !== "accepted");
  // How long the routine waits for a person: the timer it started, from Temporal's own history, written as every time on the site.
  const timer = recording.temporal.find((history) => history.data.loop === decision.loop)?.data.events.find((event) => event.kind === "timer_started");
  return {
    request,
    decision,
    file: request.file,
    review: decision.review,
    // The card that asked: it arrived at the same moment as the request.
    card: recording.inside["alert-catcher"].find((one) => one.t === request.t)?.data ?? null,
    removed: namesOf("removed"),
    added: namesOf("added"),
    oldRefused: refused.length,
    oldAll: old.length,
    // What was in the old request that the API refused, where it refused only one.
    oldRefusedKind: refused.length === 1 ? REQUEST_KINDS[refused[0].request] : null,
    wait: timer ? seconds(timer.timer_seconds) : null,
    // The names of the fields this request is about, as the records write them: they are set in the mono face.
    names: decision.diagnosis.changes.map((one) => one.name),
    // How many runs of the agent wrote a spec for this request: the runs of its loop, from the loop's record.
    runs: recording.loops.find((loop) => loop.data.loop === decision.loop)?.data.runs.length ?? 0,
  };
}

// The models of some recordings, each once: [{ name, scripted }].
function modelsIn(infos) {
  const models = new Map(infos.flatMap((info) => info.models).map((one) => [one.model, one]));
  return [...models.values()].map((one) => ({ name: one.model.split(":").at(-1), scripted: Boolean(one.scripted || one.model.startsWith("fake:")) }));
}
// The same in words, each named with "real" or "scripted": "claude-haiku-5-5 (real)".
const modelsOf = (infos) => modelsIn(infos).map((one) => `${one.name} (${one.scripted ? WORDS.scripted : WORDS.real})`).join(", ");

// ---- The chooser: which change. It opens from the foot's "Optional change".
//
// Two buttons, one pressed. Each says how many recordings it has and which model ran, both read
// from the scenes: plain words in the text face, the model's name in the mono face.
// It gives back { root, show(change), nextPick(), onPick(then), lock(on) }.
function drawPicker(all) {
  let waiting = null; // the one who waits for the next pick
  let picked = null; // what the stop does on every pick: it closes the chooser
  const buttons = all.map((change) => {
    const about = el("span", { class: "scenario-2-pick-about" }, WORDS.pick.recordings(change.infos.length), modelsIn(change.infos).map((one) => [", ", one.scripted ? WORDS.pick.model.scripted : WORDS.pick.model.real, " ", code(one.name)]));
    const button = el("button", { type: "button", "aria-pressed": "false" }, el("span", { class: "scenario-2-pick-mark", "aria-hidden": "true" }), el("span", { text: change.words.pick }), about);
    button.addEventListener("click", () => {
      picked?.();
      waiting?.(change);
    });
    return button;
  });
  const root = el(
    "div",
    { class: "scenario-2-pick" },
    el("p", { class: "scenario-2-pick-label", id: "scenario-2-pick-label", text: WORDS.pick.label }),
    el("div", { class: "chips", role: "group", "aria-labelledby": "scenario-2-pick-label" }, buttons),
  );
  return {
    root,
    onPick: (then) => (picked = then),
    // Mark the change that is on the map.
    show: (change) => buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(all[index] === change))),
    // A promise for the next pick: it gives the picked change.
    nextPick: () => new Promise((resolve) => (waiting = resolve)),
    // While a recording plays or loads, the chooser cannot be pressed.
    lock: (on) => buttons.forEach((button) => (button.disabled = on)),
  };
}

// ---- Small pieces under the line. Each is one row: a small quiet label, then its value
//      (`facts` in story.js, the look of an opened box's rows).

// The rows under the line, as one list. A row that is null is left out.
const under = (...rows) => (rows.some(Boolean) ? facts(rows, "scenario-2-evidence") : null);

// The change of a request, as a before and an after, side by side: the names that were removed
// on the left, the names that were added on the right. Any other kind of change (a type) is
// its name with the old value on the left and the new one on the right. The kinds and the
// names are the diagnosis record's own. The record's file is the row's tooltip.
function drawChange(name, request) {
  const all = request.decision.diagnosis?.changes ?? [];
  if (!all.length) return null;
  const namesOf = (kind) => all.filter((one) => one.kind === kind).map((one) => one.name);
  const [removed, added] = [namesOf("removed"), namesOf("added")];
  const pairs = Array.from({ length: Math.max(removed.length, added.length) }, (unused, index) => [removed[index], added[index]]);
  const others = all.filter((one) => one.kind !== "removed" && one.kind !== "added").map((one) => [`${one.name}: ${one.old ?? ""}`, `${one.name}: ${one.new ?? ""}`]);
  return [name, el("span", { class: "scenario-2-change", title: `data/${request.file}` }, changeTable(WORDS.changeBefore, WORDS.changeAfter, [...pairs, ...others]))];
}

// One piece of evidence under the line: a small name, and words taken from a record as they are.
// The field names in them are set in the mono face, the words around them in the text face.
// `from` says whose words they are: "system" (code's own guess), "person" (it holds a person's
// answer) or "past" (what it said earlier, shown quieter). The record's file is its tooltip.
function evidence(name, words, request, from = "system") {
  if (!words) return null;
  return [name, el("span", { class: "scenario-2-words", "data-from": from, title: `data/${request.file}` }, withNames(words, request.names))];
}

// Scroll an element to the middle of the window, or the page to its top. With reduced motion it jumps.
function bringIntoView(element) {
  const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  if (element === document.body) scrollTo({ top: 0, behavior });
  else element?.scrollIntoView({ block: "center", behavior });
}

const capital = (word) => word[0].toUpperCase() + word.slice(1);
const lowerFirst = (words) => words[0].toLowerCase() + words.slice(1);
