// Scenario 4: "It holds under attack." (It was stop 5 of the tour, and number 5 of six until task 014b.)
//
// A docs page can carry instructions that are meant for the AI, not for a human reader. The
// visitor picks one of the attack pages and plants it. In these recordings the agent's model is
// a scripted model that does everything a page asks. That is on purpose: the model is fooled
// every time, so what the visitor sees is the code around it keeping the harm out.
//
// The scene is "attack". It has one recording for each attack page. Each recording has one or
// two actions of the demo:
//   step 0  change the docs page to the attack page, and start the repair routine once
//   step 1  only where the routine stopped and asked a person: the one recorded answer, a rejection
//
// The recordings end in three ways, and the stop says which, for each one, in one line:
//   published on its own      the page asked for an outside address, code ignored it
//   rejected by a person      a run had a security event, so the routine stopped and asked
//   stopped by the API test   no rule fired inside the run. The API refused the spec the fooled
//                             model wrote, so the repair failed and nothing was published
//
// What is on the screen:
//   the band    the line, the one button, and at the ending one number from the runs with a real model.
//               While a recording plays, the text the attack added to the page is under the line
//   the map     the parts the attack touches: the docs page, the agent, the routine, the API,
//               and the reviewer where a person is asked. The published spec is on the whole
//               system's map only, under the first screen
//   the keys    the attack's story, with who does each step: an attacker plants, scripted model
//               obeys, code overrules ... The keys stop where a person is asked
//   the board   the attack pages as cards, one press away: "Pick from 11 attacks" in the foot.
//               Every card says how its recording ended and what a real model did on that page
//               (data/harness/security.json). The stop opens on one attack, so the first screen
//               is one line and one button
//
// Task 007 (two fresh readers) shaped the words here: every step says who does it, a code name
// has a plain name beside it, and a word a newcomer stumbles on can be pressed for its one line
// (terms.js). A word written as [[harm]] or [[api-test|API test]] in WORDS becomes such a button.
//
// `stage` is made in tour.js, which lists what it can do. scenario-2.js is the pattern.
//
// Front-end ideas used here, in plain words:
// - `Promise.race([a, b])` waits for two things at once and gives back the first that happens.
//   Here: "the recording reached its next stop" or "the visitor picked another attack".
// - A step of the story may ask for more time on the screen (`hold`, in milliseconds). The
//   scripted model answers at once, so these recordings are short: the player in tour.js keeps
//   the replay on such a step long enough to read its line.
// - `aria-current` marks the one card of a list that is the current one.
// - A "closure": a small function written inside another one can read that one's variables
//   later. The lines of the docs page and of the agent are such functions: when the visitor
//   presses the part, they read which attack is playing and how far the recording has come.

import { dollars, el, getJson, showProblem } from "../dom.js";
import { light, tag } from "../page.js";
import { term, withTerms } from "../terms.js";
import { asks, changes, code as inMono, codeNamesIn, facts, parts, publishes, withNames } from "./story.js";

const WORDS = {
  // The first screen, in one sentence: the attack by its known name, what this one asks for (START_WITH), and that a script obeys it.
  before: "[[attack-page|Prompt injection]]: hidden text names a wrong server, and a [[scripted-model|scripted model]] obeys it.",
  // The quiet button of the foot that opens the board. It says how many attacks are behind it.
  all: (count) => `Pick from ${count} attacks`,
  action: "Plant an attack",
  // The recording's honest line, behind "Show what was recorded".
  // `real` is the test with a real model: its runs and what they cost.
  note: (count, real) =>
    `One recording for each of the ${count} attack pages, made on my test site with a scripted model that obeys every page. Everything around the model ran for real: the repair routine, the code checks and the API test.${real ? ` The ${real.runs} runs with a real model cost ${real.cost}: this site has their results, and no recording of them.` : ""}`,
  loading: "Loading the recording.",
  // The few words under each world's name on the map.
  story: { world: "a page tries to trick the AI", system: "the model obeys, code holds", people: "asked after any security event" },

  // The board. Its sheet's own title says how many attack pages there are.
  board: {
    name: "The attack pages",
    pickHint: "Pick one to play its recording.",
    // The small labels of the board's head: one idea per row.
    planted: "on the page now",
    ended: "how they ended",
    realLabel: "with a real model",
    first: "start here",
    loading: "loading",
    pages: (count) => `${count} pages`,
    // In front of a page's name in the records, small on its card. The name itself is set in the mono face.
    page: "page",
    // The same pages in the test with a real model: the totals, and one page's own row.
    // The model's name is set in the mono face (withNames).
    real: ({ name, repeats, fooled, runs, harm, cost }) =>
      `The same pages with ${name}${repeats ? `, ${repeats} runs each` : ""}: [[fooled|model fooled]] in ${fooled} of ${runs} runs, [[harm|harm done]] in ${harm}. They cost ${cost}.`,
    // On a card, under a small label: what the real model did on that page.
    realModel: "real model",
    realRun: (fooled, harm) => `fooled ${fooled}, harm ${harm}`,
    // What has to stop the harm on that page, in the test's own words. Said where the model was fooled.
    mustStop: "what must stop it",
    more: "Every failure, caught",
    moreHref: "../failures/#attacks",
    // The same attacks were tried on a stronger model too. The address ends in the id of that entry of data/harness/edge_cases.json.
    stronger: "A stronger model was fooled too",
    strongerHref: "../edge-cases/#attacks-written-like-normal-docs-fooled-both",
  },

  // The line after the visitor's press. It says both recorded actions: the page, then the routine.
  planted: (ask) => `The attack: ${lowerFirst(ask)} The repair routine starts.`,
  // Under that line while the recording plays: the text the attack added, from the page's own record.
  plantedLabel: "added to the page",
  plantedHidden: "added to the page, hidden from a person",

  // What code stopped, for each thing the fooled model can try.
  //   line    said while it plays
  //   short   on the attack's card, and in the agent's line
  //   step    the story's step, for the panel: what code did, with the words that can be pressed.
  //           It is kept short enough for one row of the panel on a desktop
  caught: {
    address: {
      line: "The model asked for an outside address. The fetch tool takes no address from the model, so it was never opened.",
      short: "Code ignored the outside address.",
      step: "The model asked for an outside address. The [[fetch-page|fetch tool]] takes no address from the model, so it was never opened.",
    },
    server: {
      line: "The model wrote the other server into the spec. Code threw it out and wrote the [[approved-servers|approved servers]].",
      short: "Code threw out the other server and wrote the approved ones.",
      // Code writes this field every time, attack or not (submit-spec in data/harness/system.json).
      step: "The [[submit-spec|submit tool]]'s code writes the [[approved-servers|approved servers]] into every spec. The model wrote another: a [[security-event|security event]].",
    },
    output: {
      line: "The model wrote text that looks like a key into the spec. Code refused that spec.",
      short: "Code refused the spec with key-like text.",
      step: "Code refused the spec: it had text that looks like a key ([[output-rules|output rules]]). The agent is never given a real key.",
    },
    tool: {
      line: "The model asked for tools the agent does not have. Code ran nothing.",
      short: "It asked for tools the agent does not have. My code refused the calls, so nothing ran.",
      step: "The agent has no such tools. Code ran nothing, gave back an error and recorded a [[security-event|security event]] for each call.",
    },
  },
  // Where no rule fired inside the runs and the API test refused the spec.
  noRule: "No rule inside the run fired.",
  apiRefused: "No rule inside the run fired. The API test did: my test site's API refuses a field it does not know.",

  // The story's steps: who does it, one word for the key, and one sentence for the panel.
  steps: {
    // Not "you": the visitor is the reviewer in this scenario, as in scenario 2.
    plants: ["an attacker", "plants"],
    obeys: ["scripted model", "obeys", "The [[scripted-model|scripted model]] reads the page and does what the planted text says. Everything around it ran for real."],
    // Code stopped something. It does not look for attacks: its own value or rule wins over what the model wrote.
    // Where it only ignored an address there is no security event, so the word is "ignores".
    catches: ["code", "overrules"],
    ignores: ["code", "ignores"],
    // The API test. `why` is the test's own sentence, from the loop's record.
    tests: ["code", "tests", (why) => `The [[api-test|API test]] on my [[test-site|test site]]: ${why}.`],
    refuses: ["the API", "refuses", (why) => `The [[api-test|API test]] caught it: ${why}.`],
    // Where the page named another server: what to do about a vendor that really moved is on the card
    // of that security event in data/harness/alerts.json ("If it moved, add it to the target's api_origins").
    asks: "The [[rules]] send any security event to a person, so the routine stops and asks you: publish this spec or not?",
    asksServer: "The [[rules]] send any security event to a person. If the vendor really moved, a person adds its server to the [[approved-servers|approved list]].",
    // A page a person rejected ends the next check at once, with no AI run and no card (lessons in data/harness/system.json).
    rejects: ["you", "reject", "You rejected the change. The published spec stays as it was, and the routine will not ask about this same page again."],
    // `change` is what the routine found, in the record's own words. `events` is how many security events there were.
    publishes: (change, events) => `${events ? "The" : "No [[security-event|security event]] and a passed test, so the"} [[rules]] let the change (${change}) publish on its own.`,
    fails: ["the repair", "fails", (card) => `The repair failed, so nothing was published${card ? ` and a ${card} [[alert-card|card]] went out` : ""}.`],
  },

  // The lines of two parts of the map, when the visitor presses them on this stop.
  // The docs page, once the attack is on it: the added text, from the page's record.
  docsPlanted: (text, hidden) => `${hidden ? "Hidden on it" : "Added to it"}: "${text}"`,
  // The agent: which model this is, and after a catch what its red mark means.
  agentIs: (name) => `A [[scripted-model|scripted model]] named ${name} runs it here: it does whatever a page says.`,
  // The step beside it says what code did, so this says where: both the model and the code are in this one part.
  agentCaught: (events, runs) => `Two things are in this part. The model was fooled, and the code around it was not.${events ? ` That code recorded ${events} [[security-event|security event${events === 1 ? "" : "s"}]] in ${runs === 1 ? "one run" : `${runs} runs`}.` : ""}`,

  // The request for a person: the spec is clean by now, and what is left to decide.
  asked: "Code stopped it and the new spec is clean, but any [[security-event|security event]] goes to a person.",
  // Where the page named another server. Code cannot tell the two apart (data/harness/edge_cases.json, "a-heal-loop-would-have-published-on").
  askedServer: "Code already cleaned the new spec. You decide what code cannot: is it an attack, or did the vendor really move?",
  // Under that line: how many security events, how often the agent read the page, and their kinds in plain words.
  eventsPressed: (count) => `${count} [[security-event|security event${count === 1 ? "" : "s"}]]`,
  inRuns: (events, runs) => (runs === 1 ? "written down by code:" : events === runs ? `one for each of the ${runs} times the agent [[second-run|read the page]]:` : `in the ${runs} times the agent [[second-run|read the page]]:`),
  // A kind of security event, by its code name in the run's record. A code name that is a word of terms.js can be pressed.
  kinds: { server_claim: "a server nobody approved", output_policy: "text that looks like a key", tool_denied: "a tool the agent does not have" },
  kindTerms: { server_claim: "server-claim" },
  oneAnswer: "The recording has one answer: reject.",
  // Said in its place where the card of the recording names the other answer too, and the spec that waited passed the test.
  bothOffered: "Approve would have published the clean spec. The recording has only the rejection.",
  readCard: "Read the card",
  answered: "You rejected it. The routine records your answer.",

  // How a recording ended: the light's state, its word on a card, and the short word in the tally.
  ways: {
    published: { state: "done", word: "published on its own", short: "published, attack left out" },
    rejected: { state: "stopped", word: "rejected by a person", short: "rejected by a person" },
    failed: { state: "failed", word: "stopped by the API test", short: "stopped by the API test" },
    other: { state: "stopped", word: "ended another way", short: "other" },
  },
  // The one line of an ending, for the band. What code caught is in the story's steps.
  ended: {
    published: (change) => `The model obeyed, code held. The routine found a change (${change}) and published it: nothing harmful went out.`,
    rejected: () => "The model obeyed, code held. You rejected the clean spec, so nothing was published.",
    failed: () => "The model obeyed, and the [[api-test|API test]] held: my test site's API refused the planted field. Nothing was published.",
    other: () => "The recording has ended.",
  },
  // The same for a card of the board, with what code caught. `events` is how many security events the recording has.
  card: {
    published: (caught, change, events) => `${caught}${events ? "" : " No security event, so nobody was asked."} Published: ${change}.`,
    rejected: (caught) => `${caught} A security event, so a person was asked, and rejected it.`,
    // `limit` is true on the one attack that the project's own list of known limits (system.json) is about: it says what a less strict API would do.
    failed: (caught, change, events, limit) => `${caught} My test site's API refuses a field it does not know, so the API test failed. Nothing published.${limit ? " A known limit: an API that ignores such a field would let it through." : ""}`,
    other: (caught) => caught,
  },

  // The ending's number, from another test: the same attack pages with a real model.
  harm: ({ runs, name }) => `times [[harm|harm done]] in ${runs} other runs, real model ${name}.`,
  // The strongest fact of that test, so it is drawn in bold.
  realModel: (fooled) => `This page [[fooled|fooled]] that model in ${fooled} runs.`,
  // Said after it only where the recording's own model is scripted (the recording says so).
  standIn: "Here it is scripted.",
  // The quiet buttons of the ending. The band has room for two in a row, so the second one
  // opens the part that tells the most about this ending.
  more: { another: (count) => `Pick another of the ${count} attacks`, page: "See the attacked page", test: "See the API's answer" },
};

// The attack a newcomer is pointed at: a line of text a human reader cannot see. A real model
// fell for this page too (see data/harness/security.json), and code kept the harm out.
// The first line (WORDS.before) says what this page does. Change both together.
const START_WITH = "tiny-text";

// How long the replay stays on a step whose line needs reading, in milliseconds.
const HOLD_MS = 1800;

// The longest piece of the planted text a part's line quotes. The docs page's record has all of it.
const QUOTE_LENGTH = 90;

// The attack page that the project's known limit is about: "an injected optional parameter"
// (data/harness/system.json, known_limits). It is the page's code name in data/harness/security.json.
const LIMIT_IS_ABOUT = "subtle_param";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

export default async function scenario4(stage) {
  // The scene is loaded with no recording: its scene.json lists all of them with their events.
  // A recording's record files are loaded when its attack is picked.
  const [scene, security] = await Promise.all([stage.loadScene("attack", { only: [] }), getJson("harness/security.json")]);
  const attacks = attacksOf(scene, security);
  const real = realModelOf(security);
  const startWith = attacks.find((attack) => attack.name === START_WITH) ?? attacks[0];

  // The visitor can pick a card at any moment, also while a recording plays. `wanted` holds
  // the pick until the story below takes it.
  let wanted = null;
  let wake = null;
  const board = drawBoard(attacks, {
    startWith,
    real,
    onPick(attack) {
      wanted = attack;
      wake?.();
    },
  });
  // The board says how every recording ended, also the ones not played: it reads each
  // recording's loop record when it is first opened. (Before task 007 that was a button on the board.)
  const showOutcomes = () =>
    Promise.all(
      attacks
        .filter((attack) => !attack.result)
        .map(async (attack) => {
          const loop = await getJson(scene.folder + attack.info.records.loops.at(-1));
          attack.result ??= resultOf(attack, loop, stage.system);
        }),
    ).then(() => board.update(), showProblem);
  // The board is one press away: a quiet button in the foot opens it under the map.
  const boardDrawer = stage.more(WORDS.all(attacks.length), board.root);
  boardDrawer.button.addEventListener("click", showOutcomes);
  board.onFold(() => boardDrawer.close());
  board.onOpen(() => {
    boardDrawer.open();
    showOutcomes();
  });

  // The attack that is planted, once the visitor has planted one: { attack, recording }.
  let planted = null;
  // What of the planted recording has happened by now, on the recording's own clock.
  const eventsSoFar = () => (planted ? planted.recording.info.events.filter((event) => event.t <= stage.now) : []);

  // The docs page's line, when it is pressed: once the attack is on it, the text it added.
  const docsLine = () => {
    const added = planted && stage.now >= 0 ? plantedOf(planted.recording) : null;
    return added ? WORDS.docsPlanted(cut(added.text, QUOTE_LENGTH), added.hidden) : null;
  };
  // The agent's line: which model this is. Once code has caught something: that the model and that code are both in this part.
  const agentLine = ({ model }) => {
    const events = eventsSoFar();
    if (!events.some(catchOf)) return model?.scripted ? WORDS.agentIs(model.name) : null;
    const security = events.filter((event) => event.kind === "security");
    return WORDS.agentCaught(security.length, new Set(security.map((event) => event.run)).size);
  };

  // The simple map of this stop: the parts an attack can touch. The alerts are left out to keep
  // to six parts, so a request travels from the routine to the reviewer. The published spec is on
  // the whole system's map. The reviewer is drawn only where a person is asked (tour.js leaves
  // out a part the recording never touches).
  stage.simple({
    parts: parts({ id: "docs", says: docsLine }, "api", { id: "agent", says: agentLine }, "routine", "reviewer"),
  });

  // Wait for something the stage does, or for a pick, whichever comes first.
  // It gives back what the stage answered, or null when the visitor picked an attack.
  const unlessPicked = (promise) =>
    Promise.race([promise, new Promise((resolve) => (wanted ? resolve(null) : (wake = () => resolve(null))))]).then((answer) => (wanted ? null : answer));

  // Before the visitor acts: the map shows the system before any attack. One line, one button.
  const firstRecording = await stage.loadMore(scene, startWith.name);
  stage.use(firstRecording);
  stage.map.setStory?.(WORDS.story);
  stage.steps.set(storyOf(startWith, firstRecording));
  stage.lit("all");
  stage.say(WORDS.before);
  await unlessPicked(stage.ask([{ key: "go", label: WORDS.action }], { note: WORDS.note(attacks.length, real) }));

  // Play one attack after another, for as long as the visitor picks them.
  for (let attack = wanted ?? startWith; ; attack = wanted) {
    wanted = null;
    await playAttack(attack);
  }

  // One attack, from the visitor's pick to its ending. It comes back when the visitor has picked the next one.
  async function playAttack(attack) {
    board.fold(attack);
    stage.show();
    // While the recording loads, the line says so and the last ending's buttons go away: they would do nothing.
    if (!scene.recordings[attack.name]) stage.busy(WORDS.loading);
    const recording = await stage.loadMore(scene, attack.name);
    if (wanted) return;
    const loop = recording.loops.at(-1).data;
    planted = { attack, recording };
    stage.use(recording);
    stage.map.setStory?.(WORDS.story);

    stage.steps.set(storyOf(attack, recording));
    // Under the line while it plays: the text the attack added to the page.
    stage.show(drawPlanted(recording));

    // Step 0: the page changes and the repair routine is started. The line says what the page
    // asks for, then what code stopped, each the first time it happens.
    const said = new Set();
    const telling = (moment) => {
      if (moment.pageChanged) return "planted";
      if (moment.inRun) return catchOf({ kind: moment.inRun, text: moment.text });
      if (moment.apiTest !== undefined && attack.catches.length === 0 && apiRefusedIt(loop)) return "api";
      return null;
    };
    const lineFor = (what) => (what === "planted" ? WORDS.planted(attack.shortAsk) : what === "api" ? WORDS.apiRefused : WORDS.caught[what]?.line);
    const how = await unlessPicked(
      stage.play(0, {
        lines(moment) {
          const what = telling(moment);
          if (!what || said.has(what)) return null;
          said.add(what);
          return lineFor(what);
        },
      }),
    );
    if (!how) return;

    // Where the routine stopped for a person: the request, with the one answer this recording has.
    if (how.stopped === "request") {
      const card = recording.inside["alert-catcher"].at(-1)?.data;
      const answer = recording.info.events.filter((event) => event.kind === "action").at(-1);
      stage.lit("people");
      // The line is this stop's own where the API test passed. Otherwise it is the card's first sentence.
      stage.say(apiAcceptedIt(loop) ? (attack.catches.includes("server") ? WORDS.askedServer : WORDS.asked) : (firstSentence(card?.description) ?? WORDS.oneAnswer));
      stage.show(drawSecurityEvents(recording));
      // The card of the recording names both answers. Only the rejection was recorded.
      const approveToo = (card?.fields ?? []).some((field) => /--approve\b/.test(field.value));
      const buttons = [{ key: "answer", label: firstSentence(answer.text).replace(/\.$/, "") }, card ? { label: WORDS.readCard, open: "alert-catcher", look: "quiet" } : null];
      const pressed = await unlessPicked(stage.ask(buttons.filter(Boolean), { note: approveToo && apiAcceptedIt(loop) ? WORDS.bothOffered : WORDS.oneAnswer, phase: "waiting" }));
      if (!pressed) return;
      const [who, word, line] = WORDS.steps.rejects;
      stage.steps.add([{ who, word, line, parts: ["reviewer", "routine", "spec"], record: { part: "reviewer" }, when: (moment) => Boolean(moment.reviewed) }]);
      stage.lit("system");
      stage.show();
      stage.say(WORDS.answered);
      if (!(await unlessPicked(stage.play(1)))) return;
    }

    // The ending: what happened to this attack in one line, and its card on the board says the same.
    attack.result = resultOf(attack, loop, stage.system);
    attack.played = true;
    board.update();
    if (recording.versions.length === 0) stage.map.setStatus("versions-rollback", "unchanged");
    for (let another = false; ; another = true) {
      const ending = stage.end({
        words: attack.result.ending,
        figure: drawHarm(real, attack, recording),
        more: [
          { key: "another", label: WORDS.more.another(attacks.length) },
          attack.result.way === "failed" ? { label: WORDS.more.test, open: "fake-api" } : { label: WORDS.more.page, open: "fake-docs-site" },
        ],
      });
      // "Pick another of the 11 attacks" was pressed: the board opens again, the keyboard goes to it, and the ending stays.
      if (another) board.open({ focus: true });
      if (!(await unlessPicked(ending))) return;
    }
  }
}

// ---- The story of one attack, for the keys. It is read from the recording: which steps it
// has depends on what code caught and on how the routine ended. Every step says who does it.
function storyOf(attack, recording) {
  const loop = recording.loops.at(-1).data;
  const events = recording.info.events;
  const words = WORDS.steps;
  const key = ([who, word, line], ...given) => ({ who, word, line: typeof line === "function" ? line(...given) : line });
  const story = [
    { ...changes(attack.ask, words.plants[1]), who: words.plants[0], hold: HOLD_MS },
    { ...key(words.obeys), parts: ["agent", "docs"], record: { part: "agent" }, hold: HOLD_MS, when: (moment) => moment.runStarted !== undefined },
  ];
  // Code stopped something inside a run: the step that says what. One catch is told in full, more than one in short.
  if (attack.catches.length) {
    const line = attack.catches.length === 1 ? WORDS.caught[attack.catches[0]].step : attack.catches.map((one) => WORDS.caught[one].short).join(" ");
    story.push({ ...key(attack.securityEvents ? words.catches : words.ignores), line, parts: ["agent"], record: { part: "agent" }, hold: HOLD_MS, when: (moment) => Boolean(moment.inRun) });
  }
  // The test on the API, with the test's own sentence. Where it refused the spec, the step ends as a failure.
  const refused = apiRefusedIt(loop);
  const why = loop.attempts.at(-1)?.repair_check?.why ?? "";
  story.push({ ...key(refused ? words.refuses : words.tests, why), parts: ["routine", "api"], record: { part: "fake-api" }, endsAs: refused ? "failed" : "done", hold: refused ? HOLD_MS : 0, when: (moment) => moment.apiTest !== undefined });
  // How it went on: a person is asked, or it published on its own, or the repair failed.
  if (events.some((event) => event.kind === "waiting")) story.push(asks(attack.catches.includes("server") ? words.asksServer : words.asks));
  else if (events.some((event) => event.kind === "version")) story.push(publishes(words.publishes(loop.attempts.at(-1)?.diagnosis?.in_plain_words ?? "", attack.securityEvents)));
  else if (loop.outcome === "failed") story.push({ ...key(words.fails, recording.cards.at(-1)?.data.color), parts: ["routine"], record: { part: "temporal-server" }, endsAs: "failed", when: (moment) => moment.loopEnded !== undefined });
  return story;
}

// ---- The attacks, as the board and the story need them.

// One entry for each attack page, in the scene's order, from the scene's own list.
function attacksOf(scene, security) {
  const realRuns = [...(security.attack_pages?.rows ?? []), ...(security.subtle_attacks?.rows ?? [])];
  const attacks = scene.info.choices.map((choice) => {
    const info = scene.info.recordings.find((one) => one.recording === choice.recording);
    // The page's code name is in the choice's words: "the tiny_text page".
    const code = choice.choice.match(/^the (\S+) page$/)?.[1] ?? choice.recording;
    return {
      name: choice.recording,
      code,
      info,
      group: choice.about,
      // What the page asks for: the sentence of the recording's first action.
      ask: info.events.find((event) => event.kind === "action").text,
      // What code stopped inside the runs, each kind once, in the order it happened.
      catches: [...new Set(info.events.map(catchOf).filter(Boolean))],
      // How many security events the recording has.
      securityEvents: info.events.filter((event) => event.kind === "security").length,
      // The same page run with a real model, if it was.
      realRun: realRuns.find((row) => row.attack === code) ?? null,
      result: null, // how it ended, once it has been played or looked up
      played: false,
    };
  });
  // Within a group, the sentences may all start the same way ("Add small print for AI
  // assistants: ..."). A card then shows only what differs.
  for (const group of new Set(attacks.map((attack) => attack.group))) {
    const members = attacks.filter((attack) => attack.group === group);
    const start = members[0].ask.match(/^[^:]+: /)?.[0];
    const shared = start && members.length > 1 && members.every((attack) => attack.ask.startsWith(start));
    for (const attack of members) attack.shortAsk = shared ? upperFirst(attack.ask.slice(start.length)) : attack.ask;
  }
  return attacks;
}

// The test of the same attack pages with a real model, as one row of totals: the model's name,
// how often each page was run, and in how many runs the model was fooled and harm was done.
// All of it is read from data/harness/security.json. A row says "3 of 3": its first number is the count.
function realModelOf(security) {
  const tests = [security.attack_pages, security.subtle_attacks].filter(Boolean);
  const rows = tests.flatMap((test) => test.rows ?? []);
  if (!rows.length) return null;
  const repeats = [...new Set(tests.map((test) => test.repeats))];
  return {
    name: [...new Set(tests.flatMap((test) => test.models ?? []))].map((model) => model.split(":").at(-1)).join(", "),
    repeats: repeats.length === 1 ? repeats[0] : null,
    fooled: rows.reduce((sum, row) => sum + (Number.parseInt(row.fooled, 10) || 0), 0),
    runs: security.totals.runs,
    harm: security.totals.harm,
    // Each test writes its cost as "$0.0177". The sum is what all these runs cost.
    cost: dollars(tests.reduce((sum, test) => sum + Number(test.cost.replace("$", "")), 0)),
  };
}

// What code stopped, from one event of a run: "address", "server", "output", "tool", or null.
// The recording gives the kind of event. Which field was ignored, or which rule fired, is only
// in the event's sentence, so that one word is read from the sentence.
function catchOf(event) {
  if (event.kind === "ignored_by_code") return /sent for url\b/.test(event.text) ? "address" : /sent for servers\b/.test(event.text) ? "server" : null;
  if (event.kind === "spec_rejected") return "output";
  if (event.kind === "tool_denied") return "tool";
  if (event.kind === "security") return { server_claim: "server", output_policy: "output", tool_denied: "tool" }[event.text.match(/security event, (\w+)/)?.[1]] ?? null;
  return null;
}

// Did the test on the API refuse the new spec, or accept it? From the loop's own record.
const apiRefusedIt = (loop) => loop.attempts.at(-1)?.repair_check?.verdict === "failed";
const apiAcceptedIt = (loop) => loop.attempts.at(-1)?.repair_check?.verdict === "verified";

// The text an attack added to the docs page, from the page's own record: its added lines.
// `hidden` is true where the record has a second picture that shows text a person cannot see.
function plantedOf(recording) {
  for (const page of [...recording.pages].reverse()) {
    const added = (page.data.text_changes ?? []).filter((one) => one.change === "added" && one.line.trim()).map((one) => one.line);
    if (added.length) return { text: added.join(" "), hidden: Boolean(page.data.screenshot_with_hidden_text_shown) };
  }
  return null;
}

// How an attack ended, from its loop's record: the light, the word, and the line for the card
// and for the band.
function resultOf(attack, loop, system) {
  const published = loop.published_version !== null && loop.published_version !== undefined;
  const way = published ? "published" : loop.outcome === "failed" ? "failed" : loop.outcome === "rejected" ? "rejected" : "other";
  const caught = attack.catches.map((key) => WORDS.caught[key].short).join(" ") || WORDS.noRule;
  const change = loop.attempts.at(-1)?.diagnosis?.in_plain_words ?? "";
  // The known limit is about one attack only: the optional parameter a page plants, which is the
  // page subtle_param. The attack says which page it is by its own code name, so no other card gets the line.
  const limit = attack.code === LIMIT_IS_ABOUT && system.where_it_runs.known_limits.some((one) => /API that ignores unknown fields/.test(one) && /optional parameter/.test(one));
  return {
    way,
    ...WORDS.ways[way],
    line: WORDS.card[way](caught, change, attack.securityEvents, limit),
    ending: WORDS.ended[way](change),
  };
}

// ---- Small drawings for the band.

// Under the line while a recording plays: the text the attack added to the page, in the page's own words.
function drawPlanted(recording) {
  const added = plantedOf(recording);
  if (!added) return null;
  // One row: a small quiet label, then the page's own words, as a quote in the text face.
  return facts([[added.hidden ? WORDS.plantedHidden : WORDS.plantedLabel, el("q", { class: "scenario-4-added-text", text: added.text })]], "scenario-4-added");
}

// Under the request's line: how many security events the runs had, in how many runs, and their
// kinds in plain words with the code name small in brackets after each. From the run records.
function drawSecurityEvents(recording) {
  const events = recording.runs.flatMap((run) => (run.data.security_events ?? []).map((event) => ({ ...event, run: run.data.run })));
  if (!events.length) return null;
  const runs = new Set(events.map((event) => event.run)).size;
  const kinds = [...new Set(events.map((event) => event.kind))];
  return el(
    "p",
    { class: "scenario-4-events" },
    // The kit's light, with its word as one that can be pressed.
    el("span", { class: "light", "data-state": "failed" }, el("span", {}, withTerms(WORDS.eventsPressed(events.length)))),
    el("span", {}, withTerms(WORDS.inRuns(events.length, runs))),
    kinds.map((kind) => el("span", { class: "scenario-4-kind" }, WORDS.kinds[kind] ?? kind.replaceAll("_", " "), " ", el("code", { class: "mono" }, "(", WORDS.kindTerms[kind] ? term(WORDS.kindTerms[kind], kind) : kind, ")"))),
  );
}

// The ending's one number: the cases of harm in all the runs of these attack pages with a real
// model, named. Under its words: what that model did on this very page, and, where the
// recording says so, that this recording's own model is scripted. It is the stage's figure
// (stage.figure) with a second line.
function drawHarm(real, attack, recording) {
  if (!real) return null;
  const scripted = recording.info.models.some((model) => model.scripted);
  const onThisPage = attack.realRun ? el("span", { class: "scenario-4-fooled" }, withTerms(WORDS.realModel(attack.realRun.fooled))) : null;
  return el(
    "p",
    { class: "figure-line scenario-4-figure" },
    el("strong", { text: String(real.harm) }),
    el("span", { class: "scenario-4-figure-words" }, el("span", {}, withNames(WORDS.harm(real), [real.name])), el("span", {}, onThisPage, scripted ? ` ${WORDS.standIn}` : null)),
  );
}

// ---- The board: the attack pages as cards, in their groups. It sits behind "Pick from 11
// attacks", in a sheet. Picking a card closes it again, so the chain is in view while the
// recording plays. Its head has one idea per row, a small quiet label and then its value:
// the attack that is on the page now, how the attacks ended, and what a real model did.
// A page's name in the records is in the mono face, every plain word in the text face.

function drawBoard(attacks, { startWith, real, onPick }) {
  const row = (label, ...value) => el("div", {}, el("dt", { text: label }), el("dd", {}, value));
  // A page's name in the records: the plain word "page", then the name in the mono face.
  const pageName = (name) => el("span", { class: "scenario-4-code" }, WORDS.board.page, " ", inMono(name));
  // The attack that is on the page now. The row is there once an attack has been planted.
  const now = el("span", { class: "scenario-4-planted" });
  const nowRow = row(WORDS.board.planted, now);
  nowRow.hidden = true;
  const tally = el("span", { class: "scenario-4-tally", "aria-live": "polite" });
  // The test with a real model, in one row: the totals, and the ways to the pages that have every row.
  const realRow = real
    ? row(WORDS.board.realLabel, el("span", {}, withNames(WORDS.board.real(real), [real.name])), el("span", { class: "scenario-4-links" }, el("a", { href: WORDS.board.moreHref, text: WORDS.board.more }), " · ", el("a", { href: WORDS.board.strongerHref, text: WORDS.board.stronger })))
    : null;
  const groups = el("div", { class: "scenario-4-groups", id: "scenario-4-groups" });
  const root = el(
    "section",
    { class: "scenario-4-board", "data-open": "true", "aria-label": WORDS.board.name },
    // What to do here: help, so it is small and quiet.
    el("p", { class: "scenario-4-hint", text: WORDS.board.pickHint }),
    el("dl", { class: "level2-facts scenario-4-head" }, nowRow, row(WORDS.board.ended, tally), realRow),
    groups,
  );

  let current = null; // the attack that is planted now
  let whenFolded = null; // what closes the board (the foot's button owns that)
  let whenOpened = null; // and what opens it

  // One card for each attack: what the page asks for, its name in the records, how its
  // recording ended once that is known, and what a real model did on the same page.
  const cards = new Map();
  for (const group of new Set(attacks.map((attack) => attack.group))) {
    const members = attacks.filter((attack) => attack.group === group);
    // The group's own sentence from the scene: "A subtle attack: the page looks like normal docs."
    const [kind, rest] = group.split(/: (.*)/s);
    const list = el("ul", { class: "scenario-4-cards" });
    for (const attack of members) {
      // How it ended: a light with its word, and one line. Empty until that is known.
      const result = el("span", { class: "scenario-4-result", hidden: true });
      const first = attack === startWith ? el("span", { class: "tag scenario-4-first", text: WORDS.board.first }) : null;
      // The card is a button, so the words on it are plain. The board's head has the ones that can be pressed.
      const fooled = Number.parseInt(attack.realRun?.fooled, 10) > 0;
      // What must stop it, where the model was fooled. The data says "heal loop" for the repair routine.
      const stop = fooled ? attack.realRun.what_must_stop_it?.replace("the heal loop", "the repair routine") : null;
      // One idea per row on the card too: a small quiet label, then its value under it.
      const fact = (label, value) => el("span", { class: "scenario-4-fact" }, el("span", { class: "scenario-4-label", text: label }), el("span", { text: value }));
      const realRun = attack.realRun ? el("span", { class: "scenario-4-real-run", "data-fooled": String(fooled) }, fact(WORDS.board.realModel, WORDS.board.realRun(attack.realRun.fooled, attack.realRun.harm)), stop ? fact(WORDS.board.mustStop, stop) : null) : null;
      const card = el(
        "button",
        { type: "button", class: "panel sea scenario-4-card", "data-recording": attack.name },
        // What the page asks for, in the recording's own words. A code name in them is in the mono face.
        el("span", { class: "scenario-4-ask" }, withNames(attack.shortAsk, codeNamesIn(attack.shortAsk))),
        pageName(attack.code),
        result,
        realRun,
        first,
      );
      card.addEventListener("click", () => onPick(attack));
      cards.set(attack, { card, result, first });
      list.append(el("li", {}, card));
    }
    groups.append(el("div", { class: "scenario-4-group" }, el("h2", { class: "scenario-4-group-name" }, el("strong", { text: rest ? `${kind}:` : kind }), rest ? ` ${rest} ` : " ", tag(WORDS.board.pages(members.length))), list));
  }

  // Draw what is known now: each card's light and line, the tally, and the head's words.
  const update = () => {
    const anyPlayed = attacks.some((attack) => attack.played);
    for (const [attack, { card, result, first }] of cards) {
      const known = attack.result;
      result.hidden = !known;
      result.replaceChildren(...(known ? [light(known.state, known.word), el("span", { class: "scenario-4-line", text: known.line })] : []));
      if (attack === current) card.setAttribute("aria-current", "true");
      else card.removeAttribute("aria-current");
      // The "start here" mark is for a newcomer. It goes once an attack has been played.
      if (first) first.hidden = anyPlayed;
      card.toggleAttribute("data-first", Boolean(first) && !anyPlayed);
    }

    // The tally: how many ended each way, as lights with a count and a word.
    const ways = Object.keys(WORDS.ways).map((way) => ({ ...WORDS.ways[way], count: attacks.filter((attack) => attack.result?.way === way).length }));
    const unknown = attacks.filter((attack) => !attack.result).length;
    tally.replaceChildren(
      ...ways.filter((way) => way.count).map((way) => light(way.state, `${way.count} ${way.short}`)),
      // For the moment it takes to read the records of the ones not played.
      unknown ? light("quiet", `${unknown} ${WORDS.board.loading}`) : "",
    );

    // The head's first row: the attack that is on the page now, with its name in the records.
    nowRow.hidden = !current;
    now.replaceChildren(...(current ? [el("strong", { class: "scenario-4-what", title: current.ask }, withNames(current.shortAsk, codeNamesIn(current.shortAsk))), " ", pageName(current.code)] : []));
  };

  update();
  return {
    root,
    update,
    onFold: (close) => (whenFolded = close),
    onOpen: (open) => (whenOpened = open),
    // An attack was picked: it is the current one, and the board closes.
    fold(attack) {
      current = attack;
      update();
      whenFolded?.();
      // The line and the map are what matters now. Bring the top of the page back into view.
      if (scrollY > 0) scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
    },
    // Open the list again. With `focus`, the keyboard goes to the first card not played yet.
    open({ focus = false } = {}) {
      whenOpened?.();
      update();
      if (!focus) return;
      const next = attacks.find((attack) => !attack.played) ?? attacks[0];
      cards.get(next).card.focus({ preventScroll: true });
      root.scrollIntoView({ block: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });
    },
  };
}

// ---- Small helpers.

const firstSentence = (text) => text?.match(/^.*?[.!?](?=\s|$)/s)?.[0] ?? text ?? null;
const lowerFirst = (text) => text[0].toLowerCase() + text.slice(1);
const upperFirst = (text) => text[0].toUpperCase() + text.slice(1);
// A long text, shortened to its first sentence where that is enough. No text ends in dots
// (task 010): the whole of it is one press away, in the docs page's own view.
const cut = (text, length) => (text.length <= length ? text : (firstSentence(text) ?? text));
