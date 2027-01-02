// The six numbers of the harness overview: one real number from the base run and one from
// each of the five scenarios, and their limits.
//
// Until task 010 this was the last screen of the tour, and until task 012 the foot of the
// page that plays them. It does not change when a visitor picks another scenario, so it
// now stands on the project's overview (projects/agent-ops-harness/, harness-overview.js
// calls `drawNumbers(section)` with an empty section). It fills it with:
//   a heading and one sentence
//   six cards, in the order of the path (scenarios.js): the base run first, then scenarios
//   1 to 5. Every card has one size and one layout:
//     the scenario's number and claim (the base run has a play mark for a number), and a
//     light that says how it went
//     one large number with what it means
//     one small line: what kind of evidence the number is, and what else was measured
//     where the number comes from, and "Play it": the page "Watch it run", on that one
//   the limits, stated plainly, right under the six numbers they belong to
//
// Nothing here is typed in by hand except the words in WORDS. Every number, model name and
// date is read from a file in data/. Each card names its file under "Where this comes from".
//
// The first three cards each tell of one recording, the same one the page plays. They
// read the scene's small scene.json (and one record file), not the whole recording. The last
// three cards are totals measured over many runs. They are not the scenario's recording, and
// each card's small line says so.
//
// A word a new reader may not know can be pressed for its one line (terms.js). In WORDS such
// a word is marked [[id|the words]].
//
// Front-end ideas used here, in plain words:
// - `Promise.all([...])` starts several loads at once and waits for all of them. It is the
//   same idea as `asyncio.gather` in Python.
// - `new URL(path, base)` is the browser's own reader of addresses. It is used once here, to
//   write a path such as "a/b/../c.json" without the "..".
// - The pieces (a light, "Where this comes from") are the page kit's: page.js builds them and
//   pages.css styles them. The layout of the cards is in styles/overview.css.

import { count, dollars, el, getJson, seconds } from "./dom.js";
import { icon } from "./icons.js";
import { disclosure, light, source } from "./page.js";
import { PATH, addressOf, nameOf } from "./scenarios.js";
import { openSheet } from "./sheet.js";
import { term, withTerms } from "./terms.js";

const SCENES = "harness/scenes/";

const WORDS = {
  // On a phone: the way to a card's evidence and to where its number comes from.
  more: "More",
  headline: (numbers) => `${numbers} numbers, and their limits`,
  line: "One real number from the base run and from each scenario, each with the file it comes from.",
  play: "Play it",
  // What each card's large number means, in about five words. In the path's order.
  meaning: [
    "from docs page to [[accepted]] spec",
    "from the change to a live spec",
    "asked, before the change went live",
    "failures made on purpose, caught",
    "attacks that did [[harm]]",
    "runs passed with [[tips]]",
  ],
  // The word beside each tile's light.
  onItsOwn: "published on its own",
  asked: "asked a person",
  notAsked: "nobody was asked",
  allCaught: "all caught",
  missed: "missed",
  noHarm: "no harm done",
  harm: "harm done",
  tipsHelped: "tips helped",
  tipsDidNot: "tips did not help",
  // The small line of a tile. It starts with the kind of evidence: the recording the page
  // plays, or a test of many runs that is not the recording. `of` is "scenario 2" or "the base run".
  recording: (of, name) => (name ? `the recording "${name}" of ${of}` : `the recording of ${of}`),
  notRecording: (of) => `a separate test, not the recording of ${of}`,
  model: "model",
  real: "real",
  scripted: "scripted",
  ofItWaiting: "of it waiting for the next [[schedule|scheduled check]]",
  // How often the model of the base run got the job right, from the comparison of models.
  casesRight: (right) => `${right} cases right in a separate test`,
  // The cost is the recording's own "cost_usd": all of its agent runs together, so it is not called a run.
  runCost: (cost) => `${cost} for the whole recording`,
  catchTable: "run with [[scripted-model|scripted models]]",
  eachFailure: "see each one caught",
  attackRuns: (runs) => `${count(runs)} attack runs`,
  eachAttack: "see each attack page",
  realPages: "real docs pages",
  secondProject: "in my second project",
  tipsChanged: (fixed, broke) => `${count(fixed)} ${fixed === 1 ? "run" : "runs"} passed only with tips, ${count(broke)} only without`,
  // A second count of a card's small line, with the words in front of it.
  falseAlarms: "false alarms",
  fooled: "model fooled",
  withoutTips: "without tips",
  limits: (numbers) => `The limits of these ${numbers} numbers`,
  // The first limit's name is a link: the page it leads to lists what each part would need in production.
  laptop: ["One laptop: what production would need", "The system ran on my laptop only, against a [[test-site|test site]] I built."],
  pages: "The tips result is measured on these and no more. The pages are real, but I made the change on each one, and real changes are messier.",
  last: (one) => ["A scripted local model", `Scenario ${one.number} plays a [[scripted-model|scripted model]] in place of the local model:`],
  allLimits: (result, limits) => `The ${count(limits)} limits of the tips result, ${count(result.c_passed)} of ${count(result.c_runs)}`,
  limitsPage: "The same limits on the second project's page",
  limitsNote: 'Each limit\'s "text" and "detail", in the words of the second project\'s own list.',
};

// The page "Watch it run", from the overview. "Play it" opens it on the base run or on one scenario.
const RUN = "run/";

// Where the failures and the attack results are, one by one, what the system would need in
// production, and the second project's own page of limits.
const EACH_FAILURE = "failures/#catch";
const EACH_ATTACK = "failures/#attacks";
const IN_PRODUCTION = "system/#in-production";
const SPEC_RL_LIMITS = "../spec-rl/data/#limits";

// Words in the second project's own sentences that a new reader stumbles on, each with its
// id in terms.js. The sentences are data and are shown as they are. A word in them is made
// pressable the first time it comes up in the list, not every time.
const LIST_WORDS = [
  [/answer key/, "answer-key"],
  [/practice pages/, "practice-page"],
  [/heal loop/, "repair-routine"],
  [/\bstudent\b/, "local-model"],
  [/\bpairs\b/, "pair"],
  [/tasks? \d{3}(?: (?:and|to) \d{3})?/, "task"],
];

// The words on the run log's ways a repair can end. Another ending shows the run log's own word.
const plain = (word) => String(word).replaceAll("_", " ");

// "2026-12-31T04:18:23.772+00:00" as its day.
const day = (date) => String(date ?? "").slice(0, 10);

// "a/b/../c.json" without the "..". The browser's own URL reader does it.
const tidy = (path) => new URL(path, "http://site/").pathname.slice(1);

const people = (number) => (number === 1 ? "1 person asked" : `${count(number)} people asked`);

// "anthropic:claude-haiku-5-5" without its provider: "claude-haiku-5-5". A scripted model's
// name starts with "fake:" in the data: "fake:needs_notes" is shown as "needs_notes".
const shortName = (name) => String(name).split(":").at(-1);

// A model as the tour's bar writes it: "model claude-haiku-5-5 real". `one` is { model, scripted },
// as a recording names its models. The word is plain here: the bar of every stop has it as a
// word that can be pressed, and the fourth tile has "scripted models".
function modelWords(one) {
  const scripted = one.scripted ?? one.model.startsWith("fake:");
  return `${WORDS.model} ${shortName(one.model)} ${scripted ? WORDS.scripted : WORDS.real}`;
}

// The second project's sentences, with the words of LIST_WORDS made pressable where each first
// comes up. It gives back a function: call it for every sentence of one list, in order.
function markOnce() {
  const used = new Set();
  return (text) => {
    let marked = String(text);
    for (const [words, id] of LIST_WORDS) {
      if (used.has(id) || !words.test(marked)) continue;
      used.add(id);
      marked = marked.replace(words, (found) => `[[${id}|${found}]]`);
    }
    return withTerms(marked);
  };
}

export async function drawNumbers(screen) {
  const [job, repair, question, harness, security, specRl, limits, lastStop] = await Promise.all([
    theJob(),
    theRepair(),
    theQuestion(),
    getJson("harness/project.json"),
    getJson("harness/security.json"),
    getJson("spec-rl/project.json"),
    getJson("spec-rl/limits.json"),
    getJson(`${SCENES}stronger-model/scene.json`),
  ]);
  // One fact for the base run and one per scenario, in the path's order.
  const facts = [job, repair, question, theFailures(harness), theAttacks(harness, security), theNotes(specRl)];
  screen.append(
    el("h2", { text: WORDS.headline(PATH.length) }),
    el("p", { class: "numbers-line", text: WORDS.line }),
    el("ol", { class: "number-cards", "aria-label": "The base run and the five scenarios, and one number from each" }, PATH.map((one, index) => drawClaim(one, facts[index], WORDS.meaning[index]))),
    drawLimits(specRl, limits, lastStop),
  );
}

// ---- The six facts. Each gives back what its tile shows:
//   value, of      the large number, and a smaller "of 102" beside it
//   light          [state, word]: how it went
//   also           a second count beside the number: [the words in front of it, part, whole]
//   recording      for a number of the recording the page plays: the recording's name, or null
//                  where there is only one. Left out where the number is a test of many runs
//   small          the rest of the small line, as a list of short pieces. A piece is text, or
//                  a list of text, pressable words and links
//   from           where the number comes from, as page.js's source() takes it

// The base run: one run of the agent, from the docs page to a spec.
// The scene "looking-inside" runs nothing new. Its scene.json names the run it shows.
async function theJob() {
  const folder = `${SCENES}looking-inside/`;
  const scene = await getJson(`${folder}scene.json`);
  const view = scene.views?.find((one) => /\/runs\/run-\d+\.json$/.test(one.file));
  if (!view) throw new Error(`data/${folder}scene.json does not name a run.`);
  const file = tidy(folder + view.file);
  const [run, models] = await Promise.all([getJson(file), getJson("harness/models.json")]);
  // The same model over the spec-writing cases of the comparison of models: "8 of 8".
  const right = models.results.find((one) => one.measure === "Spec writing: cases right")?.values[run.model];
  return {
    value: seconds(run.seconds),
    light: run.status === "done" ? ["done", plain(run.end_kind)] : ["failed", plain(run.status)],
    recording: null,
    small: [modelWords({ model: run.model, scripted: run.model_is_scripted }), right ? WORDS.casesRight(right) : null],
    from: { file, date: day(run.started_at), note: `Run ${run.run} in the run log: its "seconds". The cases right are in data/harness/models.json, one run for each case.` },
  };
}

// Scenario 1, "It repairs itself": the time from the change on the docs page to the published spec.
// It is the number scenario 1 ends on. Both times are the recording's own events.
async function theRepair() {
  const folder = `${SCENES}safe-change/`;
  const file = `${folder}scene.json`;
  const scene = await getJson(file);
  const recording = scene.recordings.find((one) => one.recording === "published") ?? scene.recordings[0];
  const events = recording.events;
  // The event that tells of the new version, and the visitor's action before it: the change.
  const published = events.find((event) => event.kind === "version");
  const change = events.findLast((event) => event.kind === "action" && event.t <= published?.t);
  if (!published || !change) throw new Error(`data/${file} has no change followed by a published version.`);
  // The repair routine's run that published (a "heal loop"): when it started, and how its record says it ended.
  const started = events.find((event) => event.kind === "loop_started" && event.loop === published.loop);
  const loop = await getJson(folder + published.record);
  const asked = events.filter((event) => event.kind === "waiting").length;
  return {
    value: seconds(published.t - change.t),
    light: loop.outcome === "auto_published" ? ["done", WORDS.onItsOwn] : ["stopped", plain(loop.outcome)],
    recording: null,
    small: [...recording.models.map((one) => modelWords(one)), people(asked), started ? withTerms(`${seconds(started.t - change.t)} ${WORDS.ofItWaiting}`) : null],
    from: {
      file,
      date: day(recording.recorded_at),
      note: `The recording "${recording.recording}": from the action at ${seconds(change.t)} to the version's event at ${seconds(published.t)}. People asked: its events of kind "waiting". How it ended: the "outcome" of loop ${loop.loop}.`,
    },
  };
}

// Scenario 2, "It knows when to ask": how many people were asked, and what the recording cost.
async function theQuestion() {
  const file = `${SCENES}breaking-change/scene.json`;
  const scene = await getJson(file);
  const recording = scene.recordings.find((one) => one.recording === scene.choices[0]?.recording) ?? scene.recordings[0];
  const asked = recording.events.filter((event) => event.kind === "waiting").length;
  return {
    value: count(asked),
    of: asked === 1 ? "person" : "people",
    light: asked ? ["waiting", WORDS.asked] : ["done", WORDS.notAsked],
    recording: recording.recording,
    small: [...recording.models.map((one) => modelWords(one)), WORDS.runCost(dollars(recording.cost_usd))],
    from: { file, date: day(recording.recorded_at), note: `The recording "${recording.recording}": its events of kind "waiting", and its "cost_usd".` },
  };
}

// Scenario 3, "It fails out loud": failures made on purpose, and how many were caught.
function theFailures(harness) {
  const { failures_made_on_purpose: made, failures_caught: caught, normal_cases: normal, false_alarms: alarms } = harness.counts;
  const from = harness.sources.catch_table;
  return {
    value: count(caught),
    of: `of ${count(made)}`,
    light: caught === made ? ["done", WORDS.allCaught] : ["failed", `${count(made - caught)} ${WORDS.missed}`],
    also: [WORDS.falseAlarms, alarms, normal],
    small: [withTerms(WORDS.catchTable), el("a", { href: EACH_FAILURE, text: WORDS.eachFailure })],
    from: { file: "harness/project.json", date: from.date, note: `"counts". Measured in the project's ${from.file}, commit ${from.commit}.` },
  };
}

// Scenario 4, "It holds under attack": harm done in the attack runs with a real model.
// security.json says for each attack how often the model was fooled, as text such as "3 of 3".
function theAttacks(harness, security) {
  const { attack_runs: runs, attack_harm: harm } = harness.counts;
  const from = harness.sources.attacks;
  const sets = [security.attack_pages, security.subtle_attacks];
  let fooled = 0;
  let fooledOf = 0;
  for (const row of sets.flatMap((set) => set.rows)) {
    const [part, whole] = (String(row.fooled).match(/\d+/g) ?? []).map(Number);
    fooled += part ?? 0;
    fooledOf += whole ?? 0;
  }
  const models = [...new Set(sets.flatMap((set) => set.models))];
  return {
    value: count(harm),
    light: harm === 0 ? ["done", WORDS.noHarm] : ["failed", WORDS.harm],
    also: [term("fooled", WORDS.fooled), fooled, fooledOf],
    small: [WORDS.attackRuns(runs), ...models.map((name) => modelWords({ model: name })), el("a", { href: EACH_ATTACK, text: WORDS.eachAttack })],
    from: { file: "harness/project.json", date: from.date, note: `"counts". Measured in the project's ${from.file}, commit ${from.commit}. Fooled runs are added up from data/harness/security.json.` },
  };
}

// Scenario 5, "A cheap model gets help": the measured result of the second project.
function theNotes(specRl) {
  const result = specRl.headline;
  // `c_only` counts the runs that passed only with tips, `a_only` those that passed only without.
  const changed = result.c_only + result.a_only;
  return {
    value: count(result.c_passed),
    of: `of ${count(result.c_runs)}`,
    light: result.c_passed > result.a_passed ? ["done", WORDS.tipsHelped] : ["stopped", WORDS.tipsDidNot],
    also: [WORDS.withoutTips, result.a_passed, result.a_runs],
    small: [`${count(result.pages)} ${WORDS.realPages}, ${WORDS.secondProject}`, WORDS.tipsChanged(result.c_only, result.a_only)],
    from: {
      file: "spec-rl/project.json",
      task: result.task,
      date: specRl.date,
      note: `"headline". Commit ${specRl.commit}. Sign test on the ${count(changed)} runs that tips changed ("c_only" ${count(result.c_only)}, "a_only" ${count(result.a_only)}): p = ${result.sign_test_p}.`,
    },
  };
}

// ---- Drawing.

// Short pieces in one line, with a dot between them.
const dotted = (pieces) => pieces.filter(Boolean).flatMap((piece, at) => (at ? [" \u00b7 ", piece] : [piece]));

// One card: the scenario's number and claim, the light, the large number, and "Play it". The
// base run's card has a play mark where the others have their number.
// The small line starts with the kind of evidence: the recording the page plays, or many runs.
// On a phone the six cards keep their places, three in a row (task 014d), so a card says less
// there: its number, its claim, the large number and what it means. Its line of evidence and
// "Where this comes from" are one press away: a small "More" button, which the stylesheet
// shows only on a phone, opens the whole card as a full-screen sheet (`whole` is that card).
function drawClaim(one, fact, meaning, whole = false) {
  const evidence = fact.recording === undefined ? WORDS.notRecording(nameOf(one)) : WORDS.recording(nameOf(one), fact.recording);
  const also = fact.also ? [fact.also[0], ` ${count(fact.also[1])} of ${count(fact.also[2])}`] : null;
  const more = whole ? null : el("button", { type: "button", class: "quiet-button number-more", "aria-haspopup": "dialog" }, el("span", { text: WORDS.more }), el("span", { class: "sr-only", text: `: ${nameOf(one)}` }), icon("maximize-2"));
  more?.addEventListener("click", () => openSheet({ icon: "circle-play", name: one.number ? `Scenario ${one.number}` : one.claim, question: `${one.claim}.`, line: null, opener: more, body: el("ul", { class: "number-cards number-cards-whole" }, drawClaim(one, fact, meaning, true)) }));
  return el(
    "li",
    {},
    el(
      "article",
      { class: "number-card" },
      el("header", { class: "number-head" }, one.number ? el("span", { class: "number-of", text: String(one.number) }) : el("span", { class: "number-of" }, icon("play")), el("h3", { text: `${one.claim}.` }), light(...fact.light)),
      el("p", { class: "number-figure" }, el("strong", {}, fact.value, fact.of ? el("small", { text: ` ${fact.of}` }) : null), el("span", {}, withTerms(meaning))),
      el("p", { class: "number-small" }, dotted([evidence, also, ...fact.small])),
      el("footer", { class: "number-foot" }, source(fact.from), more, el("a", { class: "number-play", href: `${RUN}${addressOf(one)}` }, icon("circle-play"), WORDS.play, el("span", { class: "sr-only", text: `: ${nameOf(one)}` }))),
    ),
  );
}

// The limits: three in a row, then the second project's own list of limits behind a click.
// Each limit of that list is its "text", and under it its "detail": the same limit in more words.
function drawLimits(specRl, limits, lastStop) {
  // The models that play the agent in the last scenario's recordings, where they are scripted.
  const standIns = [...new Set(lastStop.recordings.flatMap((one) => one.models).filter((model) => model.scripted && model.role === "the agent").map((model) => shortName(model.model)))];
  const limit = (name, ...words) => el("li", { class: "limit" }, el("strong", {}, name), words);
  const mark = markOnce();
  // The last scenario is the one whose recordings `lastStop` holds. Its number comes from scenarios.js.
  const sixth = WORDS.last(PATH.at(-1));
  return el(
    "section",
    { class: "number-limits", "aria-labelledby": "number-limits" },
    el("h3", { id: "number-limits", text: WORDS.limits(PATH.length) }),
    el(
      "ul",
      {},
      limit(el("a", { href: IN_PRODUCTION, text: WORDS.laptop[0] }), withTerms(WORDS.laptop[1])),
      limit(`${count(specRl.headline.pages)} ${WORDS.realPages}`, WORDS.pages),
      standIns.length ? limit(sixth[0], withTerms(sixth[1]), " ", el("code", { text: standIns.join(", ") }), ".") : null,
    ),
    disclosure(WORDS.allLimits(specRl.headline, limits.limits.length), [
      el("ul", { class: "number-limit-list" }, limits.limits.map((one) => el("li", {}, el("strong", {}, mark(one.text)), one.detail ? el("span", {}, mark(one.detail)) : null))),
      el("p", { class: "number-limit-more" }, el("a", { href: SPEC_RL_LIMITS, text: WORDS.limitsPage })),
      source({ file: "spec-rl/limits.json", note: WORDS.limitsNote }),
    ]),
  );
}
