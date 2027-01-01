// Three doors of the spec-rl data page (projects/spec-rl/data/): the score as it was measured,
// the pages with their tips, and the fresh traced runs.
//
// The page's own script (spec-rl-page.js) draws the menu and the frame of a door, loads the data
// files and hands each door's empty body to a function at the bottom of this file:
//
//   drawScore(body, data)         #notes   the measured result, the pairs, how I got to tips
//   drawPages(body, data, ways)   #pages   the pages as tiles, and the picked page under them
//   drawFresh(body, data, ways)   #fresh   the fresh runs as a grid of pages by set-ups
//   notesTables(results)          the tables of notes_results.json, for the door "The tables"
//
// `data` is the loaded files, by name. `ways` is how a door leads to another door:
// `ways.name(id)` is that door's name, and `ways.open(id)` opens it.
//
// Every number, name and sentence of a result comes from five files in data/spec-rl/:
// notes_results.json, notes_pages.json, fresh_runs.json, models.json and project.json. Nothing
// is typed in here but words. A count (for example "tips passed more runs on 10 of 18 pages") is
// counted here from the records of the data.
// A trace file is loaded only when the visitor presses a run (trace-dialog.js does that).
//
// The words: a first reader does not know "repeat", "practice pages" or "the key". Each such
// word has one line in terms.js, and can be pressed where it is first met (task 007). This file
// also holds marked(), which finds those words in a sentence of the data. The page's own script
// uses it too.
//
// Front-end ideas used here, in plain words:
// - `aria-pressed` on a button says "this one is chosen". `aria-expanded` says "this row is
//   open". A screen reader reads them out, and the stylesheet uses them for the look.
// - `element.replaceWith(other)` swaps one element for another. A picked page and an opened row
//   are drawn again from the data and swapped in. No state is kept in the page itself.
// - A "regular expression" (the /.../ patterns in WORDS) describes a piece of text to look for.
//   `\b` is the edge of a word, `s?` an optional "s", `a|b` means "a or b". Python's `re` module
//   reads the same patterns.

import { count, dollars, el } from "./dom.js";
import { icon } from "./icons.js";
import { disclosure, light, meter, pair, source, stat, tag } from "./page.js";
import { openSheet } from "./sheet.js";
import { term } from "./terms.js";
import { openTrace } from "./trace-dialog.js";

// The files, as source() names them.
const RESULTS = "spec-rl/notes_results.json";
const PAGES = "spec-rl/notes_pages.json";
const FRESH = "spec-rl/fresh_runs.json";
const PROJECT = "spec-rl/project.json";

// The fresh runs can ask the pages door to show a page. That door puts its "pick this page"
// function here when it is drawn.
let pickNotesPage = null;

// ---- The words of the data that can be pressed ----

// Each word of the data that a first reader stumbles on, with the id of its line in terms.js.
// The order matters only when two patterns start at the same letter: the first one wins.
const WORDS = [
  [/\btasks? \d{3}(?:(?: to | and |, )\d{3})*/i, "task"],
  [/\banswer keys?\b|\bkeys?\b/i, "answer-key"],
  [/\baudit(?:ed)?\b/i, "key-audit"],
  [/\b(?:real )?practice pages?\b/i, "practice-pages"],
  [/\b(?:real )?exam(?: pages?| set)?\b/i, "exam-pages"],
  [/\bgenerated (?:train |dev and test |test )?pages?\b|\binvented APIs\b/i, "generated-pages"],
  [/\brepeats?\b/i, "repeat"],
  [/\bapproved spec\b|\bspec approved last time\b/i, "approved-spec"],
  [/\b(?:last )?drafts?\b/i, "draft"],
  [/\bgraded facts?\b/i, "fact"],
  [/\bnoise\b/i, "noise"],
  [/\bbatch(?:es)?\b/i, "batch"],
  [/\btraining round\b|\bfine-tuned\b|\btrain(?:ing)?\b/i, "training-round"],
  [/\b(?:real-page |starting |four )?rules\b/i, "model-rules"],
  [/\b(?:short )?tips\b/i, "tips"],
  [/\b(?:change )?notes\b/i, "notes"],
  [/\bstudent\b/i, "student"],
  [/\blocal (?:open )?model\b/i, "local-model"],
  [/\bbaseline\b/i, "baseline"],
  [/\bthe Anthropic API\b/, "hosted-model"],
  [/\bOllama\b/, "ollama"],
  [/\bsnapshots?\b/i, "snapshot"],
  [/\bendpoint\b/i, "endpoint"],
  [/\bOpenAPI spec\b/, "spec"],
  [/\bheal loop\b/i, "repair-routine"],
  [/\bLangSmith\b/, "langsmith"],
];

// A sentence of the data as pieces: plain text, and a word that can be pressed at the first
// place each word of WORDS is used. `seen` is a Set of the ids already made pressable nearby.
// Pass the same Set for a whole list and a word is pressable once in it. `only` is a list of
// ids: with it, no other word is marked. A word terms.js does not have yet stays plain text.
// A full stop or a comma right after a word stays on the word's line (.term-keep of terms.css),
// as withTerms() of terms.js does.
const MARKS = /^[.,;:!?)]+/;
export function marked(sentence, seen = new Set(), only = null) {
  const text = String(sentence);
  const found = [];
  for (const [pattern, id] of WORDS) {
    if (seen.has(id) || (only && !only.includes(id))) continue;
    const match = pattern.exec(text);
    if (match) found.push({ at: match.index, end: match.index + match[0].length, id, words: match[0] });
  }
  found.sort((one, other) => one.at - other.at);
  const pieces = [];
  let last = 0;
  for (const one of found) {
    if (one.at < last || seen.has(one.id)) continue; // inside the word before it, or met already
    const word = term(one.id, one.words);
    const marks = word.nodeType === Node.ELEMENT_NODE ? (text.slice(one.end).match(MARKS)?.[0] ?? "") : "";
    pieces.push(text.slice(last, one.at), marks ? el("span", { class: "term-keep" }, word, marks) : word);
    seen.add(one.id);
    last = one.end + marks.length;
  }
  pieces.push(text.slice(last));
  return pieces;
}

// ---- Small pieces the doors share ----

// "32 of 36"
const ofText = (part, whole) => `${count(part)} of ${count(whole)}`;

// A sum of money. From ten cents up it has two decimals ("$2.65"). A smaller one keeps four
// ("$0.0933"), because there the last two say something.
export const money = dollars;

// A small heading in mono capitals, the kit's .eyebrow on a heading. `words` is text or pieces.
const smallHead = (words, level = "h5") => el(level, { class: "eyebrow" }, words);

// The kit's .stat, with a meaning that can hold a word to press: stat() of page.js takes text only.
export function statWith({ value, meaning, source: from = null, big = false }, ...more) {
  return el("div", { class: big ? "stat big" : "stat" }, el("strong", { text: value }), el("span", {}, meaning), more, from ? source(from) : null);
}

// A link to one page of the door "The 18 pages". With that door drawn, it picks the page there,
// opens the door and goes to the page. Without it, it is a plain link to that door.
function pageLink(id, words, ways) {
  const link = el("a", { href: "#pages" }, words);
  link.addEventListener("click", (event) => {
    if (!pickNotesPage) return;
    event.preventDefault();
    const shown = pickNotesPage(id);
    ways.open("pages");
    shown.scrollIntoView({ block: "start" });
    shown.focus({ preventScroll: true });
  });
  return link;
}

// "Deepgram, create key"
const pageName = (page) => `${page.vendor}, ${page.endpoint.name}`;

// The words on a link to the vendor's own website. The model never read that page: it read my
// saved copy. "Live" says which of the two this link opens.
const LIVE_PAGE = "The vendor's live page";

// A model's name as the site says it: the data's "(the student)" is "(the local model)" here.
export const plainModel = (name) => String(name).replace("(the student)", "(the local model)");

// How many traces the pages have, and of what: one draft a page, the tips writer's calls, and
// two runs for each repeat.
function tracesOf(pages) {
  const calls = pages.reduce((total, page) => total + page.tips_traces.length, 0);
  const runs = pages.reduce((total, page) => total + 2 * page.repeats.length, 0);
  return el("dl", { class: "kv" }, el("dt", { text: "traces" }), el("dd", { text: `${count(pages.length + calls + runs)}: ${count(pages.length)} drafts, ${count(calls)} calls of the tips writer, ${count(runs)} runs in ${count(runs / 2)} pairs` }));
}

// The kind of a page, read from its group in notes_pages.json: a practice page or an exam page.
const isPractice = (page) => /practice/.test(page.group);

// A button that opens one trace in place. `path` is the trace file inside data/, `name` goes over
// the trace's headline, `inside` is what the button shows.
function traceButton({ path, name, className = "quiet-button trace-button", label = null }, ...inside) {
  const button = el("button", { type: "button", class: className, "aria-haspopup": "dialog", "aria-label": label }, inside);
  button.addEventListener("click", () => openTrace(path, { opener: button, title: name }));
  return button;
}

// The words "Open the trace" with the trace's icon, for the inside of a trace button.
const openWords = (words = "Open the trace") => el("span", { class: "trace-open" }, icon("list-tree"), words);

// A link to another website: a new tab, and an arrow that says so.
const outLink = (href, words) => el("a", { class: "out-link", href, target: "_blank", rel: "noopener" }, words, icon("external-link"));

// The endpoint of a page: its method as a small tag, then its path.
const endpointLine = (endpoint) => el("span", { class: "endpoint" }, el("span", { class: "endpoint-method", text: endpoint.method }), " ", endpoint.path);

// ---------------------------------------------------------------------------------------------
// The score, measured
// ---------------------------------------------------------------------------------------------

// One pair of runs as one small mark: the left light is the run without tips, the right one
// the run with the tips. A green dot passed, a red square did not. The words stand beside it.
function pairMark(first, second) {
  return el("span", { class: "pair-mark" }, el("i", { "data-pass": String(Boolean(first)) }), el("i", { "data-pass": String(Boolean(second)) }));
}

// The paired view, drawn: every pair of runs is one mark, sorted into four groups.
// `paired` is a record as notes_results.json has it (see its `paired_fields`). `worse` is the
// pages where tips made a pair worse, as links: they stand under that group, by name.
function pairedPicture(paired, worse = []) {
  const groups = [
    { n: paired.both_passed, words: "passed both ways", marks: [true, true] },
    { n: paired.only_second, words: "passed only with tips", marks: [false, true], key: true },
    { n: paired.only_first, words: "passed only without tips", marks: [true, false], more: worse },
    { n: paired.neither, words: "passed neither way", marks: [false, false] },
  ];
  const drawn = groups.map((group) => {
    const marks = Array.from({ length: group.n }, () => pairMark(...group.marks));
    const more = group.more?.length ? el("span", { class: "pairs-which" }, group.more) : null;
    const box = el("div", { class: group.key ? "pairs-group key" : "pairs-group" }, el("strong", { text: count(group.n) }), el("span", { text: group.words }), el("div", { class: "pairs-marks", "aria-hidden": "true" }, marks), more);
    box.style.setProperty("--n", Math.max(group.n, 1)); // the stylesheet makes a group as wide as its share
    return box;
  });
  return el("div", { class: "pairs" }, drawn);
}

// How many of a page's runs passed one way: `field` is passed_without_notes or passed_with_tips.
const passedRuns = (page, field) => page.repeats.filter((repeat) => repeat[field]).length;

// The same runs by kind of page: the exam pages and the practice pages, each as a before and
// after. Counted from the repeats of notes_pages.json, so the two add up to the result above.
function byKind(pages) {
  const kinds = [
    { id: "exam-pages", words: "exam pages", pages: pages.filter((page) => !isPractice(page)) },
    { id: "practice-pages", words: "practice pages", pages: pages.filter(isPractice) },
  ].filter((kind) => kind.pages.length);
  const sum = (list, field) => list.reduce((total, page) => total + passedRuns(page, field), 0);
  return kinds.map((kind) => {
    const runs = kind.pages.reduce((total, page) => total + page.repeats.length, 0);
    return el(
      "div",
      { class: "kind" },
      el("p", { class: "eyebrow" }, `${count(kind.pages.length)} `, term(kind.id, kind.words)),
      pair({
        before: { label: "without tips", share: sum(kind.pages, "passed_without_notes") / runs, value: ofText(sum(kind.pages, "passed_without_notes"), runs) },
        after: { label: "with tips", share: sum(kind.pages, "passed_with_tips") / runs, value: ofText(sum(kind.pages, "passed_with_tips"), runs) },
      }),
    );
  });
}

// Find one row of a results table by its letter ("A", "C") and, where a table has several
// rows per letter, by how its name ends ("total", "all").
function findRow(rows, letter, ending = "") {
  return rows.find((row) => row.row.startsWith(`${letter},`) && row.row.endsWith(ending));
}

// The full table of one test, in a sheet: every row with every field, then the paired results.
function openTable({ opener, results, name, question, line, rows, paireds, note = null, task }) {
  const columns = [
    ["runs", (row) => count(row.runs)],
    ["passed", (row) => count(row.passed)],
    ["mean F1", (row) => row.mean_f1.toFixed(3)],
    ["edit right", (row) => count(row.edit_right)],
    ["copied old", (row) => count(row.copied_old)],
    ["mistakes back", (row) => ofText(row.mistakes_back, row.mistakes_possible)],
    ["measured in", (row) => row.task],
  ];
  const head = el("tr", {}, el("th", { scope: "col", text: "row" }), columns.map(([label]) => el("th", { scope: "col", class: label === "measured in" ? null : "num", text: label })));
  const lines = rows.map((row) => el("tr", {}, el("th", { scope: "row", text: row.row }), columns.map(([label, write]) => el("td", { class: label === "measured in" ? null : "num", "data-label": label, text: write(row) }))));
  const table = el("div", { class: "scroll-x" }, el("table", { class: "table stack" }, el("thead", {}, head), el("tbody", {}, lines)));

  // Each paired result as a short list of facts.
  const pairedLists = paireds.map(({ title, paired }) => {
    const facts = [
      ["pairs", count(paired.pairs)],
      ["both passed", count(paired.both_passed)],
      ["only A passed", count(paired.only_first)],
      ["only the other row passed", count(paired.only_second)],
      ["neither passed", count(paired.neither)],
      ["sign test p, two-sided", String(paired.sign_test_p)],
      ["task", paired.task],
    ];
    return [el("h3", { text: title }), el("dl", { class: "kv" }, facts.map(([name, value]) => [el("dt", { text: name }), el("dd", { text: value })]))];
  });

  // What the rows and the columns mean, in the data's own words.
  const meanings = [...Object.entries(results.rows_explained), ...Object.entries(results.row_fields)];
  const explain = disclosure("What the rows and columns mean", el("dl", { class: "kv" }, meanings.map(([name, text]) => [el("dt", { text: name }), el("dd", { text })])));

  openSheet({
    icon: "table",
    name,
    question,
    line,
    opener,
    source: `data/${RESULTS}, ${task}`,
    body: [table, pairedLists, note ? el("p", { class: "note-line", text: note }) : null, explain].flat(Infinity),
  });
}

// The four tests of notes_results.json, each with what its table's sheet says.
function tests(results) {
  const { all_pages_with_tips: all, task_014: first, task_015: second, task_016: third } = results;
  return {
    all: { test: all, question: `Tips on all ${count(all.pages)} pages`, line: "Row A is the local model without notes. Row C is the same model with tips.", paireds: [{ title: "Paired: A against C", paired: all.paired }] },
    first: { test: first, question: "Notes that list every approved field", line: `Row B: ${results.rows_explained.B}.`, paireds: [{ title: "Paired: A against B", paired: first.paired }] },
    second: {
      test: second,
      question: "Tips about the last draft",
      line: `Row C: ${results.rows_explained.C}.`,
      paireds: [
        { title: "Paired: A against C, on the repeats both rows have", paired: second.paired_c },
        { title: "Paired: A against D, on the repeats both rows have", paired: second.paired_d },
      ],
    },
    third: { test: third, question: "Tips on more pages", line: `Row C: ${results.rows_explained.C}.`, paireds: [{ title: "Paired: A against C", paired: third.paired }] },
  };
}

// Open the full table of one of them.
function openTest(results, one, opener) {
  openTable({ opener, results, name: one.test.task, question: one.question, line: one.line, rows: one.test.rows, paireds: one.paireds, note: one.test.note ?? null, task: one.test.task });
}

// The measured result on all the pages: the one large number, the two bars, what the tips cost,
// then the pairs.
function resultBlock(results, project, pagesFile, ways) {
  const head = project.headline;
  const all = results.all_pages_with_tips;
  const cost = results.tips_cost;
  const pages = pagesFile.pages;
  const repeats = pages[0].repeats.length;

  const figure = stat({
    value: ofText(head.c_passed, head.c_runs),
    meaning: `runs passed with tips, on ${count(head.pages)} real docs pages, each with one edit I made`,
    source: { file: PROJECT, task: head.task, note: "the headline record" },
    big: true,
  });
  const bars = pair({
    before: { label: "without tips", share: head.a_passed / head.a_runs, value: ofText(head.a_passed, head.a_runs) },
    after: { label: "with tips", share: head.c_passed / head.c_runs, value: ofText(head.c_passed, head.c_runs) },
  });

  // A page whose tips took two calls has the call that was not saved first. Its trace says why.
  const unsaved = pages.flatMap((page) => page.tips_traces.slice(0, -1).map((id) => ({ id, page })));
  const unsavedButtons =
    unsaved.length === cost.calls - cost.saved
      ? unsaved.map(({ id, page }) => traceButton({ path: `spec-rl/traces/${id}`, name: `${pageName(page)}: the tips writer, the call that was not saved` }, openWords("Open the call that was not saved")))
      : null;
  const price = statWith(
    {
      value: money(cost.usd),
      meaning: `for the tips of all ${count(all.pages)} pages: ${count(cost.calls)} calls to ${tipsWriter(project)}, ${count(cost.saved)} saved`,
      source: { file: RESULTS, task: cost.task, note: `${count(cost.input_tokens)} tokens in, ${count(cost.output_tokens)} tokens out` },
    },
    unsavedButtons,
  );

  const paired = all.paired;
  const tableButton = el("button", { type: "button", class: "quiet-button", "aria-haspopup": "dialog" }, icon("table"), "Open the full table");
  tableButton.addEventListener("click", () => openTest(results, tests(results).all, tableButton));

  // The pairs that tips made worse, by page. They are named only when the count agrees with the table.
  const worse = pages.flatMap((page) => page.repeats.filter((repeat) => repeat.passed_without_notes && !repeat.passed_with_tips).map(() => page));
  const worseLinks = worse.length === paired.only_first ? worse.map((page) => pageLink(page.page, pageName(page), ways)) : [];
  // The same result counted by page, not by pair: two pairs of one page share the page and its tips.
  const more = pages.filter((page) => passedRuns(page, "passed_with_tips") > passedRuns(page, "passed_without_notes")).length;
  const fewer = pages.filter((page) => passedRuns(page, "passed_with_tips") < passedRuns(page, "passed_without_notes")).length;

  return el(
    "div",
    { class: "result" },
    el("div", { class: "result-top" }, figure, bars, price),
    el(
      "div",
      { class: "result-pairs" },
      el("h4", { text: `The same runs, as ${count(paired.pairs)} pairs` }),
      el(
        "p",
        { class: "quiet" },
        "A ",
        term("pair"),
        " is one page run twice by the local model after my edit: once without tips (the left light), once ",
        term("tips", "with tips"),
        ` (the right light). Each of the ${count(pages.length)} pages has ${count(repeats)} pairs: its ${count(repeats)} `,
        term("repeat", "repeats"),
        ".",
      ),
      pairedPicture(paired, worseLinks),
      el(
        "p",
        { class: "small-print" },
        el("strong", {}, term("sign-test", "Sign test"), `, two-sided: p = ${paired.sign_test_p}. `),
        `It looks only at the pairs that differ, ${count(paired.only_second)} against ${count(paired.only_first)}, and asks how often chance alone would split them this unevenly. A small p means rarely. Counted by page: tips passed more runs on ${count(more)} of the ${count(pages.length)} pages, fewer on ${count(fewer)}, as many on ${count(pages.length - more - fewer)}.`,
      ),
      el("div", { class: "result-foot" }, tableButton, source({ file: RESULTS, task: paired.task, note: "all_pages_with_tips, paired. The count by page is counted from the repeats in notes_pages.json." })),
    ),
    el("div", { class: "result-kinds" }, el("h4", { text: "The same runs, by kind of page" }), el("div", { class: "kinds" }, byKind(pages)), source({ file: PAGES, task: paired.task, note: "Counted from each page's group and its repeats." })),
  );
}

// The model that wrote the tips is named in project.json, by its role.
const tipsWriter = (project) => project.models.find((model) => /tips/.test(model.role))?.name ?? "the stronger model";

// "How I got to tips": the three tests in order, each as one small before and after.
// Every card shows the runs both rows have (the pairs), so its two counts have the same size.
function triesBlock(results) {
  const { all, first, second, third } = tests(results);
  // Task 015 ran three repeats with tips and two without. The rows of the same two repeats are
  // in the table of all the pages, named by the task.
  const ofTask = (letter) => findRow(all.test.rows, letter, `${second.test.task}'s pages`) ?? findRow(second.test.rows, letter);
  const tries = [
    { ...first, title: "First: notes that list every approved field", before: findRow(first.test.rows, "A"), after: findRow(first.test.rows, "B"), afterLabel: "with the list", paired: first.test.paired, pagesWord: "pages", copied: true },
    { ...second, title: "Then: short tips about the last draft's mistakes", before: ofTask("A"), after: ofTask("C"), whole: findRow(second.test.rows, "C"), afterLabel: "with tips", paired: second.test.paired_c, pagesWord: "pages" },
    { ...third, title: "Then: the same kind of tips, on more pages", before: findRow(third.test.rows, "A", "total"), after: findRow(third.test.rows, "C", "total"), afterLabel: "with tips", paired: third.test.paired, pagesWord: "more pages" },
  ].filter((one) => one.before && one.after);

  const cards = tries.map((one, index) => {
    const { test, before, after, whole } = one;
    // Helped or not is read off the two shares. The light says it with a shape and a word.
    const helped = after.passed / after.runs > before.passed / before.runs;
    const button = el("button", { type: "button", class: "quiet-button", "aria-haspopup": "dialog" }, icon("table"), "Open the table");
    button.addEventListener("click", () => openTest(results, one, button));
    // How the pages make the runs: "23 pages, 2 repeats each" is 46 runs each way.
    const each = one.paired.pairs / test.pages;
    const size = Number.isInteger(each) ? `${count(test.pages)} ${one.pagesWord}, ${count(each)} repeats each` : `${count(test.pages)} ${one.pagesWord}`;
    // Under the bars: what the bars count, then the one other number that says why.
    const why = one.copied
      ? `Runs that copied the old value of the changed field: ${count(before.copied_old)} without notes, ${count(after.copied_old)} with the list.`
      : `Mistakes of the draft made again: ${ofText(before.mistakes_back, before.mistakes_possible)} without tips, ${ofText(after.mistakes_back, after.mistakes_possible)} with tips.`;
    const extra = whole && whole.runs !== after.runs ? ` Counting all ${count(whole.runs / test.pages)} repeats of the runs with tips: ${ofText(whole.passed, whole.runs)}.` : "";
    return el(
      "article",
      { class: "panel try-card" },
      // The first card is where a reader first meets a task number here, so there it can be pressed.
      el("p", { class: "eyebrow" }, index === 0 ? term("task", test.task) : test.task, ` \u00b7 ${size}`),
      el("h5", { text: one.title }),
      light(helped ? "done" : "failed", helped ? "helped" : "did not help"),
      pair({
        before: { label: one.copied ? "without notes" : "without tips", share: before.passed / before.runs, value: ofText(before.passed, before.runs) },
        after: { label: one.afterLabel, share: after.passed / after.runs, value: ofText(after.passed, after.runs) },
      }),
      el("p", { class: "small-print", text: `Runs passed. Sign test on the pairs: p = ${one.paired.sign_test_p}. ${why}${extra}` }),
      button,
    );
  });

  // The line under the heading is true only when the first try passed fewer runs, so it is checked.
  const first014 = tries[0];
  const worse = first014 && first014.after.passed / first014.after.runs < first014.before.passed / first014.before.runs;
  const line = worse ? "The first kind of notes made it worse. That is in the data too." : "Each kind of notes I tried, in order.";
  return el("div", { class: "tries" }, el("h4", { text: "How I got to tips" }), el("p", { class: "quiet", text: line }), el("div", { class: "card-grid" }, cards));
}

// The tips are plain text: a line that ends in a colon is a small heading, a line that starts
// with "- " is a list item. They go in as text, exactly as the model wrote them.
function tipsText(text) {
  const out = [];
  let list = null;
  for (const raw of String(text).split("\n")) {
    const line = raw.trim();
    if (!line) list = null;
    else if (line.startsWith("- ")) {
      if (!list) out.push((list = el("ul")));
      list.append(el("li", { text: line.slice(2) }));
    } else {
      list = null;
      out.push(el("p", { class: line.endsWith(":") ? "tips-head" : null, text: line }));
    }
  }
  return out;
}

// One mistake of the draft: where it is, what kind, what the draft said against what was approved.
function mistakeRow(mistake) {
  const value = (text) => (text === null || text === undefined ? el("span", { class: "mistake-none", text: "nothing" }) : el("code", { text }));
  return el(
    "li",
    { class: "mistake" },
    el("span", { class: "mistake-where" }, el("code", { text: mistake.where }), tag(mistake.kind)),
    el("span", { class: "mistake-values" }, el("span", {}, el("small", { text: "the draft said" }), value(mistake.draft)), icon("arrow-right"), el("span", {}, el("small", { text: "approved" }), value(mistake.approved))),
    mistake.counted === false ? el("small", { class: "mistake-note", text: "This is the field I edited, so it is not counted as a mistake that can come back." }) : null,
  );
}

// The picked page: the change, what the draft got wrong, the tips, and the runs both ways.
function pickedPage(page, writer) {
  const name = pageName(page);
  const trace = (id) => `spec-rl/traces/${id}`;

  const head = el(
    "header",
    { class: "panel-head" },
    icon("file-text"),
    el("h4", { text: name }),
    el("span", { class: "panel-slot" }, outLink(page.docs_url, LIVE_PAGE)),
  );

  const change = el("div", { class: "picked-part" }, smallHead("The one edit I made to my copy"), el("p", { class: "picked-change", text: page.edit.text.replace(/^We /, "I ") }));

  const wrong = el(
    "div",
    { class: "picked-part" },
    smallHead("What the local model's draft got wrong"),
    el("ul", { class: "mistakes" }, page.draft_mistakes.map(mistakeRow)),
    traceButton({ path: trace(page.draft_trace), name: `${name}: the draft` }, openWords("Open the draft's trace")),
  );

  const writerCalls = page.tips_traces.map((id, index) =>
    traceButton({ path: trace(id), name: `${name}: the tips writer` }, openWords(page.tips_traces.length > 1 ? `Open the tips writer's call ${index + 1}` : "Open the tips writer's call")),
  );
  const tips = el(
    "div",
    { class: "picked-part" },
    // The heading says what the writer was given: the draft and the approved spec, not the page.
    smallHead([`The tips ${writer} wrote, from the draft and the `, term("approved-spec", "approved spec")]),
    el("div", { class: "tips-paper" }, tipsText(page.tips)),
    el("div", { class: "button-row" }, writerCalls),
  );

  // The runs: one row per repeat, its two runs side by side. Each is a light that opens its trace.
  const run = (passed, id, way, repeat) =>
    traceButton({ path: trace(id), name: `${name}: ${way}, repeat ${repeat}`, className: "quiet-button trace-button run-button", label: `Repeat ${repeat}, ${way}: ${passed ? "passed" : "did not pass"}. Open the trace.` }, light(passed ? "done" : "failed", passed ? "passed" : "did not pass"), openWords("Open trace"));
  const rows = page.repeats.map((repeat) =>
    el(
      "li",
      { class: "run-row" },
      el("span", { class: "run-cell" }, el("small", { text: `repeat ${repeat.repeat}, without tips` }), run(repeat.passed_without_notes, repeat.trace_without_notes, "without tips", repeat.repeat)),
      icon("arrow-right"),
      el("span", { class: "run-cell" }, el("small", { text: `repeat ${repeat.repeat}, with tips` }), run(repeat.passed_with_tips, repeat.trace_with_tips, "with tips", repeat.repeat)),
    ),
  );
  const runs = el("div", { class: "picked-part picked-runs" }, smallHead("After my edit: the same page run again, both ways"), el("ul", { class: "run-rows" }, rows));

  return el(
    "section",
    { class: "panel sea picked", tabindex: "-1" },
    head,
    el("p", { class: "picked-endpoint" }, endpointLine(page.endpoint), tag(page.group, "sea")),
    el("div", { class: "picked-grid" }, el("div", { class: "picked-left" }, change, wrong, runs), tips),
    source({ file: PAGES, task: page.task, note: `the runs: ${[...new Set(page.repeats.map((repeat) => repeat.task))].join("; ")}` }),
  );
}

// The chooser and the picked page under it.
function pagesBlock(pagesFile, project, ways) {
  const pages = pagesFile.pages;
  const writer = tipsWriter(project);

  // One tile per page: the vendor, the endpoint, and one mark for each repeat.
  const tiles = new Map();
  const tile = (page) => {
    const wins = (field) => ofText(page.repeats.filter((repeat) => repeat[field]).length, page.repeats.length);
    const button = el(
      "button",
      { type: "button", class: "panel sea page-tile", "aria-pressed": "false" },
      el("strong", { text: page.vendor }),
      endpointLine(page.endpoint),
      el("span", { class: "tile-marks", "aria-hidden": "true" }, page.repeats.map((repeat) => pairMark(repeat.passed_without_notes, repeat.passed_with_tips))),
      el("span", { class: "sr-only", text: `Passed without tips: ${wins("passed_without_notes")}. Passed with tips: ${wins("passed_with_tips")}.` }),
    );
    button.addEventListener("click", () => pick(page.page));
    tiles.set(page.page, button);
    return button;
  };

  // The pages in the data's groups, in the data's order.
  const groupNames = [...new Set(pages.map((page) => page.group))];
  // A group's name is the data's. Its words (a task, an exam page, a practice page) can be pressed, each once.
  const metInGroups = new Set();
  const groups = groupNames.map((group) => el("div", { class: "page-group" }, el("p", { class: "eyebrow" }, marked(group, metInGroups, ["task", "exam-pages", "practice-pages"])), el("div", { class: "page-tiles" }, pages.filter((page) => page.group === group).map(tile))));

  // No page is picked when the room opens (task 014): a line says what a press will show.
  let shown = el("p", { class: "note-line pages-none", text: "No page is picked yet. Press one to see my edit, what the draft got wrong, the tips, and its runs." });
  function pick(id) {
    const page = pages.find((one) => one.page === id) ?? pages[0];
    for (const [pageId, button] of tiles) button.setAttribute("aria-pressed", String(pageId === page.page));
    const next = pickedPage(page, writer);
    shown.replaceWith(next);
    shown = next;
    return next;
  }
  pickNotesPage = pick; // the fresh runs can ask for a page by its id

  const repeats = pages[0].repeats.length;
  const legend = el(
    "p",
    { class: "legend" },
    pairMark(false, true),
    el("span", {}, "One box is one ", term("repeat"), " of a page: the left light is the run without tips, the right light the run ", term("tips", "with tips"), `. Every page has ${count(repeats)} boxes.`),
    light("done", "passed"),
    light("failed", "did not pass"),
  );

  const block = el(
    "div",
    { class: "pages" },
    legend,
    groups,
    shown,
    // The stated limit of these pages, with the way to all the limits.
    el("p", { class: "limit" }, el("strong", { text: "Limit" }), "The pages are real: each is my ", term("snapshot", "saved copy"), " of a vendor's public docs page, and none of its text is shown here. The changes are mine: one edit a page. ", el("a", { href: "#limits", text: ways.name("limits") })),
    el("p", { class: "note-line", text: "The tips were only put into the local model's prompt when it ran. No model was trained on them." }),
    disclosure("More about these pages, from the data", [el("p", { text: pagesFile.note }), tracesOf(pages), source({ file: PAGES, task: project.headline.task })]),
  );
  return block;
}

// ---------------------------------------------------------------------------------------------
// The fresh runs
// ---------------------------------------------------------------------------------------------

// How a run ended, in plain words. The data's own word stands beside it where it is shown.
const ENDED = { accepted: "handed in a spec", limit: "hit its limit", gave_up: "gave up", crash: "crashed" };

// A rule set by its plain name, with its code name small beside it: "the final real-page rules
// real-v4". models.json writes both in one field ("real-v4, the final real-page rules"). A code
// name that file does not have is shown alone.
function ruleSetName(code, models) {
  const rows = [...(models?.real_exam ?? []), ...(models?.generated_exam ?? [])];
  const plain = rows.map((row) => String(row.rules)).find((rules) => rules.startsWith(`${code}, `))?.slice(code.length + 2);
  return plain ? [`${plain} `, el("code", { class: "code-name", text: code })] : code;
}

// A run's time with one decimal, as the data has it, so a column of times lines up.
const runSeconds = (value) => `${Number(value).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

// The light of one fresh run. A run that did not hand in a spec says how it ended.
function runLight(run) {
  if (run.passed) return light("done", "passed");
  return light("failed", run.outcome === "accepted" ? "did not pass" : (ENDED[run.outcome] ?? run.outcome));
}

function freshBlock(fresh, pagesFile, models, ways) {
  const setups = fresh.summary.map((row) => ({ ...row, model: plainModel(row.model), notesWords: row.notes ? "with its saved tips" : "without tips" }));
  const setupName = (setup) => `${setup.model}, ${setup.notesWords}`;
  // The short name, for a cell on a phone: the model alone where only one set-up uses that model.
  const shortName = (setup) => (setups.filter((one) => one.model === setup.model).length > 1 ? setupName(setup) : setup.model);
  const info = new Map((pagesFile?.pages ?? []).map((page) => [page.page, page]));

  // The pages in the pages door's order where the notes file has them, else as the runs come.
  const ids = [...new Set([...info.keys(), ...fresh.runs.map((run) => run.page)])].filter((id) => fresh.runs.some((run) => run.page === id));
  const runOf = (id, setup) => fresh.runs.find((run) => run.page === id && run.batch === setup.batch);
  const nameOf = (id) => (info.has(id) ? pageName(info.get(id)) : id);
  const longest = Math.max(...fresh.runs.map((run) => run.seconds));

  // The top: what this is, in one line, and three figures.
  const top = [
    el(
      "p",
      { class: "note-line" },
      el(
        "span",
        {},
        "The measured runs kept their conversation on my laptop. These are ",
        term("fresh-run", "fresh runs"),
        ": made later, so that ",
        term("langsmith", "LangSmith"),
        " recorded every step. One run is an example, not a measurement: the measured result is in ",
        el("a", { href: "#notes", text: ways.name("notes") }),
        ".",
      ),
    ),
    el(
      "div",
      { class: "stat-row" },
      stat({ value: count(fresh.runs.length), meaning: `fresh runs: ${count(ids.length)} pages, each run ${count(setups.length)} ways (the ${count(setups.length)} columns)` }),
      stat({ value: money(fresh.paid_usd), meaning: "what the Claude runs cost. The local model runs on my laptop." }),
      stat({ value: fresh.date, meaning: "the day they ran" }),
    ),
  ];

  // The head of a column: the set-up, and its summary as three small sizes.
  const mostSeconds = Math.max(...setups.map((setup) => setup.seconds));
  const mostCost = Math.max(...setups.map((setup) => setup.cost_usd));
  const size = (label, share, value) => [el("span", { class: "pair-label", text: label }), meter(share), el("span", { class: "pair-value", text: value })];
  // "with its saved tips" can be pressed.
  const metInHeads = new Set();
  const notesWords = (setup) => (setup.notes ? term("tips", setup.notesWords) : setup.notesWords);
  const heads = setups.map((setup) =>
    el(
      "div",
      { class: "setup-head" },
      // "local model" can be pressed in the first column that has it.
      el("strong", {}, marked(setup.model, metInHeads, ["local-model"])),
      el("span", { class: "setup-notes" }, notesWords(setup)),
      el("div", { class: "pair" }, size("passed", setup.passed / setup.runs, ofText(setup.passed, setup.runs)), size("time", setup.seconds / mostSeconds, runSeconds(setup.seconds)), size("cost", mostCost ? setup.cost_usd / mostCost : 0, dollars(setup.cost_usd))),
    ),
  );

  // One cell of a closed row: the light, the time as a number and a size. It opens the trace.
  const closedCell = (id, setup) => {
    const run = runOf(id, setup);
    if (!run) return el("span", { class: "fresh-cell none", text: "no run" });
    const bar = el("span", { class: "cell-bar", "aria-hidden": "true" });
    bar.style.setProperty("--share", run.seconds / longest);
    return traceButton(
      { path: `spec-rl/${run.trace}`, name: `${nameOf(id)}: ${setupName(setup)}`, className: "fresh-cell", label: `${setupName(setup)}: ${run.passed ? "passed" : "did not pass"}, ${runSeconds(run.seconds)}. Open the trace.` },
      el("small", { class: "cell-setup", text: shortName(setup) }),
      runLight(run),
      el("span", { class: "cell-time", text: runSeconds(run.seconds) }),
      bar,
    );
  };

  // One cell of the open row: the same run with its facts, and a clear control for the trace.
  const openCell = (id, setup) => {
    const run = runOf(id, setup);
    if (!run) return el("span", { class: "fresh-cell none", text: "no run" });
    // How it ended in plain words, with the data's own word small beside it. "accepted" is not
    // "passed": code took the spec in, and the grade against the answer key is the light above.
    const facts = [
      ["ended", ENDED[run.outcome] ? [`${ENDED[run.outcome]} `, el("code", { class: "code-name", text: run.outcome })] : run.outcome],
      // F1 can be pressed in the first column, where a reader first meets it.
      [setup === setups[0] ? term("f1", "F1") : "F1", run.f1 === null ? "no spec" : run.f1.toFixed(3)],
      ["tokens in", count(run.input_tokens)],
      ["tokens out", count(run.output_tokens)],
      ["time", runSeconds(run.seconds)],
      ["cost", dollars(run.cost_usd)],
      ["LangSmith steps", count(run.steps)], // the steps of its tree, more than the run log's steps
    ];
    return el(
      "div",
      { class: "fresh-cell open" },
      el("small", { class: "cell-setup", text: shortName(setup) }),
      runLight(run),
      el("dl", { class: "kv" }, facts.map(([name, value]) => [el("dt", {}, name), el("dd", {}, value)])),
      traceButton({ path: `spec-rl/${run.trace}`, name: `${nameOf(id)}: ${setupName(setup)}`, label: `${setupName(setup)}: open the trace` }, openWords()),
    );
  };

  // One row: the page, then its run by each set-up. The open row shows the runs in detail.
  const rows = new Map();
  let openId = null;
  function drawRow(id) {
    const page = info.get(id);
    const isOpen = id === openId;
    const button = el(
      "button",
      { type: "button", class: "fresh-page", "aria-expanded": String(isOpen) },
      el("strong", { text: page?.vendor ?? fresh.runs.find((run) => run.page === id).vendor }),
      el("span", { class: "fresh-page-name", text: page?.endpoint.name ?? id }),
    );
    button.addEventListener("click", () => toggle(id));
    const tipsLink = pageLink(id, `This page's tips, in ${ways.name("pages")}`, ways);
    const more = isOpen && page ? el("div", { class: "fresh-page-more" }, endpointLine(page.endpoint), outLink(page.docs_url, LIVE_PAGE), tipsLink) : null;
    return el("li", { class: "fresh-row", "data-open": String(isOpen) }, el("div", { class: "fresh-page-cell" }, button, more), setups.map((setup) => (isOpen ? openCell(id, setup) : closedCell(id, setup))));
  }
  function redraw(id) {
    const next = drawRow(id);
    rows.get(id)?.replaceWith(next);
    rows.set(id, next);
    return next;
  }
  // Open a row, or close it when it is open already. One row is open at most.
  function toggle(id) {
    const before = openId;
    openId = before === id ? null : id;
    if (before && before !== id) redraw(before);
    redraw(id).querySelector(".fresh-page").focus();
  }

  // No row is open when the room opens (task 014). The corner of the grid says what a press does.
  const list = el("ul", { class: "fresh-rows" }, ids.map((id) => redraw(id)));
  const grid = el(
    "div",
    { class: "fresh-grid" },
    el("div", { class: "fresh-heads" }, el("p", { class: "fresh-corner" }, "Pick a page to see its runs in detail. Any run opens its ", term("trace"), "."), heads),
    list,
  );
  grid.style.setProperty("--setups", setups.length); // the stylesheet makes one column per set-up

  const about = disclosure("More about these runs, from the data", [
    el("p", { text: fresh.note }),
    el("dl", { class: "kv" }, [el("dt", {}, term("model-rules", "rules")), el("dd", {}, [...new Set(fresh.runs.map((run) => run.rules))].map((code) => ruleSetName(code, models))), setups.flatMap((setup) => [el("dt", { text: "batch" }), el("dd", { text: `${setup.batch}: ${setupName(setup)}` })])]),
  ]);

  return [top, grid, about, source({ file: FRESH, task: fresh.task, date: fresh.date, note: "read back from LangSmith. No other number on this site counts these runs." })];
}

// ---------------------------------------------------------------------------------------------
// What the page's script calls
// ---------------------------------------------------------------------------------------------

// The score, measured: the result on all the pages, then the three tests that led to it.
export function drawScore(body, { results, project, pagesFile }, ways) {
  body.append(el("div", { class: "notes-step" }, resultBlock(results, project, pagesFile, ways), triesBlock(results)));
}

// The pages: the tiles, and the picked page under them.
export function drawPages(body, { pagesFile, project }, ways) {
  body.append(el("div", { class: "notes-step" }, pagesBlock(pagesFile, project, ways)));
}

// The fresh runs. The notes file gives a page its endpoint.
export function drawFresh(body, { fresh, pagesFile, models }, ways) {
  body.append(el("div", { class: "fresh-step" }, freshBlock(fresh, pagesFile, models, ways).flat(Infinity).filter(Boolean)));
}

// The tables of notes_results.json, for the door "The tables": what each is, how many rows it
// has, and `open(opener)`, which opens it in a sheet.
export function notesTables(results) {
  return Object.values(tests(results)).map((one) => ({ title: one.question, line: one.line, rows: one.test.rows.length, task: one.test.task, open: (opener) => openTest(results, one, opener) }));
}
