// The data page of spec-rl (projects/spec-rl/data/): everything I measured, as a menu.
// The project's page is one folder up (spec-rl-first.js): four short screens, each with a link
// to one door of this page.
//
// With no "#" in the address the page shows only the doors: a name, one line, and how much is
// inside. A door opens its own part of the data, alone, with a way back to the doors. Each
// door has an address: data/#notes, data/#pages, and so on (see DOORS below). The doors are in
// the order a first reader should take them: the first one says what the project is, and every
// opened door ends with a button to the next.
//
// This file draws the menu, the frame of an opened door, and five of the doors:
//   #question   the question        from data/spec-rl/project.json and models.json
//   #limits     what I learned      from data/spec-rl/lessons.json and limits.json
//   #tried      what I tried        from data/spec-rl/story.json and rules.json
//   #models     the models          from data/spec-rl/models.json
//   #tables     the tables          every table of the page, each opened in a sheet
// The other three (#notes, #pages, #fresh) are drawn by spec-rl-notes.js. This file writes
// their name and their one line, then hands that file the door's empty body.
//
// Every number on the page is read from the data files. Nothing is typed in here but words.
// A sum or a difference (for example "+13 runs") is worked out here from two numbers of the data.
//
// The words: a word a first reader does not know ("answer key", "practice pages") can be
// pressed and shows its one line from terms.js. A sentence written here marks such a word as
// [[id|the words]]. A sentence of the data goes through marked() of spec-rl-notes.js, which
// finds the words itself. A word is never put inside a link, a button or a row that opens.
//
// Front-end ideas used here, in plain words:
// - `Promise.all([...])` starts several loads at once and waits until all of them are there.
// - An address can end in "#tried". A link to "#tried" changes only that part: the browser
//   keeps the page and tells it with a "hashchange" event. So a door is a plain link, and the
//   back button leads back to the doors.
// - `history.pushState(null, "", address)` changes the address without loading anything.
// - `hidden` on an element takes it off the page and out of the keyboard's way. Every door is
//   drawn once, at the start, and only one is not hidden.
// - <details> with a <summary> is the browser's own "press to open" pair. It needs no script.

import { count, el, getJson, markReady, showProblem } from "./dom.js";
import { icon } from "./icons.js";
import { disclosure, light, meter, pair, source, stat, tag } from "./page.js";
import { openSheet } from "./sheet.js";
import { drawFresh, drawPages, drawScore, marked, money, notesTables, plainModel, statWith } from "./spec-rl-notes.js";
import { limitFacts } from "./spec-rl-screens.js";
import { plainTerms, term, withTerms } from "./terms.js";

const main = document.querySelector("main.spec-rl-page");

// Links out of this page. It is in projects/spec-rl/data/, so the other project is two folders up.
const FIRST_SCREEN = "../";
const HARNESS = "../../agent-ops-harness/";

// ---- Small helpers ----

// How a result is written everywhere on this page: "23 of 40".
const ofRuns = (one) => `${count(one.passed)} of ${count(one.runs)}`;
const share = (one) => one.passed / (one.runs || 1);

// The kit's outlined box, with an h4 as its title.
function box({ iconName, title, hue = "", raised = false, body = null }) {
  const head = el("header", { class: "panel-head" }, iconName ? icon(iconName) : null, el("h4", { text: title }));
  return el("div", { class: `panel ${hue} ${raised ? "raised" : ""}`.replace(/\s+/g, " ").trim() }, head, body);
}

// A small chart of bars, built from the kit's .pair and .meter. Each row is { share, value,
// caption, kind, word }: the share from 0 to 1, the count as text, and a caption (text or elements).
// With a `word` ("before", "after") the word stands in front of the bar and the caption under it.
// Without one the caption stands above the bar, as the row's name.
function bars(rows) {
  const worded = rows.some((row) => row.word);
  const caption = (row) => (row.caption ? el("span", { class: "pass-bars-caption" }, row.caption) : null);
  return el(
    "div",
    { class: worded ? "pair pass-bars" : "pair pass-bars plain" },
    rows.map((row) => [
      worded ? el("span", { class: "pair-label", text: row.word }) : caption(row),
      meter(row.share, row.kind),
      el("span", { class: "pair-value", text: row.value }),
      worded ? caption(row) : null,
    ]),
  );
}

// "rules-v4, the four generated-page rules" is a code name and a plain name. The chart shows the
// plain name. The code name is in the exact table under the chart. "none" is written "no rules".
function rulesName(rules) {
  const [code, ...rest] = String(rules).split(", ");
  return el("span", { text: rest.length ? rest.join(", ") : code === "none" ? "no rules" : code });
}

// The distinct values of a list, in the order they first appear.
const distinct = (values) => [...new Set(values.filter(Boolean))];

// ---- The question: the short answer, the job, the models, the pages, the cost ----

// The short answer: the one raised box. A few words, the big number, the two bars.
function shortAnswer(project) {
  const result = project.headline;
  return el(
    "div",
    { class: "panel raised short-answer" },
    el("p", { class: "eyebrow", text: "The short answer" }),
    el("p", { class: "short-answer-words", text: "Not as well on its own. Much better with short tips." }),
    // Which pages: the project has many more real pages than the result counts. The words say
    // how many of how many, and that they are the ones the draft got wrong.
    statWith({
      big: true,
      value: `${count(result.a_passed)} \u2192 ${count(result.c_passed)}`,
      meaning: [`of ${count(result.c_runs)} runs passed, on `, term("tips-pages", `${count(result.pages)} of the ${count(project.page_sets.real.pages)} real pages`), " where its draft had mistakes, each with one edit I made"],
    }),
    pair({
      before: { share: result.a_passed / result.a_runs, value: `${count(result.a_passed)} of ${count(result.a_runs)}`, label: "without tips" },
      after: { share: result.c_passed / result.c_runs, value: `${count(result.c_passed)} of ${count(result.c_runs)}`, label: "with tips" },
    }),
    source({
      file: "spec-rl/project.json",
      task: result.task,
      date: project.date,
      note: `${result.text} Pairs where only the run with tips passed: ${count(result.c_only)}. Pairs where only the run without tips passed: ${count(result.a_only)}. Sign test p = ${result.sign_test_p}.`,
    }),
  );
}

function drawQuestion(body, { project, models, fresh }, ways) {
  // The job as one small picture: four boxes in a row, with an arrow between them (drawn by the stylesheet).
  const job = el(
    "ol",
    { class: "job", "aria-label": "The job, in four steps" },
    el("li", {}, box({ iconName: "file-text", title: "A docs page", hue: "sea", body: el("p", { text: "One endpoint of an API: one address and one action." }) })),
    el("li", {}, box({ iconName: "bot", title: "A model reads it", body: el("p", { text: "One of the models below." }) })),
    el("li", {}, box({ iconName: "file-code", title: "It writes a spec", body: el("p", { text: "An OpenAPI spec for that one endpoint." }) })),
    el("li", {}, box({ iconName: "list-checks", title: "Code grades it", body: el("p", {}, withTerms("Against an [[answer-key|answer key]], fact by fact.")) })),
  );
  // spec-rl is pinned to one commit of the first project: it runs that project's agent, one saved
  // version of its code, and puts its own rules around it.
  const sameAgent = project.harness_commit ? [" The agent comes from my first project, ", el("a", { href: HARNESS, text: "agent-ops-harness" }), ": one fixed version, plus spec-rl's rules."] : null;
  const passes = [
    el("p", { class: "note-line" }, el("span", {}, withTerms("A run passes only when its spec matches the answer key in every [[fact]], such as a field's type."), sameAgent)),
    project.harness_commit ? source({ file: "spec-rl/project.json", date: project.date, note: `harness_commit ${project.harness_commit}: the agent-ops-harness commit spec-rl is pinned to.` }) : null,
  ];

  // The three models. The local one is the subject, so its box is the raised one. Each shows
  // its own score on the same pages: the real exam pages with no rules, the one row all three have.
  // A word of a role can be pressed in the first box that has it ("endpoint" and "OpenAPI spec"
  // are pressed in the headline's line, so the four boxes above leave them plain).
  const exam = EXAMS.find((one) => one.key === "real_exam");
  const plainRow = (model) => models[exam.key].find((row) => row.model.startsWith(model.name) && row.rules === "none");
  const met = new Set();
  const cards = el(
    "div",
    { class: "card-grid model-cards" },
    project.models.map((model) => {
      const subject = model === subjectOf(project);
      const row = plainRow(model);
      return box({
        iconName: subject ? "cpu" : "server",
        title: model.name,
        raised: subject,
        body: [
          el("p", {}, roleWords(model.role, met)),
          el("dl", { class: "kv" }, el("dt", { text: "runs on" }), el("dd", {}, marked(model.runs_on, met, ["ollama", "hosted-model"]))),
          row ? bars([{ share: share(row), value: ofRuns(row), kind: subject ? "" : "quiet", caption: `runs passed on the ${count(project.page_sets.real.exam_pages)} real test pages, with no rules` }]) : null,
        ],
      });
    }),
  );
  const scores = el("div", { class: "more-way" }, el("a", { href: "#models", text: `Every score of the three: ${ways.name("models")}` }), source({ file: "spec-rl/models.json", task: distinct(project.models.map((model) => plainRow(model)?.task)).join(", "), note: `The table "${exam.key}", the rows with no rules.` }));

  // The two sets of pages, and what all of it cost.
  const { generated, real } = project.page_sets;
  const spend = project.paid_spend;
  const figures = el(
    "div",
    { class: "stat-row" },
    statWith({
      value: count(generated.pages),
      meaning: [term("generated-pages", "generated pages"), `: ${generated.what}`],
      source: { file: "spec-rl/project.json", task: generated.task, note: `${count(generated.families)} families of pages.` },
    }),
    statWith(
      {
        value: count(real.pages),
        meaning: [`real pages from ${count(real.vendors)} companies: my `, term("snapshot", "saved copies"), " of their public docs pages, used only to test"],
        source: {
          file: "spec-rl/project.json",
          task: real.task,
          note: `${real.what}. ${count(real.exam_pages)} exam pages from ${count(real.exam_vendors)} vendors, and ${count(real.practice_pages)} practice pages from ${count(real.practice_vendors)} vendors.`,
        },
      },
      el("a", { href: "#pages", text: `The ${count(project.headline.pages)} of the result, by vendor` }),
    ),
    statWith({
      value: money(spend.total_usd),
      meaning: ["all I paid for the hosted models in ", term("task", spend.task), `, plus ${money(fresh.paid_usd)} for the later fresh runs. The local model runs on my laptop.`],
      source: { file: "spec-rl/project.json", task: spend.task, date: project.date, note: `${money(spend.model_runs_usd)} for model runs and ${money(spend.tips_usd)} for writing the tips. The fresh runs are ${fresh.task}, in spec-rl/fresh_runs.json.` },
    }),
  );

  // The honest framing, in the project's own words, then the answer, then the set-up.
  body.append(el("p", { class: "lead" }, marked(project.summary[1], new Set(), ["training-round", "model-rules", "notes"])), shortAnswer(project), job, ...passes.filter(Boolean), cards, scores, figures);
}

// What a model is here, from its role in the data. "the student: the local model under test" is
// said without the first two words, and "baseline" as what it means. Both words can be pressed.
function roleWords(role, met) {
  const [word, ...rest] = role.split(/(?<=^baseline)/);
  if (word === "baseline") return [met.has("baseline") ? "for comparison" : (met.add("baseline"), term("baseline", "for comparison")), marked(rest.join(""), met, ["tips", "task"])];
  return marked(role.replace(/^the student: /, ""), met, ["local-model"]);
}

// The model under test: the one whose role says "student". If none says so, the first one.
const subjectOf = (project) => project.models.find((model) => /student|under test/i.test(model.role)) ?? project.models[0];

// ---- What I tried, in order ----

// How `worked` in story.json is shown: which light, and which word.
const WORKED = {
  yes: ["done", "worked"],
  no: ["failed", "did not work"],
  unclear: ["stopped", "unclear"],
  "n/a": ["quiet", "the starting point"],
};

// The two steps about rules get the rule experiments of rules.json: the ones run on that kind of page.
const RULES_OF_STEP = { "rules-generated": "generated", "rules-real": "real" };

// A difference in passed runs, with its sign: "+13", "\u22123" (a real minus sign), "0".
const signed = (change) => (change > 0 ? `+${count(change)}` : change < 0 ? `\u2212${count(-change)}` : "0");

// A step whose question is answered in another door leads there: the door's id, and the words.
const WAY_OF_STEP = { "notes-with-tips": ["notes", "The pairs and the sign test"], "real-pages-key-audit": ["models", "Every model, with the audited keys"] };

function drawTried(body, { story, rules, limits }) {
  const steps = story.steps;
  // The limit that says how large the noise is, in the data's own words. It is shown in the
  // step whose verdict is "inside the noise", where a reader asks how large that is.
  const noise = limits.limits.find((one) => /batches/.test(one.detail));
  const cards = steps.map((step, index) => {
    const [state, word] = WORKED[step.worked] ?? ["quiet", String(step.worked)];
    const { before, after } = step;
    const row = (one, kind = "") => ({ share: share(one), value: ofRuns(one), kind, caption: `${one.label} (${one.task})` });

    // The bars: before and after, as the kit's pair. The first step has no "before".
    const chart = before ? pair({ before: row(before), after: row(after) }) : bars([{ ...row(after), word: "start", caption: null }]);

    // The one large number of the row: how many more (or fewer) runs passed. The first step
    // shows where things started. Two counts of different size are not subtracted.
    const figure = !before
      ? stat({ value: count(after.passed), meaning: `of ${count(after.runs)} passed` })
      : before.runs === after.runs
        ? stat({ value: signed(after.passed - before.passed), meaning: "runs passed" })
        : el("span", {});

    // Behind the click: the two or three sentences, what each bar measured, the other numbers
    // of the step, the source, and (for the two steps about rules) the rules one by one.
    const measured = el(
      "dl",
      { class: "kv" },
      [before ? ["before", before] : null, [before ? "after" : "start", after]].filter(Boolean).map(([name, one]) => [el("dt", { text: name }), el("dd", { text: `${one.label}: ${ofRuns(one)} runs passed (${one.task})` })]),
    );
    const also = step.also?.length ? [el("p", { class: "eyebrow", text: "Also measured" }), bars(step.also.map((one) => row(one, "quiet")))] : null;
    const kind = RULES_OF_STEP[step.id];
    const way = WAY_OF_STEP[step.id];
    const detail = [
      el("p", { class: "tried-text" }, marked(step.text.join(" "))),
      measured,
      also,
      noise && /noise/.test(step.verdict) ? el("p", { class: "limit" }, el("strong", { text: "Limit" }), marked(`${noise.text} ${noise.detail}`, new Set(), ["repeat", "batch"])) : null,
      way ? el("p", { class: "more-way" }, el("a", { href: `#${way[0]}`, text: way[1] })) : null,
      kind ? rulesDisclosure(rules.experiments.filter((one) => one.pages.startsWith(kind))) : null,
      source({ file: "spec-rl/story.json", task: step.task, note: `The step "${step.id}".` }),
    ];

    // The row is the kit's .disclosure: a <details> whose <summary> is the whole row.
    return el(
      "li",
      {},
      el(
        "details",
        { class: "disclosure tried-card", "data-worked": step.worked, "data-step": step.id },
        el(
          "summary",
          {},
          el("span", { class: "tried-state" }, el("span", { class: "tried-order", text: `${index + 1} of ${steps.length}` }), light(state, word)),
          el("h4", { text: step.title }),
          el("span", { class: "tried-verdict", text: step.verdict }),
          el("span", { class: "tried-bars" }, chart),
          el("span", { class: "tried-figure" }, figure),
        ),
        el("div", { class: "disclosure-body" }, detail),
      ),
    );
  });
  body.append(el("ol", { class: "tried-list" }, cards));
}

// Open one step of this door and go to it: another door's link can lead to the step that answers it.
function openStep(id) {
  const step = main.querySelector(`.tried-card[data-step="${id}"]`);
  if (!step) return;
  step.open = true;
  step.scrollIntoView({ block: "start" });
  step.querySelector("summary").focus({ preventScroll: true });
}

// The rule experiments run on one kind of page ("generated" or "real"), as a table with where
// it comes from. Each rule was tried on its own and kept or dropped. A rule set ("real-v3") is the
// rules of the "before" bar with this one rule more, so the set's name stands first under each rule.
function rulesTable(experiments) {
  const cell = (label, attributes, ...children) => el("td", { "data-label": label, ...attributes }, children);
  const rows = experiments.map((one) =>
    el(
      "tr",
      {},
      el("th", { scope: "row" }, el("span", { text: one.summary }), el("span", { class: "rule-names", text: `${one.rule_set}: the rules of the "before" bar, plus this one` }), el("span", { class: "rule-names", text: `aims at: ${one.targets}` }), el("span", { class: "rule-names", text: `${one.rule} \u00b7 ${one.kind} \u00b7 ${one.task}` })),
      cell(
        "Passed, before and after",
        {},
        pair({
          before: { share: one.before_passed / one.before_runs, value: `${count(one.before_passed)} of ${count(one.before_runs)}` },
          after: { share: one.after_passed / one.after_runs, value: `${count(one.after_passed)} of ${count(one.after_runs)}` },
        }),
      ),
      cell("Kept?", {}, light(one.kept ? "done" : "stopped", one.kept ? "kept" : "dropped")),
      cell("Why", { class: "plain" }, one.why),
    ),
  );
  const table = el(
    "table",
    { class: "table stack rules-table" },
    el("thead", {}, el("tr", {}, ["Rule", "Passed, before and after", "Kept?", "Why"].map((name) => el("th", { scope: "col", text: name })))),
    el("tbody", {}, rows),
  );
  return [
    table,
    source({
      file: "spec-rl/rules.json",
      task: distinct(experiments.map((one) => one.task)).join(", "),
      note: `Ran on: ${distinct(experiments.map((one) => one.pages)).join(" / ")}.`,
    }),
  ];
}

// "11 rules: 5 kept, 6 dropped", counted.
function keptWords(experiments) {
  const kept = experiments.filter((one) => one.kept).length;
  return `${count(kept)} kept, ${count(experiments.length - kept)} dropped`;
}

// The rules behind one step: a line over the table. It is open from the start, so the list is
// there as soon as the step is opened. It can be closed.
function rulesDisclosure(experiments) {
  const list = disclosure(`The ${count(experiments.length)} rules I tried here: ${keptWords(experiments)}`, rulesTable(experiments));
  list.open = true;
  return list;
}

// ---- The models, side by side ----

// `line` marks the words that can be pressed. A sheet shows it as plain text.
const EXAMS = [
  { key: "generated_exam", title: "On generated pages", line: "Docs pages of [[generated-pages|made-up APIs]], kept aside for the test." },
  { key: "real_exam", title: "On real pages", line: "Saved copies of real companies' docs pages, [[exam-pages|kept aside]] for the test." },
];

// A row that was not run again, only graded again with the audited keys.
const rescored = (row) => /rescored/i.test(row.graded);

function drawModels(body, { project, models }, ways) {
  const subject = subjectOf(project).name;

  // One chart for each exam: the rows grouped by model, one bar for each rule set.
  // The data names the local model "(the student)". Here it is "(the local model)", as everywhere
  // on the site, and that word can be pressed in the first name.
  const metInNames = new Set();
  const charts = EXAMS.map((exam) => {
    const rows = models[exam.key];
    const groups = distinct(rows.map((row) => row.model)).map((model) =>
      el(
        "div",
        { class: "model-group" },
        el("h5", {}, marked(plainModel(model), metInNames, ["local-model"])),
        bars(
          rows
            .filter((row) => row.model === model)
            .map((row) => ({
              share: share(row),
              value: ofRuns(row),
              // The local model's bars are the bright ones: it is the subject.
              kind: model.startsWith(subject) ? "" : "quiet",
              caption: [rulesName(row.rules), rescored(row) ? [" ", tag("graded again")] : null],
            })),
        ),
      ),
    );
    return box({
      iconName: exam.key === "real_exam" ? "globe" : "file-text",
      title: exam.title,
      body: [el("p", { class: "quiet" }, withTerms(exam.line)), groups, source({ file: "spec-rl/models.json", task: distinct(rows.map((row) => row.task)).join(", "), note: `The table "${exam.key}". Each bar is passed runs of all runs.` })],
    });
  });

  // What "graded again" (the data's "rescored") means, when any row has it. The link opens the step
  // about the audit, with every model's score before and after it.
  const audit = el("a", { href: "#tried" }, "every model's score before and after");
  audit.addEventListener("click", (event) => {
    event.preventDefault();
    ways.open("tried");
    openStep("real-pages-key-audit");
  });
  const anyRescored = EXAMS.some((exam) => models[exam.key].some(rescored));
  const graded = anyRescored
    ? el("p", { class: "note-line" }, el("span", {}, withTerms("The first [[answer-key|answer keys]] had errors, so I [[key-audit|audited]] them. A row marked "), tag("graded again"), " is an earlier run, graded with the corrected keys: see ", audit, "."))
    : null;

  // The exact numbers, as two tables, behind a click.
  const exact = disclosure(`The exact numbers: ${count(EXAMS.length)} tables, ${count(sum(EXAMS.map((exam) => models[exam.key].length)))} rows`, [
    el("p", { class: "quiet" }, withTerms(MEAN_F1)),
    EXAMS.map((exam) => [el("h4", { text: exam.title }), examTable(models[exam.key])]),
    source({ file: "spec-rl/models.json", note: models.row_fields }),
  ]);

  body.append(el("div", { class: "exam-grid" }, charts), graded, exact);
}

// It marks F1 as a word to press. A sheet shows it as plain text.
const MEAN_F1 = "Mean [[f1|F1]] says how close the specs were to the key on average, over the graded facts. A run with one fact wrong still fails.";

// The exact numbers of one exam, as a table: one row per model and rule set.
function examTable(rows) {
  const columns = ["Model", "Rules", "Graded", "Passed", "Runs", "Mean F1", "Task"];
  return el(
    "table",
    { class: "table stack" },
    el("thead", {}, el("tr", {}, columns.map((name) => el("th", { scope: "col", class: ["Passed", "Runs", "Mean F1"].includes(name) ? "num" : null, text: name })))),
    el(
      "tbody",
      {},
      rows.map((row) =>
        el(
          "tr",
          {},
          el("th", { scope: "row", text: row.model }),
          el("td", { "data-label": "Rules" }, row.rules === "none" ? "no rules" : row.rules, el("span", { class: "rule-names", text: `batch ${row.batch}` })),
          el("td", { "data-label": "Graded", text: row.graded }),
          el("td", { "data-label": "Passed", class: "num", text: count(row.passed) }),
          el("td", { "data-label": "Runs", class: "num", text: count(row.runs) }),
          el("td", { "data-label": "Mean F1", class: "num", text: Number(row.mean_f1).toFixed(3) }),
          el("td", { "data-label": "Task", class: "keep", text: row.task }),
        ),
      ),
    ),
  );
}

// ---- The limits, and what I learned ----

function drawLimits(body, data) {
  const { limits, lessons } = data;
  // What I learned comes first: one line each. A word of the project can be pressed where the
  // list first uses it, and so can the first task number. The heading names the list as the
  // rest of the site does ("lessons"), and that word can be pressed.
  const metInLessons = new Set();
  const lessonList = el(
    "ol",
    { class: "lessons" },
    lessons.lessons.map((one) => el("li", {}, el("span", {}, marked(one.text, metInLessons), " ", el("span", { class: "tag" }, marked(one.task, metInLessons, ["task"]))))),
  );
  // A limit: its one line, with its words to press, and the detail behind "In detail". The line
  // is not the thing that opens, because a word that can be pressed must not sit inside one.
  // A word can be pressed once in the list: in the first line that uses it. The lines are made
  // before the details, so a word of a line is never used up by a detail that is still closed.
  const metInLimits = new Set();
  const lines = limits.limits.map((one) => marked(one.text, metInLimits));
  const details = limits.limits.map((one) => marked(one.detail, metInLimits));
  const limitList = el(
    "ul",
    { class: "limit-list" },
    limits.limits.map((one, index) =>
      el(
        "li",
        { class: "limit" },
        el("p", { class: "limit-line" }, el("strong", { text: "Limit" }), el("span", {}, lines[index])),
        el("details", { class: "source limit-more" }, el("summary", { text: "In detail" }), el("div", {}, el("p", {}, details[index]), limitFacts(one, data), el("p", {}, tag(one.task)))),
      ),
    ),
  );
  body.append(
    el(
      "div",
      { class: "ends" },
      el("section", {}, el("h4", {}, "What I learned: ", term("spec-rl-lessons", `${count(lessons.lessons.length)} lessons`)), lessonList, source({ file: "spec-rl/lessons.json", note: "Each line names the task that showed it." })),
      el("section", {}, el("h4", { text: "The limits" }), limitList, source({ file: "spec-rl/limits.json", note: "Each limit names its task when it is opened." })),
    ),
  );
}

// ---- The tables: every table of the page, each opened in a sheet ----

// A table of this file, in a sheet. Its styles are this page's, so the sheet's body gets the
// page's root class (a sheet is outside <main>).
function openOwnTable({ opener, name, question, line, body, source: from }) {
  openSheet({ icon: "table", name, question, line, opener, source: from, wide: true, body: el("div", { class: "spec-rl-page in-sheet" }, body) });
}

// Every table: what it is, how many rows it has, and `open(opener)`.
function allTables({ results, models, rules }) {
  const exams = EXAMS.map((exam) => ({
    title: `The models, ${exam.title.toLowerCase()}`,
    line: plainTerms(exam.line),
    rows: models[exam.key].length,
    task: distinct(models[exam.key].map((row) => row.task)).join(", "),
    open: (opener) => openOwnTable({ opener, name: "data/spec-rl/models.json", question: `The models, ${exam.title.toLowerCase()}`, line: plainTerms(MEAN_F1), body: examTable(models[exam.key]), source: `data/spec-rl/models.json, the table "${exam.key}"` }),
  }));
  const ruleSets = Object.values(RULES_OF_STEP).map((kind) => {
    const experiments = rules.experiments.filter((one) => one.pages.startsWith(kind));
    return {
      title: `The rules I tried on ${kind} pages`,
      line: `Each rule on its own: ${keptWords(experiments)}.`,
      rows: experiments.length,
      task: distinct(experiments.map((one) => one.task)).join(", "),
      open: (opener) => openOwnTable({ opener, name: "data/spec-rl/rules.json", question: `The rules I tried on ${kind} pages`, line: `Each rule was tried on its own: ${keptWords(experiments)}.`, body: rulesTable(experiments), source: null }),
    };
  });
  return [...notesTables(results), ...exams, ...ruleSets];
}

function drawTables(body, data) {
  // One row per table. The row is a button: it opens the table.
  const rows = allTables(data).map((table) => {
    const button = el(
      "button",
      { type: "button", class: "table-door", "aria-haspopup": "dialog" },
      icon("table"),
      el("strong", { text: table.title }),
      el("span", { class: "table-door-line", text: table.line }),
      el("span", { class: "table-door-rows", text: `${count(table.rows)} rows \u00b7 ${table.task}` }),
    );
    button.addEventListener("click", () => table.open(button));
    return el("li", {}, button);
  });
  body.append(el("ul", { class: "table-doors" }, rows));
}

// ---- The doors ----

// One entry per door, in the order of the menu: the order a first reader should take them.
//   id       the "#" of its address
//   name     its name, on the door and as the headline when it is open
//   line     one line: what it is. It may mark words to press as [[id|the words]]. The menu
//            shows it as plain text (a door is a link), the opened door with the words to press.
//   inside   how much is inside, counted from the data
//   intro    the one line under the headline when it is open (the door's line when left out)
//   story    the screen of the project's four short screens that leads to this door, for the way back
//   draw     fills the door's body. It gets the door's body, the loaded data, and `ways`.
const sum = (numbers) => numbers.reduce((total, one) => total + one, 0);
// "a, b and c"
const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names.join(""));
const DOORS = [
  {
    id: "question",
    icon: "info",
    name: () => "The question and the set-up",
    line: () => "What spec-rl is, the short answer, the models, the pages and what it cost.",
    inside: ({ project }) => `${count(project.models.length)} models \u00b7 ${count(sum(Object.values(project.page_sets).map((set) => set.pages)))} pages`,
    // The data's own sentence. Its first words of the project can be pressed.
    intro: ({ project }) => marked(project.summary[0], new Set(), ["local-model", "spec", "endpoint"]),
    draw: drawQuestion,
  },
  {
    id: "notes",
    icon: "square-check-big",
    story: "score",
    name: () => "The score, measured",
    line: () => "Each page run both ways: without and [[tips|with tips]]. Could it be chance? And how I got to tips.",
    inside: ({ results }) => `${count(results.all_pages_with_tips.pages)} pages \u00b7 ${count(results.all_pages_with_tips.paired.pairs)} runs each way`,
    draw: drawScore,
  },
  {
    id: "limits",
    icon: "ruler",
    story: "limits",
    name: () => "What I learned, and the limits",
    line: () => "What the work taught me, and what the numbers do not show.",
    inside: ({ limits, lessons }) => `${count(lessons.lessons.length)} lessons \u00b7 ${count(limits.limits.length)} limits`,
    draw: drawLimits,
  },
  {
    id: "tried",
    icon: "route",
    story: "tried",
    name: ({ story }) => `What I tried, in ${count(story.steps.length)} tries`,
    line: () => "[[training-round|Training]], [[model-rules|rules]] around the model, then notes: everything I tried, in order, with a light for whether it worked.",
    inside: ({ story, rules }) => `${count(story.steps.length)} tries \u00b7 ${count(rules.experiments.length)} rules`,
    draw: drawTried,
  },
  {
    id: "pages",
    icon: "file-text",
    story: "score",
    name: ({ pagesFile }) => `The ${count(pagesFile.pages.length)} pages`,
    line: () => "Pick a page: the edit I made, what the [[draft]] got wrong, the tips, and its runs both ways.",
    inside: ({ pagesFile }) => `${count(pagesFile.pages.length)} pages \u00b7 ${count(distinct(pagesFile.pages.map((page) => page.vendor)).length)} companies`,
    draw: drawPages,
  },
  {
    id: "models",
    icon: "columns-2",
    name: () => "The models, side by side",
    line: ({ project }) => `Runs passed by ${listed(project.models.map((model) => model.name))} on the same test pages, with and without my [[model-rules|rules]].`,
    inside: ({ project, models }) => `${count(project.models.length)} models \u00b7 ${count(sum(EXAMS.map((exam) => models[exam.key].length)))} scores`,
    draw: drawModels,
  },
  {
    id: "fresh",
    icon: "list-tree",
    name: ({ pagesFile }) => `Fresh runs: the ${count(pagesFile.pages.length)} pages once more`,
    line: ({ fresh }) => `After the score, every page run once more, ${count(fresh.summary.length)} ways, so that every step could be [[trace|recorded]] and opened.`,
    inside: ({ fresh }) => `${count(fresh.runs.length)} runs \u00b7 not in the score`,
    draw: drawFresh,
  },
  {
    id: "tables",
    icon: "table",
    name: () => "The tables",
    line: () => "Every exact number, as a table.",
    inside: (data) => `${count(allTables(data).length)} tables`,
    draw: drawTables,
  },
];

async function draw() {
  const files = { project: "project", story: "story", models: "models", rules: "rules", limits: "limits", lessons: "lessons", results: "notes_results", pagesFile: "notes_pages", fresh: "fresh_runs" };
  const loaded = await Promise.all(Object.values(files).map((name) => getJson(`spec-rl/${name}.json`)));
  const data = Object.fromEntries(Object.keys(files).map((key, index) => [key, loaded[index]]));
  const nameOf = (id) => DOORS.find((door) => door.id === id).name(data);

  // ---- The menu: what this is, and the doors in the order to take them ----
  const headline = el("h1", { tabindex: "-1", text: `Everything I measured for ${data.project.name}` });
  const doors = DOORS.map((door, index) =>
    el(
      "li",
      {},
      el(
        "a",
        // The first door is the one to start with: it is the raised one, and says so.
        { class: index === 0 ? "panel raised door" : "panel door", href: `#${door.id}` },
        el("span", { class: "door-top" }, index === 0 ? el("span", { class: "door-first", text: "Start here" }) : icon(door.icon), el("span", { class: "door-inside", text: door.inside(data) })),
        el("strong", { text: door.name(data) }),
        el("span", { class: "door-line", text: plainTerms(door.line(data)) }),
        icon("arrow-right"),
      ),
    ),
  );
  const menu = el(
    "div",
    { class: "doors-menu" },
    el("header", { class: "menu-head" }, headline, el("p", { class: "lead", text: `In ${count(DOORS.length)} separate parts. To check the result, open the second and third.` })),
    el("nav", { "aria-label": "The parts of the data" }, el("ul", { class: "doors" }, doors)),
  );

  // ---- The rooms: what a door opens. All are drawn now, and all but one are hidden. ----
  // `ways` is how one door leads to another: by its name, and by opening it.
  const ways = { name: nameOf, open: (id) => goTo(`#${id}`) };
  const backLink = () => {
    const link = el("a", { class: "room-back", href: "./" }, icon("arrow-left"), `All ${count(DOORS.length)} parts of the data`);
    // A plain link to "./" would load the page again. The address is changed here instead.
    link.addEventListener("click", (event) => {
      event.preventDefault();
      goTo(location.pathname + location.search);
    });
    return link;
  };
  // The way back to the project's four short screens. A door that one of them leads to goes
  // back to that screen ("../#score"), the others to the first one.
  const storyLink = (door) => el("a", { class: "room-back", href: door.story ? `${FIRST_SCREEN}#${door.story}` : FIRST_SCREEN }, icon("arrow-left"), `${data.project.name}, the short version`);
  const rooms = DOORS.map((door) => {
    const body = el("div", { class: "room-body" });
    try {
      door.draw(body, data, ways);
    } catch (error) {
      // One door that cannot be drawn says so in a plain line. The others stand.
      console.error(error);
      body.replaceChildren(el("p", { class: "problem", role: "alert", text: `This part could not be drawn. ${error.message}` }));
    }
    const title = el("h1", { tabindex: "-1", text: door.name(data) });
    const lead = el("p", { class: "lead" }, door.intro?.(data) ?? withTerms(door.line(data)));
    const room = el("section", { class: "room", "data-door": door.id, hidden: true }, el("p", { class: "room-backs" }, storyLink(door), backLink()), el("header", { class: "room-head" }, title, lead), body);
    return { id: door.id, room, title };
  });

  // Under an opened door: the next door, the way back, and the ways out of this page.
  // The words and the address of the next door are set when a door opens (see route below).
  const nextWords = el("span");
  const next = el("a", { class: "button room-next", href: "#" }, nextWords, icon("arrow-right"));
  const way = el(
    "div",
    { class: "room-way", hidden: true },
    el("p", { class: "room-backs" }, next, backLink()),
    // One way out that the footer does not have: the same idea inside the first project.
    el("p", { class: "more-way" }, el("a", { href: `${HARNESS}run/?scenario=5`, text: "See the notes idea inside the system: scenario 5 of agent-ops-harness" })),
  );

  main.append(menu, ...rooms.map((one) => one.room), way);

  // ---- Which one shows: the address says it ----
  let open; // the id of the open door, or null for the menu. Not set before the first look.
  function route({ atStart = false } = {}) {
    const asked = decodeURIComponent(location.hash.slice(1));
    const id = rooms.some((one) => one.id === asked) ? asked : null;
    if (id === open) return;
    open = id;
    main.dataset.door = id ?? "";
    menu.hidden = id !== null;
    way.hidden = id === null;
    for (const one of rooms) one.room.hidden = one.id !== id;
    // The button under a door leads to the door after it. The last door has none.
    const after = DOORS[DOORS.findIndex((door) => door.id === id) + 1];
    next.hidden = id === null || !after;
    if (id !== null && after) {
      next.setAttribute("href", `#${after.id}`);
      nextWords.textContent = `Next: ${after.name(data)}`;
    }
    // What shows now starts at its top, with the keyboard on its headline.
    if (!atStart) {
      window.scrollTo(0, 0);
      (rooms.find((one) => one.id === id)?.title ?? headline).focus({ preventScroll: true });
    }
  }
  // Go to an address of this page ("#pages", or the page with no "#") and show what it names.
  function goTo(address) {
    history.pushState(null, "", address);
    route();
  }
  // The browser says when only the "#" part changed (a door, a link in a door, back, forward).
  window.addEventListener("hashchange", () => route());
  window.addEventListener("popstate", () => route());
  route({ atStart: true });
}

draw().then(markReady, showProblem);
