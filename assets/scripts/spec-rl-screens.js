// The three screens after the example on the spec-rl page (projects/spec-rl/):
//
//   #score    The score        one picture: runs passed without tips and with tips
//   #tried    What I tried     three things, each with its before and after
//   #limits   The limits       every limit of the result, one line each
//
// One idea per screen. Each has one main button and one quiet way to what is behind it on the
// data page (data/).
//
// This file only builds the screens. Since task 010 the page is one chain (spec-rl-chain.js):
// each screen is a short block under the chain, and it opens in place, under the three blocks.
// Before that, spec-rl-first.js showed one screen at a time. `makeScreens(data)` gives back,
// for each screen:
//   headline   eight words or fewer
//   line       one short sentence, or nothing. A word in [[marks]] can be pressed (terms.js)
//   body       what the screen shows
//   foot       the quiet way and the main button
//
// Every number and name comes from data/spec-rl/. Nothing is typed in here but words:
//   notes_results.json   the score: the two rows "all" of all_pages_with_tips, and their pairs
//   notes_pages.json     the 18 pages: their vendors, their kind, which runs passed, their traces
//   story.json           the three things, each with its before and after
//   limits.json          the limits. lessons.json is only counted, for the button's words
//   rules.json           the rules I tried on each kind of page, inside "Rules on real pages"
//   project.json, models.json, fresh_runs.json   a few lines behind the score: the cost,
//                        the hosted models on the exam pages, the same pages run once more
//
// Which three things, and the order of the limits, is my choice. They are named below (THREE,
// ORDER) by words of the data, so a thing that is not in the data is left out, never made up.
//
// Two fresh readers went through these screens and wrote down every question (task 007). The
// answers are here as real values and as words that can be pressed, never as added text:
// - `dataWords(sentence)` takes a sentence of the data ("The student was fine-tuned ...") and
//   makes the words a reader may not know into buttons that show their one line. The sentence
//   itself stays as the data has it.
// - A card says which pages it ran on, so three cards are not read as one scale. The data's names
//   for the page sets ("real exam") are inside the card's record, where they can be pressed.
// - "without tips" and "with tips": one word for the one thing the two rows of the score differ in.
// - The squares of the score are in pairs: one column is one page, run once each way.

import { count, dollars, el, seconds } from "./dom.js";
import { icon } from "./icons.js";
import { disclosure, light, pair, source } from "./page.js";
import { openSheet } from "./sheet.js";
import { term, withTerms } from "./terms.js";
import { openTrace } from "./trace-dialog.js";

// The data page, from projects/spec-rl/. Each "#" opens one door of its menu.
const DATA = "data/";

// The three things of "What I tried", by their id in story.json: training did not help, rules
// helped a little, tips worked. (Rules also ran on generated pages, with a clear gain. That
// step is one of the seven on the data page.)
const THREE = ["training-round", "rules-real", "notes-with-tips"];

// The limits, in the order I show them: the ones that cut deepest into the result first. Each
// is named by a few words of its line in limits.json. A limit that none of these names comes
// after them, so a new limit in the data is never left out.
const ORDER = [/memory per website/i, /approved spec comes from/i, /first failed repeat/i, /practice pages/i, /sample is small/i, /edits we made/i, /keys were audited/i];

// The limits this screen shows before anything is pressed: the few that matter most (task 006).
// The others are one press away, behind "All the limits and lessons".
// At rest a limit is a short name of mine, a few words and not a sentence (task 009: at most two
// sentences on a screen at rest). The data's own sentence is the first line once it is opened.
const MATTER = [
  [/memory per website/i, "Tips for the same page only"],
  [/sample is small/i, "A small sample"],
  [/edits we made/i, "My own page edits"],
];
const shortName = (limit) => MATTER.find(([words]) => words.test(limit.text))?.[1];

// How `worked` in story.json is shown: which light, and which word.
const WORKED = { yes: ["done", "worked"], no: ["failed", "did not work"], unclear: ["stopped", "unclear"] };

// ---- Words of the data that can be pressed ----

// The sentences of story.json, limits.json and the traces are the project's own. Some of their
// words stopped the readers: "the student", "practice pages", "the noise". Each such word is
// listed here with the word of terms.js that explains it. The first one found in a sentence
// becomes a button. The sentence is not rewritten.
const DATA_WORDS = [
  [/\(?\btasks? \d{3}(?:(?: to | and |, )\d{3})*\)?/i, "task"], // with its brackets, so a line cannot end in "("
  [/\blocal open model\b/i, "local-model"],
  [/\bOpenAPI spec\b/, "spec"],
  [/\bstudent\b/i, "student"],
  [/\bfine-tuned\b|\btraining round\b/i, "training-round"],
  [/\bgenerated (?:train |dev and test |test )?pages\b/i, "generated-pages"],
  [/\bpractice pages?\b/i, "practice-pages"],
  [/\breal exam\b|\bexam pages?\b/i, "exam-pages"],
  [/\bnoise\b/i, "noise"],
  [/\bfield list\b/i, "field-list"],
  [/\bapproved spec\b/i, "approved-spec"],
  [/\banswer keys?\b|\bthe key\b|\bKeys\b/, "answer-key"],
  [/\bheal loop\b/i, "repair-routine"],
  [/\bpath prefix\b/i, "path-prefix"],
  [/\brepeats?\b/i, "repeat"],
  [/\brules\b/i, "model-rules"],
  [/\btips\b/i, "tips"],
  [/\bnotes\b/i, "notes"],
  [/\bOllama\b/, "ollama"],
];

// A sentence of the data as pieces: plain text, and a button for the first of each known word.
// `only` is a list of ids of terms.js: with it, only those words are made into buttons.
export function dataWords(sentence, only = null) {
  const text = String(sentence);
  // Where each word is first found, in the order of the sentence. Two that overlap: the first wins.
  const found = DATA_WORDS.filter(([, id]) => !only || only.includes(id))
    .map(([words, id]) => ({ match: words.exec(text), id }))
    .filter((one) => one.match)
    .sort((one, other) => one.match.index - other.match.index);
  const pieces = [];
  let last = 0;
  for (const { match, id } of found) {
    if (match.index < last) continue;
    if (match.index > last) pieces.push(text.slice(last, match.index));
    pieces.push(term(id, match[0]));
    last = match.index + match[0].length;
  }
  if (last < text.length) pieces.push(text.slice(last));
  return pieces;
}

// ---- Small pieces ----

const ofRuns = (one) => `${count(one.passed)} of ${count(one.runs)}`;
const sum = (numbers) => numbers.reduce((total, one) => total + one, 0);

// A difference in passed runs, with its sign: "+12", "\u22123" (a real minus sign), "0".
const signed = (change) => (change > 0 ? `+${count(change)}` : change < 0 ? `\u2212${count(-change)}` : "0");

// The row under a screen: a quiet way to more on the left, the one main button on the right.
const quietLink = (href, words) => el("a", { class: "quiet-button screen-more", href }, words);
const mainButton = (href, words) => el("a", { class: "button", href }, words, icon("arrow-right"));

// A small label over a list, as the step panel has them.
const label = (text) => el("p", { class: "step-panel-label", text });

// A model's name as project.json has it. A run may add words to it ("Qwen3.6-35B-A3B (the
// student)"): the plain name is the one the visitor has met.
const plainName = (project, name) => project.models.find((model) => String(name).startsWith(model.name))?.name ?? name;

// ---- The score ----

// What is behind the score, in a sheet: the same score by kind of page, the runs that did not
// pass with tips, and the doors of the data page that answer what a reader asks here. Each
// door has the question it answers, and one line of real values.
function openBehind(opener, { results, pagesFile, project, models, fresh, limits }) {
  const all = results.all_pages_with_tips;
  const total = (letter) => all.rows.find((row) => row.row.startsWith(`${letter},`) && row.row.endsWith("all"));
  const pages = pagesFile.pages;

  // The same score, for each kind of page ("a changed exam page", "a changed practice page"),
  // counted from the pages' own runs. The kind is the data's own words: "practice page" and
  // "exam page" in it can be pressed.
  const kinds = [...new Set(pages.map((page) => page.group))].map((group) => {
    const of = pages.filter((page) => page.group === group);
    const runs = of.flatMap((page) => page.repeats);
    const passed = (field) => count(runs.filter((run) => run[field]).length);
    return [el("dt", {}, `${count(of.length)} pages, `, dataWords(group, ["practice-pages", "exam-pages"])), el("dd", { text: `${passed("passed_without_notes")} without tips, ${passed("passed_with_tips")} with tips, of ${count(runs.length)} runs` })];
  });
  // Passed or not is all or nothing. The mean F1 of the same runs is the softer score beside it.
  if (total("A") && total("C")) kinds.push([el("dt", {}, "all pages, mean ", term("f1", "F1")), el("dd", { text: `${total("A").mean_f1} without tips, ${total("C").mean_f1} with tips` })]);
  // The data's own limit on the practice pages stands under the kinds: the rules were written on them.
  const practice = limits.limits.find((one) => /practice pages/i.test(one.text));

  // The runs that did not pass with tips, by the page's name. Each one opens its trace.
  const failed = pages.flatMap((page) =>
    page.repeats
      .filter((run) => !run.passed_with_tips)
      .map((run) => {
        const name = `${page.vendor}, ${page.endpoint.name}, run ${count(run.repeat)} of ${count(page.repeats.length)}`;
        const button = el("button", { type: "button", class: "quiet-button behind-run" }, icon("list-tree"), name);
        button.addEventListener("click", () => openTrace(`spec-rl/traces/${run.trace_with_tips}`, { opener, title: `${page.vendor}, ${page.endpoint.name}` }));
        return el("li", {}, button);
      }),
  );

  // The same score by page, not by run: on how many pages tips passed more runs, fewer, or as many.
  const wins = (page, field) => page.repeats.filter((run) => run[field]).length;
  const better = pages.filter((page) => wins(page, "passed_with_tips") > wins(page, "passed_without_notes"));
  const worse = pages.filter((page) => wins(page, "passed_with_tips") < wins(page, "passed_without_notes"));

  // The model under test, as project.json names it.
  const local = project.models.find((model) => /student|under test/i.test(model.role)) ?? project.models[0];

  // The fresh runs of those better pages: how many passed without tips this time, and on how many
  // the gain shows again (did not pass without tips, passed with them).
  const freshRun = (page, tips) => fresh.runs.find((run) => run.page === page.page && run.model.startsWith(local.name) && Boolean(run.notes) === tips);
  const alone = better.filter((page) => freshRun(page, false)?.passed).length;
  const again = better.filter((page) => !freshRun(page, false)?.passed && freshRun(page, true)?.passed).length;

  // My first kind of notes, written by code with no second model: row B of task 014.
  const first = results.task_014;
  const listed = (letter) => first.rows.find((row) => row.row.startsWith(`${letter},`));

  // The hosted models and the local model on the real exam pages, with no rules around them, and
  // the local model there with the rules the score's runs had.
  const exam = project.models.map((model) => ({ model, row: models.real_exam.find((row) => row.model.startsWith(model.name) && row.rules === "none") })).filter((one) => one.row);
  const vendors = [...new Set(pages.map((page) => page.vendor))];
  const spend = project.paid_spend;
  const withRules = models.real_exam.find((row) => row.model.startsWith(local.name) && row.rules.startsWith(`${fresh.runs[0].rules},`));

  let sheet = null;
  const door = ({ question, name, to, line, wide = false }) => {
    const link = el("a", { href: to, text: name });
    // A door to another screen of this page: the sheet closes, so the screen shows.
    if (to.startsWith("#")) link.addEventListener("click", () => sheet?.close());
    return el("li", { class: wide ? "wide" : null }, el("small", { text: question }), link, typeof line === "string" || Array.isArray(line) ? el("span", {}, line) : line);
  };
  const doors = [
    { question: "Which pages, why these, and every run", name: `The ${count(pages.length)} pages`, to: `${DATA}#pages`, line: [term("tips-pages", `The ${count(pages.length)} of ${count(project.page_sets.real.pages)} real pages`), ` where the model's draft had mistakes: ${vendors.join(", ")}.`] },
    {
      question: "Could it be chance?",
      name: "The score, measured",
      to: `${DATA}#notes`,
      line: [term("sign-test", "Sign test"), ` on the ${count(all.paired.pairs)} pairs of runs, two-sided: p = ${all.paired.sign_test_p}. By page: tips passed more runs on ${count(better.length)} of the ${count(pages.length)}, fewer on ${count(worse.length)}.`],
    },
    exam.length
      ? {
          question: "And on pages not picked for mistakes?",
          name: "The models, side by side",
          to: `${DATA}#models`,
          line: `On the ${count(project.page_sets.real.exam_pages)} real test pages, with no rules: ${exam.map(({ model, row }) => `${model.name} ${ofRuns(row)}`).join(", ")}.${withRules ? ` With my final rules ${local.name} passed ${ofRuns(withRules)}.` : ""}`,
        }
      : null,
    listed("A") && listed("B")
      ? { question: "And notes with no second model?", name: "How I got to tips", to: `${DATA}#notes`, line: `My first notes, a list of fields that code wrote, on ${count(first.pages)} changed exam pages: ${ofRuns(listed("B"))} passed with it, ${ofRuns(listed("A"))} without.` }
      : null,
    { question: "What did it cost?", name: "The question and the set-up", to: `${DATA}#question`, line: `${dollars(spend.total_usd)} paid for model calls, ${spend.task}. ${dollars(spend.tips_usd)} of it for the tips.` },
    {
      question: "How do paid models do on these same pages?",
      name: `Fresh runs: the ${count(pages.length)} pages once more`,
      to: `${DATA}#fresh`,
      // One run a page for each model: how many passed, how long all of them took, what they cost.
      // Then what the reader sees at once: the gain is small here. The last row counts why.
      line: el(
        "dl",
        { class: "kv" },
        fresh.summary.map((one) => [el("dt", { text: `${plainName(project, one.model)}${one.notes ? ", with tips" : ""}` }), el("dd", { text: `${ofRuns(one)} passed, ${seconds(one.seconds)}, ${dollars(one.cost_usd)}` })]),
        [el("dt", { text: "the gain, once more" }), el("dd", { text: `of the ${count(better.length)} pages where tips had helped, ${count(alone)} now passed without them. The gain shows again on ${count(again)}. One run a page.` })],
      ),
      wide: true,
    },
    { question: "Is this enough to call a result?", name: "The limits", to: "#limits", line: "What this does not show.", wide: true },
  ].filter(Boolean);
  // What most readers ask first comes first: the paid models on the same pages.
  doors.sort((one, other) => Number(/paid models/.test(other.question)) - Number(/paid models/.test(one.question)));

  sheet = openSheet({
    icon: "square-check-big",
    name: "In the data",
    question: "Behind this score",
    line: null,
    opener,
    source: `data/spec-rl/: notes_results.json, notes_pages.json, models.json, fresh_runs.json, project.json, limits.json (${all.task})`,
    body: el(
      "div",
      { class: "spec-rl-first-sheet score-behind" },
      label("The same score, by kind of page"),
      el("dl", { class: "kv" }, kinds),
      practice ? el("p", { class: "behind-failed" }, dataWords(practice.text, ["task", "practice-pages", "model-rules"])) : null,
      failed.length ? [label(`The ${count(failed.length)} runs that did not pass with tips: open one`), el("ul", { class: "behind-runs" }, failed)] : null,
      label("Where the rest is"),
      el("ul", { class: "behind-doors" }, doors.map(door)),
    ),
  });
}

function scoreScreen(data) {
  const { results } = data;
  const all = results.all_pages_with_tips;
  // The two rows that count every page: "A, no notes, all" and "C, tips, all".
  const row = (letter) => all.rows.find((one) => one.row.startsWith(`${letter},`) && one.row.endsWith("all"));
  const rows = [
    { words: "without tips", one: row("A"), kind: "quiet" },
    { words: "with [[tips]]", one: row("C"), kind: "" },
  ].filter((entry) => entry.one);

  // The same runs as pairs: one pair is one page, run once without tips and once with them.
  // Each kind of pair: how many, did it pass without tips, did it pass with them, its words.
  const paired = all.paired;
  const kinds = [
    [paired.both_passed, true, true, "passed both ways"],
    [paired.only_second, false, true, "only with tips"],
    [paired.only_first, true, false, "only without tips"],
    [paired.neither, false, false, "neither way"],
  ].filter(([pairs]) => pairs > 0);
  // The pairs are drawn only when they add up to the two rows. If not, each row fills from the left.
  const adds = (side, entry) => entry && sum(kinds.filter((kind) => kind[side]).map(([pairs]) => pairs)) === entry.one.passed && entry.one.runs === paired.pairs;
  const inPairs = rows.length === 2 && adds(1, rows[0]) && adds(2, rows[1]);

  // One row of the picture: every run is one small square, filled when the run passed. The two
  // rows have the same columns, so a column is one pair: the same page, without tips above
  // and with tips below. A gap stands between two kinds of pair. The number is beside it, large.
  const square = (on) => el("i", { "data-on": String(on) });
  const drawn = rows.map(({ words, one, kind }, at) => {
    const squares = inPairs ? kinds.flatMap(([pairs, alone, tips], group) => [group ? el("i", { "data-gap": "true" }) : null, Array.from({ length: pairs }, () => square(at === 0 ? alone : tips))]) : Array.from({ length: one.runs }, (_, index) => square(index < one.passed));
    const cells = el("span", { class: "score-cells", "aria-hidden": "true" }, squares);
    cells.style.setProperty("--runs", one.runs + (inPairs ? kinds.length - 1 : 0)); // the stylesheet makes one column per run, and one per gap
    return el(
      "div",
      { class: `score-row ${kind}`.trim() },
      el("span", { class: "score-words" }, withTerms(words)),
      cells,
      el("p", { class: "score-figure" }, el("strong", { text: count(one.passed) }), el("span", { text: `of ${count(one.runs)} runs passed` })),
    );
  });

  // The key under the squares: each kind of pair as its two squares, and how many there are.
  const key = inPairs
    ? el(
        "ul",
        { class: "score-key", "aria-label": `The same runs as ${count(paired.pairs)} pairs: one column is one page, run once each way` },
        kinds.map(([pairs, alone, tips, words]) => el("li", {}, el("span", { class: "score-key-mark", "aria-hidden": "true" }, el("i", { class: "quiet", "data-on": String(alone) }), square(tips)), el("strong", { text: count(pairs) }), ` ${words}`)),
      )
    : null;

  const behind = el("button", { type: "button", class: "quiet-button screen-more", "aria-haspopup": "dialog" }, "Paid models and caveats");
  behind.addEventListener("click", () => openBehind(behind, data));

  const better = rows.length === 2 && rows[1].one.passed / rows[1].one.runs > rows[0].one.passed / rows[0].one.runs;
  return {
    // The headline is true only when the tips row passed more runs, so that is checked.
    headline: better ? "Not alone. Much better with tips." : "The score, without tips and with tips",
    line: `${count(all.pages)} real docs pages both ways, edited by me to mimic a change.`,
    body: [
      el("div", { class: "score-picture" }, drawn, key),
      source({ file: "spec-rl/notes_results.json", task: all.task, note: `The table of all ${count(all.pages)} pages: row A is without tips, row C is with tips, and "paired" is the same runs, pair by pair. Row B is my first kind of notes, a list of fields that code wrote. It ran on other pages: see "How I got to tips" on the data page.` }),
    ],
    foot: [behind, mainButton("#tried", "What I tried")],
  };
}

// ---- What I tried ----

// One thing, opened: the step's own sentences, what each bar measured, what came next, and
// where it comes from.
function openThing(step, { opener, order, steps, results, models, rules, project }) {
  const measured = [["before", step.before], ["after", step.after], ...(step.also ?? []).map((one) => ["also", one])].filter(([, one]) => one);
  const rows = measured.map(([name, one]) => [el("dt", { text: name }), el("dd", {}, dataWords(one.label, ["generated-pages", "practice-pages", "exam-pages"]), `: ${ofRuns(one)} runs passed (${one.task})`)]);
  // The step about rules on real pages: what the same pages gave with no rules at all.
  const bare = step.id === "rules-real" ? models.real_exam.find((row) => row.rules === "none" && project.models.some((model) => /student|under test/i.test(model.role) && row.model.startsWith(model.name))) : null;
  if (bare) rows.push([el("dt", { text: "no rules" }), el("dd", { text: `the same real exam, with no rules at all: ${ofRuns(bare)} runs passed (${bare.task})` })]);
  // The step with the headline result also says how likely it is to be chance.
  const paired = results.all_pages_with_tips.paired;
  if (step.id === THREE.at(-1)) rows.push([el("dt", { text: "chance" }), el("dd", {}, term("sign-test", "Sign test"), ` on ${count(paired.pairs)} pairs, two-sided: p = ${paired.sign_test_p}`)]);
  // How many kinds of notes these pages have seen. On the later pages only one kind ran, so their
  // score stands alone here.
  const { task_014: first, task_015: second, task_016: third } = results;
  const later = (letter) => third.rows.find((row) => row.row.startsWith(`${letter},`) && row.row.endsWith("total"));
  if (step.id === THREE.at(-1) && later("A") && later("C")) {
    rows.push([
      el("dt", { text: "versions" }),
      el("dd", { text: `the first ${count(second.pages)} pages saw ${count(second.rows.length - 1)} kinds of notes: the field list, tips, and tips with the right values (${first.task}, ${second.task})` }),
      el("dt", { text: "one version" }),
      el("dd", { text: `the other ${count(third.pages)} pages saw only these tips: ${ofRuns(later("A"))} without, ${ofRuns(later("C"))} with, p = ${third.paired.sign_test_p} (${third.task})` }),
    ]);
  }
  // What I did after this step: the next step's name, and how it went.
  const next = steps[order];
  // The rules I tried on this kind of page, one line each: what the rule is, and was it kept.
  const kind = { "rules-real": "real", "rules-generated": "generated" }[step.id];
  const tried = kind ? rules.experiments.filter((one) => one.pages.startsWith(kind)) : [];
  const ruleList = tried.length
    ? disclosure(
        `The ${count(tried.length)} rules I tried here: ${count(tried.filter((one) => one.kept).length)} kept`,
        el("dl", { class: "kv tried-rules" }, tried.map((one) => [el("dt", { text: one.rule_set }), el("dd", {}, light(one.kept ? "done" : "stopped", one.kept ? "kept" : "dropped"), ` ${one.summary}`)])),
      )
    : null;
  if (next) rows.push([el("dt", { text: "then" }), el("dd", { text: `${next.title}: ${next.verdict}` })]);

  let sheet = null;
  const limits = el("a", { href: "#limits", text: "What this does not show" });
  limits.addEventListener("click", () => sheet?.close());
  sheet = openSheet({
    icon: "list-checks",
    name: `Try ${order} of ${count(steps.length)}, in order`,
    question: step.title,
    line: step.verdict,
    opener,
    source: `data/spec-rl/story.json, ${step.task}`,
    body: [
      el("p", {}, dataWords(step.text.join(" "), ["student", "training-round", "generated-pages", "practice-pages", "exam-pages", "noise", "field-list", "approved-spec", "answer-key", "model-rules", "tips"])),
      el("dl", { class: "kv" }, rows),
      ruleList,
      el("p", { class: "spec-rl-first-sheet tried-ways" }, el("a", { href: `${DATA}#tried`, text: `All ${count(steps.length)} tries, in order` }), step.id === THREE.at(-1) ? limits : null),
    ],
  });
}

// Which pages a thing ran on, in plain words and by their number. The data's own names for them
// ("real exam") are inside the card's record.
function pagesWords(step, { project, results }) {
  if (/generated/i.test(step.before.label)) return "made-up APIs";
  if (step.id === THREE.at(-1)) return `${count(results.all_pages_with_tips.pages)} real pages it got wrong`;
  if (/real exam/i.test(step.before.label)) return `${count(project.page_sets.real.exam_pages)} real test pages`;
  return step.before.label.split(", ").slice(1).join(", ");
}

function triedScreen(data) {
  const { story, results } = data;
  const steps = story.steps;
  const things = THREE.map((id) => steps.find((step) => step.id === id)).filter((step) => step?.before);

  // One card per thing: did it work, its name, which pages it ran on, the two bars, how many
  // more runs passed, and the data's own line on what that means. The card is a button: it
  // opens that step's own record.
  const cards = things.map((step) => {
    const [state, word] = WORKED[step.worked] ?? ["quiet", String(step.worked)];
    const { before, after } = step;
    const on = pagesWords(step, data);
    const card = el(
      "button",
      { type: "button", class: "panel tried-thing", "aria-haspopup": "dialog" },
      light(state, word),
      el("strong", { class: "tried-name", text: step.title }),
      on ? el("span", { class: "tried-on" }, el("small", { text: "pages" }), on) : null,
      pair({ before: { share: before.passed / before.runs, value: ofRuns(before) }, after: { share: after.passed / after.runs, value: ofRuns(after) } }),
      // Two counts of different size are not subtracted.
      before.runs === after.runs ? el("span", { class: "tried-change" }, el("strong", { text: signed(after.passed - before.passed) }), el("span", { text: `of ${count(after.runs)} runs` })) : null,
      // The data's own line on what the numbers mean is the first line of the record this opens.
      el("span", { class: "tried-open" }, "What happened", icon("arrow-right")),
    );
    card.addEventListener("click", () => openThing(step, { opener: card, order: steps.indexOf(step) + 1, ...data, steps, results }));
    return el("li", {}, card);
  });

  // The headline is true only when the data says so, so that is checked.
  const worked = (id) => steps.find((step) => step.id === id)?.worked;
  const asSaid = worked(THREE[0]) === "no" && worked(THREE.at(-1)) === "yes";
  return {
    headline: asSaid ? "Training did not help. Tips did." : "What I tried",
    line: "Runs passed, in separate tests.",
    body: [el("ol", { class: "tried-things" }, cards)],
    foot: [quietLink(`${DATA}#tried`, `All ${count(steps.length)} tries`), mainButton("#limits", "The limits")],
  };
}

// ---- The limits ----

// The numbers of the data that belong to one limit, as short rows under its detail. A limit is a
// sentence of the data. What a reader asks next at it is often a number of another file:
//   "per website"     how many sets of tips there are, and for how many pages
//   "edits we made"   how often the edited field itself was right, both ways
//   "failed repeat"   the same model and rules on the real pages before any were picked
//   "practice pages"  what the letters A and C stand for, and all the pages by kind
// The data page shows the same rows under its limits (spec-rl-page.js).
export function limitFacts(limit, { results, pagesFile, story }) {
  const all = results.all_pages_with_tips;
  const row = (letter) => all.rows.find((one) => one.row.startsWith(`${letter},`) && one.row.endsWith("all"));
  const rows = [];
  if (/memory per website/i.test(limit.text)) rows.push(["kept", `one set of tips for each page: ${count(results.tips_cost.saved)} sets, ${count(all.pages)} pages`]);
  if (/edits we made/i.test(limit.text) && row("A") && row("C")) rows.push(["the edited field", `right in ${count(row("A").edit_right)} of ${count(row("A").runs)} runs without tips, and ${count(row("C").edit_right)} of ${count(row("C").runs)} with tips`]);
  if (/first failed repeat/i.test(limit.text)) {
    const rules = story.steps.find((step) => step.id === "rules-real");
    const practice = rules?.also?.find((one) => /real-page rules/.test(one.label));
    if (practice) rows.push(["pages not picked", `the same model and rules, no tips, before my edits: ${ofRuns(rules.after)} runs passed on the real exam pages, ${ofRuns(practice)} on the practice pages (${practice.task})`]);
  }
  if (/practice pages/i.test(limit.text)) {
    const practice = pagesFile.pages.filter((page) => /practice/.test(page.group)).length;
    rows.push([`all ${count(pagesFile.pages.length)} pages`, `${count(practice)} practice pages and ${count(pagesFile.pages.length - practice)} exam pages`]);
  }
  if (/\bA and C\b/.test(limit.detail)) for (const letter of ["A", "C"]) if (results.rows_explained?.[letter]) rows.push([letter, dataWords(results.rows_explained[letter], ["student"])]);
  return rows.length ? el("dl", { class: "kv" }, rows.map(([name, value]) => [el("dt", { text: name }), el("dd", {}, value)])) : null;
}

function limitsScreen({ limits, lessons, results, pagesFile, story }) {
  const all = limits.limits;
  // Every limit, the ones of ORDER first and in that order.
  const place = (one) => {
    const at = ORDER.findIndex((words) => words.test(one.text));
    return at < 0 ? ORDER.length : at;
  };
  const ordered = [...all].sort((one, other) => place(one) - place(other));

  // A limit is one short name. It opens to its own sentence and its detail (a <details>, the
  // browser's own "press to open"). The name itself is what is pressed, so the words that can
  // be pressed are in the detail.
  const list = el(
    "ul",
    { class: "limit-list" },
    ordered
      .filter(shortName)
      .map((one) =>
      el(
        "li",
        {},
        el(
          "details",
          { class: "limit" },
          el("summary", {}, el("strong", { text: "Limit" }), el("span", { text: shortName(one) })),
          el("p", { class: "limit-says", text: one.text }),
          el("p", {}, dataWords(one.detail, ["task", "student", "practice-pages", "exam-pages", "approved-spec", "answer-key", "repair-routine", "path-prefix", "repeat", "model-rules", "tips", "notes"])),
          limitFacts(one, { results, pagesFile, story }),
          el("p", { class: "limit-task" }, term("task", one.task)),
        ),
      ),
    ),
  );
  return {
    headline: "What this does not show",
    line: null,
    body: [list],
    foot: [quietLink(DATA, "All the data"), mainButton(`${DATA}#limits`, `All ${count(all.length)} limits and ${count(lessons.lessons.length)} lessons`)],
  };
}

// The three screens, by the name the address gives them.
export function makeScreens(data) {
  return { score: scoreScreen(data), tried: triedScreen(data), limits: limitsScreen(data) };
}
