// The projects page: it adds each project's one number to its panel.
//
// The page itself (projects/index.html) is plain HTML: the two panels, their sentences and their
// links are there without this script. This script reads the project files in data/ and puts
// into each panel:
//   above its button   one large number with a few words that say what it means
//                      one small line that says what was tested, and with which model
//                      two thin bars, so the eye can compare the sizes (the number stands beside each bar)
//   under its button   "102 of 102: source and limits": what the number does not show,
//                      how other models did, what it cost, who measured it and when, the
//                      version of the code and the data file
//
// Nothing here is typed in by hand except the words in WORDS. Every number, date and model
// name is read from data/.
//
// Task 007 (two fresh readers) changed four things here:
// - The line that the failures were made with scripted models was inside the closed line
//   "Where this comes from". It is on the panel now, beside the number.
// - The second panel names its model, and says how the runs spread over the pages.
// - A word a new reader may not know can be pressed for its one line (terms.js): "caught",
//   "scripts", "tips", the model's name, and "the catch table", "Ollama" and the task numbers in
//   the line that opens. In WORDS such a word is marked [[id|the words]].
// - The two lines "Where this comes from" had the same words, and opening one pushed the
//   buttons down. Each now names its own number and sits under the button, so nothing above
//   it moves. Its rows have plain names ("tests run on", "code version") in place of "date",
//   "task" and "note".
//
// Two more readers (task 007, step 5) changed the words again:
// - They took 102 of 102 for the score of an AI. The panel now says that I made the
//   failures, that my code caught them, and that scripts and no AI played the model.
// - They found the limits, the real models' results and the cost too deep or not at all. The line
//   that opens says in its name that it holds the limits, and those rows come first in it.
// - They could not tell which file names open. The ones that do not say that the code is private.
//
// Front-end ideas used here, in plain words:
// - `Promise.all([...])` starts several loads at once and waits for all of them. It is the
//   same idea as `asyncio.gather` in Python.
// - `document.querySelector('[data-project="harness"]')` finds the element that carries that
//   attribute in the HTML. It is how the script knows which panel is which.
// - The pieces (the large number, a bar, the line that opens) are the page kit's: pages.css
//   styles them. Only the layout of this page is in projects-page.css.
// - <details> with a <summary> is the browser's own "press to open" pair. It needs no script.

import { count, dataUrl, dollars, el, getJson, markReady, showProblem } from "./dom.js";
import { meter } from "./page.js";
import { term, withTerms } from "./terms.js";

const WORDS = {
  // ---- agent-ops-harness
  caughtMeaning: "failures I made on purpose, [[caught]] by my code",
  allScripted: (models) => `models: ${count(models)} different [[scripted-model|scripts]], no AI`,
  caught: "caught",
  falseAlarms: "false alarms",
  failures: "failures",
  normalCases: "normal cases",
  // ---- spec-rl
  passedMeaning: "runs passed with [[tips]] on its last draft of each page",
  // An open model's name holds its size ("35B-A3B"). The word's one line says how to read it.
  tested: (model, pages, each) => `[[open-model-name|${model.name}]]: ${each ? `${count(each)} runs on each of ` : ""}${count(pages)} real pages`,
  withoutTips: "without tips",
  withTips: "with tips",
  runs: "runs",
  // ---- The line that opens under each button, and the names of its rows.
  where: (number) => `${number}: source and limits`,
  measuredBy: "measured by",
  catchTable: "the catch table",
  // The two project repos are private, so a file or a commit of theirs is named and not linked.
  inTheProject: (file) => `, ${file} in the project's private code`,
  testsRunOn: "tests run on",
  scripts: "scripts",
  // The catch table ran on scripted models. The panel says so, and this row says why, and what each script plays.
  scripted: (behaviours) => `These runs used scripted models, which fail on cue. Each script plays one behaviour: ${behaviours.join(", ")}.`,
  realModels: "real models",
  realModelsLink: "The same kind of cases, run with real models",
  casesRight: (scores) => `. Cases right: ${scores.join(", ")}.`,
  score: (name, right, of) => `${name} ${count(right)} of ${count(of)}`,
  cost: "cost",
  scriptsCost: (cost) => `${cost} for these runs: a script costs nothing.`,
  realRunCost: (name, cost) => ` A run with ${name} cost ${cost}.`,
  notShown: "not shown",
  harnessLimits: "What this number does not show: the known limits",
  otherPages: "Whether tips help on a page they were not written for. ",
  specRlLimits: "What else this number does not show: the limits",
  compared: "compared",
  // Like with like: every model here ran with no tips and no rules. The local model's score with my rules is a line of its own.
  examScores: (pages, scores) => `On another test, ${count(pages)} real pages, with no tips and no rules: ${scores.join(", ")}.`,
  withRules: (score, rules) => ` With my rules (${rules}): ${score}.`,
  result: "result",
  tipsBy: "tips by",
  tipsWritten: (writer) => `${writer.name}, on ${writer.runs_on}. They name the last draft's mistakes on the same page, and go into the model's prompt.`,
  runsOn: "runs on",
  runsWhere: (where) => where.replace("Ollama", "[[ollama|Ollama]]"),
  paid: (spend) => `${dollars(spend.total_usd)} paid in all: ${dollars(spend.model_runs_usd)} for model runs, ${dollars(spend.tips_usd)} for the tips.`,
  measuredIn: "measured in",
  ofTheBuild: " of the project's build",
  lastRun: "last run",
  signTest: "sign test",
  pairs: (onlyTips, onlyWithout, p) => `Runs are paired on the same page, one with tips and one without: in ${count(onlyTips)} pairs only the run with tips passed, in ${count(onlyWithout)} only the run without. p\u00a0=\u00a0${p}`,
  codeVersion: "code version",
  commit: (hash) => `commit ${hash} of the project's private code`,
  rawData: "raw data",
  under: (key) => `, under "${key}"`,
};

// Where the rows of "... source and limits" lead, from this page's folder (projects/).
const PLACES = {
  realModels: "agent-ops-harness/failures/#models",
  harnessLimits: "agent-ops-harness/system/#known-limits",
  specRlLimits: "spec-rl/#limits",
};

async function draw() {
  const [harness, catchTable, realModels, specRl, specRlModels] = await Promise.all([
    getJson("harness/project.json"),
    getJson("harness/catch_table.json"),
    getJson("harness/models.json"),
    getJson("spec-rl/project.json"),
    getJson("spec-rl/models.json"),
  ]);
  fill("harness", theFailures(harness, catchTable, realModels));
  fill("spec-rl", theTips(specRl, specRlModels));
}

// ---- The two numbers. Each gives back what its panel shows:
//   value, of   the large number, and a smaller "of 102" beside it
//   meaning     what the number means, in a few words (with marked words)
//   who         what was tested, and with which model, as one small line (with marked words), or nothing
//   bars        two rows of { label, part, whole, unit, quiet }. A quiet bar is the fainter of the two
//   from        the rows of "... source and limits": a name, then what stands beside it

// A link to a place inside this site. It opens in the same tab.
const link = (to, words) => el("a", { href: to, text: words });

// The row that names the data file: a link to the file, and the key the numbers are under.
const rawData = (file, key) => [WORDS.rawData, link(dataUrl(file), `data/${file}`), WORDS.under(key)];

// A model's name without who serves it: "ollama:gpt-oss:120b" is "gpt-oss:120b".
const shortName = (name) => name.slice(name.indexOf(":") + 1);

// How many cases each real model got right, over the two kinds of case in harness/models.json:
// a spec to write, and a changed page to repair. The file writes a score as "7 of 8".
function realScores(realModels) {
  const rows = realModels.results.filter((row) => ["Spec writing: cases right", "Heal loop: outcomes right"].includes(row.measure));
  return realModels.models.map((name) => {
    const scores = rows.map((row) => row.values[name].split(" of ").map(Number));
    return WORDS.score(shortName(name), scores.reduce((sum, [right]) => sum + right, 0), scores.reduce((sum, [, of]) => sum + of, 0));
  });
}

// What one run cost, for each real model that was paid for. A model on my own machine has the word "local" there.
function realCosts(realModels) {
  const perRun = realModels.results.find((row) => row.measure === "Cost: per run")?.values ?? {};
  return Object.entries(perRun).filter(([, cost]) => cost.startsWith("$")).map(([name, cost]) => WORDS.realRunCost(shortName(name), cost));
}

// agent-ops-harness: the failures I made on purpose, and how many the system caught.
function theFailures(harness, catchTable, realModels) {
  const { failures_made_on_purpose: made, failures_caught: caught, normal_cases: normal, false_alarms: alarms } = harness.counts;
  const from = harness.sources.catch_table;
  // A scripted model's name starts with "fake:". The catch table lists the models it ran with.
  const scripted = catchTable.models.length > 0 && catchTable.models.every((name) => name.startsWith("fake:"));
  return {
    value: count(caught),
    of: `of ${count(made)}`,
    meaning: WORDS.caughtMeaning,
    who: scripted ? WORDS.allScripted(catchTable.models.length) : null,
    bars: [
      { label: WORDS.caught, part: caught, whole: made, unit: WORDS.failures },
      { label: WORDS.falseAlarms, part: alarms, whole: normal, unit: WORDS.normalCases },
    ],
    from: [
      [WORDS.notShown, link(PLACES.harnessLimits, WORDS.harnessLimits)],
      [WORDS.realModels, link(PLACES.realModels, WORDS.realModelsLink), WORDS.casesRight(realScores(realModels))],
      // "fake:broken_spec" is the script that plays "broken spec".
      scripted ? [WORDS.scripts, WORDS.scripted(catchTable.models.map((name) => shortName(name).replaceAll("_", " ")))] : null,
      scripted ? [WORDS.cost, WORDS.scriptsCost(`$${catchTable.totals.cost_usd}`), realCosts(realModels)] : null,
      [WORDS.measuredBy, term("catch-table", WORDS.catchTable), WORDS.inTheProject(from.file)],
      [WORDS.testsRunOn, from.date],
      [WORDS.codeVersion, WORDS.commit(from.commit)],
      rawData("harness/project.json", "counts"),
    ],
  };
}

// spec-rl: runs passed without tips and with tips, on the same real pages.
function theTips(specRl, specRlModels) {
  const result = specRl.headline;
  // The project file says what each model was for. The local model is the one under test,
  // and one of the other two wrote the tips.
  const local = specRl.models.find((model) => model.role.includes("local model"));
  const writer = specRl.models.find((model) => model.role.includes("writer of the tips"));
  // Every page was run the same number of times. If that ever stops being a whole number, the line leaves it out.
  const each = result.c_runs / result.pages;
  // Each model's score on the real pages kept for the final test. It is another test than the
  // tips', so the row says so. A row of that file says which rules the run had, in its "rules"
  // field. The three models are compared with no rules ("none"), so like stands next to like.
  const examRows = (model) => specRlModels.real_exam.filter((row) => row.model.startsWith(model.name));
  const scoreOf = (row) => WORDS.score(row.model.replace(" (the student)", ""), row.passed, row.runs);
  const scores = specRl.models
    .map((model) => examRows(model).find((row) => row.rules === "none"))
    .filter(Boolean)
    .map(scoreOf);
  // The local model also ran with my rules. The row whose rules are named the final ones is shown
  // as a line of its own, with the rules' name from the data.
  const ruled = local ? examRows(local).find((row) => row.rules.includes("final")) : null;
  return {
    value: count(result.c_passed),
    of: `of ${count(result.c_runs)}`,
    meaning: WORDS.passedMeaning,
    who: local ? WORDS.tested(local, result.pages, Number.isInteger(each) ? each : null) : null,
    bars: [
      { label: WORDS.withoutTips, part: result.a_passed, whole: result.a_runs, unit: WORDS.runs, quiet: true },
      { label: WORDS.withTips, part: result.c_passed, whole: result.c_runs, unit: WORDS.runs },
    ],
    from: [
      [WORDS.notShown, WORDS.otherPages, link(PLACES.specRlLimits, WORDS.specRlLimits)],
      [WORDS.compared, WORDS.examScores(specRl.page_sets.real.exam_pages, scores), ruled ? WORDS.withRules(scoreOf(ruled), ruled.rules) : null],
      [WORDS.result, result.text],
      writer ? [WORDS.tipsBy, WORDS.tipsWritten(writer)] : null,
      local ? [WORDS.runsOn, withTerms(WORDS.runsWhere(local.runs_on))] : null,
      [WORDS.cost, WORDS.paid(specRl.paid_spend)],
      [WORDS.measuredIn, term("task", result.task), WORDS.ofTheBuild],
      [WORDS.lastRun, specRl.date],
      [WORDS.signTest, WORDS.pairs(result.c_only, result.a_only, result.sign_test_p)],
      [WORDS.codeVersion, WORDS.commit(specRl.commit)],
      rawData("spec-rl/project.json", "headline"),
    ],
  };
}

// ---- Drawing.

// The line that opens: the kit's .source with a .kv list in it, as page.js's source() builds
// it. This page writes its own rows, so each has a plain name. `rows` is a list of
// [name, ...what stands beside it]. A row that is null is left out.
function whereFrom(label, rows) {
  const list = rows.filter(Boolean).map(([name, ...value]) => [el("dt", { text: name }), el("dd", {}, value)]);
  return el("details", { class: "source" }, el("summary", { text: label }), el("dl", { class: "kv" }, list));
}

// Put one project's number into its panel: the number and its bars above the button, and
// where it comes from under the button.
function fill(project, fact) {
  const button = document.querySelector(`[data-project="${project}"] .project-open`);
  button.before(
    el(
      "p",
      { class: "stat big" },
      el("strong", {}, fact.value, el("small", { text: ` ${fact.of}` })),
      el("span", {}, withTerms(fact.meaning)),
      fact.who ? el("span", { class: "project-who" }, withTerms(fact.who)) : null,
    ),
    el(
      "div",
      { class: "pair" },
      fact.bars.map((row) => [
        el("span", { class: "pair-label", text: row.label }),
        meter(row.part / row.whole, row.quiet ? "quiet" : ""),
        el("span", { class: "pair-value", text: `${count(row.part)} of ${count(row.whole)} ${row.unit}` }),
      ]),
    ),
  );
  button.after(whereFrom(WORDS.where(`${fact.value} ${fact.of}`), fact.from));
}

draw().then(markReady, showProblem);
