// The page "What went wrong": every problem the project wrote down, as a picture, a search and a list.
//
// It reads one file, data/harness/edge_cases.json. Each entry there is one problem: what went
// wrong, what was changed, and the proof, in the project's own words. The page shows those words
// as they are. It never rewrites or shortens them.
//
// The page has four parts:
// 1. The top: how many problems are written down, and how many of them say nothing was changed.
// 2. Start here: the few problems the project's own code review put first. Two fresh readers
//    (task 007) both asked which of the 348 mattered. The data has no ranking, but the review
//    has two headings that are one: "Where it would break first" and "The ten hardest questions".
//    The entries taken from under those two headings are listed here. Each opens in place, so
//    the reader does not lose the place on the page.
// 3. The picture: one small square per problem. Left to right are the project's tasks in order,
//    and each row is a group. A hollow square is a problem with no proof named. Pressing a
//    column or a group filters the list.
// 4. The list: a search, the filters, and one row per problem. A row opens in place.
//
// Words a reader may not know. An entry's text is the project's own and is never rewritten. But
// a word in it that the site explains (assets/scripts/terms.js) becomes a word that can be
// pressed, the first time it comes up in an opened entry. KNOWN below lists those words. A title is
// itself a thing to press, so the known words of a title stand in a line at the end of the entry.
//
// How it works: there is one `state` (the search text, and the chosen group, task, proof and
// change filter). A control only changes the state and calls apply(). apply() works out which problems
// match, then calls one "redraw" function per piece of the page. So the picture, the chips and
// the list can never disagree: they are all set from the same state.
//
// Front-end ideas used here, in plain words:
// - <details> with a <summary> is the browser's own "press to open" pair. A row of the list is one.
//   Its inside is built the first time it is opened, so 348 bodies are not built up front.
// - The `hidden` attribute hides an element. All the rows exist the whole time. Filtering only
//   hides the ones that do not match.
// - `location.hash` is the part of the address after "#". Each row's id is its entry's id, so
//   ".../edge-cases/#some-id" opens that entry. `history.replaceState` changes the address
//   without loading or scrolling, so the address follows the row the visitor opened.
// - The picture is a CSS grid. The script gives each piece its column and row as two custom
//   properties (--col and --row). The stylesheet does the placing, the sizes and the colors.

import { count, el, getJson, markReady, showProblem } from "./dom.js";
import { icon } from "./icons.js";
import { chips, meter, searchBox, source, tag } from "./page.js";
import { TERMS, term } from "./terms.js";

const FILE = "harness/edge_cases.json";
const NO_PROOF = "none named"; // the data's own words, at the start of a proof that names nothing
const NO_TASK = "none"; // the data's own word for an entry that belongs to no task
// The data's own words, at the start of a "what was changed" text that says nothing was changed
// or fixed (in that task), or in a review entry that was left alone. Some of these were fixed in
// a later task, and their text says so: the page only reports what the text says.
const NOTHING = /^(Nothing was (changed|fixed)|Nothing in (this task|the code|the review)|Nothing\.|Not fixed|Not changed|Not built|No code (was )?changed)|names no change for/;
const STEP = 40; // rows shown at first, and added by "Show more"
const CLEAR = { text: "", group: null, task: null, proof: null, changed: null };

// The project's docs that the entries are taken from, in plain words. The file's name is shown beside it.
const DOCS = {
  "docs/BUILD_LOG.md": "the project's build log",
  "docs/REVIEW.md": "the project's code review",
  "docs/SECURITY_RESULTS.md": "the attack results",
  "docs/PLAN.md": "the project's plan",
};
const docName = (file) => DOCS[file] ?? file;

// A group's name as the page shows it. The data's name is "the heal loop", the code's word for
// what the tour calls the repair routine. "notes" are the notes and tips a model is given.
const GROUP_NAMES = { "the heal loop": "repair routine (heal loop)", notes: "notes and tips" };
const groupName = (group) => GROUP_NAMES[group] ?? group;

// The two headings of the code review whose entries the page leads with (see the top of this file).
const REVIEW = "docs/REVIEW.md";
const START = ["2. Where it would break first", "6. The ten hardest questions, with the honest answer today"];

// A doc that a proof names, and the place on this site that shows that doc's data.
const SHOWN_HERE = [
  [/MODEL_COMPARISON\.md/, "../failures/#models", "The models, side by side"],
  [/CATCH_TABLE\.md|catch[- ]table/i, "../failures/#catch", "The catch table"],
  [/SECURITY_RESULTS\.md/, "../failures/#attacks", "The attack results"],
  [/ALERTS\.md/, "../failures/#cards", "The alert cards"],
];

// Places on this site that show how the system is today, for an entry whose title names the thing.
const TODAY = [
  [/budget across runs/, "../system/#part-agent", "the limits a run has today"],
  [/four stores/, "../system/#part-heal-decide", "the step that decides, and the parts it talks to"],
];

// Words in an entry's text, and the id of each in terms.js. A word whose id terms.js does not
// have yet stays plain text.
const KNOWN = [
  ["answer keys?", "answer-key"],
  ["precision|recall", "precision-recall"],
  ["runs row|run log", "run-log"],
  ["submit_spec", "submit-spec"],
  ["validate_spec", "validate-spec"],
  ["fetch_page", "fetch-page"],
  ["heal loops?", "repair-routine"],
  ["catch table", "catch-table"],
  ["content rules", "content-rules"],
  ["fake:[a-z_]+", "scripted-model"],
  ["allowlist", "allowlist"],
  ["security events?", "security-event"],
  ["[Tt]he notes", "notes"], // "notes" alone is also a verb in these texts ("the review notes it")
  ["tips", "tips"],
  ["lessons?", "lesson"],
  ["Temporal", "temporal"],
  ["selector", "selector"],
  ["endpoint", "endpoint"],
  ["OpenAPI", "spec"],
  ["[Tt]arget", "target"],
  ["fake API", "test-site"],
  ["transaction", "transaction"],
  ["drift", "drift"],
  ["reminders?", "reminder"],
];
const KNOWN_PATTERN = new RegExp(KNOWN.map(([words]) => `\\b(${words})\\b`).join("|"), "g");

// A text as pieces: plain text, and a button for the first time each known word comes up.
// `seen` holds the ids already used in this entry, so a word is made pressable once.
function withKnownWords(text, seen) {
  const pieces = [];
  let from = 0;
  for (const found of text.matchAll(KNOWN_PATTERN)) {
    const id = KNOWN[found.slice(1).findIndex(Boolean)][1];
    if (!TERMS[id] || seen.has(id)) continue;
    seen.add(id);
    pieces.push(text.slice(from, found.index), term(id, found[0]));
    from = found.index + found[0].length;
  }
  return [...pieces, text.slice(from)];
}

const root = document.querySelector("main.edge-cases-page");
const state = { ...CLEAR, limit: STEP };
const redraws = []; // one function per piece of the page: it sets that piece from the state
let items = []; // one per entry: the entry, and the things built for it
let matched = []; // the items that match the state right now, in the data's order

const capital = (words) => words.charAt(0).toUpperCase() + words.slice(1);
const problems = (number) => `${count(number)} ${number === 1 ? "problem" : "problems"}`;
const taskName = (task) => (task === NO_TASK ? "Not in a numbered task" : `Task ${task}`);

// ---- The data ----

// One item per entry. `hay` is what the search looks through: the title and the three texts.
function readItems(data) {
  return data.entries.map((entry) => ({
    entry,
    noProof: entry.proof.startsWith(NO_PROOF),
    unchanged: NOTHING.test(entry.what_was_changed),
    hay: [entry.title, entry.what_went_wrong, entry.what_was_changed, entry.proof].join("\n").toLowerCase(),
    mark: null, // its square in the picture
    row: null, // its row in the list
    open: null, // a function that opens the row
  }));
}

// The tasks, in order, each with its items. A task's title is read from the heading of its own
// build log section ("Task 011: ..."), where an entry names one. The entries with no task come last.
function readTasks() {
  const tasks = new Map();
  for (const item of items) {
    const { task, source: from } = item.entry;
    if (!tasks.has(task)) tasks.set(task, { id: task, items: [], title: null, files: new Set() });
    const one = tasks.get(task);
    one.items.push(item);
    one.files.add(from.file);
    const start = `Task ${task}: `;
    if (!one.title && from.heading.startsWith(start)) one.title = from.heading.slice(start.length);
  }
  return [...tasks.values()].sort((a, b) => (a.id === NO_TASK) - (b.id === NO_TASK) || a.id.localeCompare(b.id));
}

// ---- The state ----

function matches(item, words) {
  if (state.group && item.entry.group !== state.group) return false;
  if (state.task && item.entry.task !== state.task) return false;
  if (state.proof === "named" && item.noProof) return false;
  if (state.proof === "none" && !item.noProof) return false;
  if (state.changed === "yes" && item.unchanged) return false;
  if (state.changed === "no" && !item.unchanged) return false;
  return words.every((word) => item.hay.includes(word));
}

// Work out what matches, then set every piece of the page from the state.
function apply() {
  const words = state.text.toLowerCase().split(/\s+/).filter(Boolean);
  matched = items.filter((item) => matches(item, words));
  for (const redraw of redraws) redraw();
}

// A control calls this with what it changes. The list goes back to its first rows.
function change(patch) {
  Object.assign(state, patch, { limit: STEP });
  apply();
}

const isFiltered = () => Boolean(state.text.trim() || state.group || state.task || state.proof || state.changed);

// ---- The top ----

function drawHead(data, tasks) {
  const total = items.length;
  const unchanged = items.filter((item) => item.unchanged).length;
  const realTasks = tasks.filter((task) => task.id !== NO_TASK).length;
  // An entry is written in the task that found the problem, so "not changed" is said of that time.
  const bar = (label, number, kind) => [el("span", { class: "pair-label", text: label }), meter(number / total, kind), el("span", { class: "pair-value", text: count(number) })];
  return el(
    "header",
    { class: "page-head" },
    el(
      "div",
      { class: "head-words" },
      el("p", { class: "eyebrow", text: "agent-ops-harness" }),
      el("h1", { text: "The problems I ran into, written down." }),
      el("p", { class: "lead", text: "Each one says what went wrong, what I changed, and the run, test or doc that proves it, if one is named." }),
    ),
    el(
      "div",
      { class: "head-numbers" },
      el("div", { class: "stat big" }, el("strong", { text: count(total) }), el("span", {}, `bugs, design gaps and smaller notes, written down over the ${count(realTasks)} `, term("task", "numbered tasks"), " of the build")),
      el("div", { class: "pair" }, bar("say what was changed", total - unchanged, ""), bar("not changed at the time", unchanged, "quiet")),
      source({
        file: FILE,
        note: `${data.about} An entry counts as "not changed at the time" when its text under "What I changed" starts with "Nothing was changed", "Not fixed" or words like them, or says the build log names no change for it. Some of those were fixed in a later task, and say so. A proof counts as not named when its text starts with "${NO_PROOF}".`,
      }),
    ),
  );
}

// ---- Start here ----

// The entries taken from under the two headings of the code review. Each opens in place, with the
// same inside as its row in the list. The headings are shown in the review's own words, without
// their section number, with how many problems of this list stand under each.
function drawStart() {
  const lists = START.map((heading) => ({ heading, mine: items.filter((item) => item.entry.source.file === REVIEW && item.entry.source.heading === heading) })).filter((one) => one.mine.length);
  if (!lists.length) return null;
  const shown = lists.flatMap((one) => one.mine);
  const row = (item) => {
    const summary = el("summary", {}, el("span", { class: "entry-title", text: item.entry.title }));
    const details = el("details", { class: "disclosure entry" }, summary);
    // Built on the first press, which comes before the browser opens the row.
    summary.addEventListener("click", () => details.childElementCount === 1 && details.append(drawDetail(item, "Show it in the whole list")));
    return el("li", {}, details);
  };
  return el(
    "section",
    { class: "section start" },
    el(
      "div",
      { class: "section-head" },
      el("span", { class: "plate", text: "01" }),
      el("h2", { text: "Start here" }),
      el("p", { text: `${count(shown.length)} problems from ${DOCS[REVIEW]} (task ${[...new Set(shown.map((item) => item.entry.task))].join(", ")}), to open and read here.` }),
    ),
    el(
      "div",
      { class: "start-lists" },
      lists.map((one) =>
        el(
          "div",
          { class: "start-list" },
          el("p", { class: "eyebrow", text: `${count(one.mine.length)} from "${one.heading.replace(/^\d+\.\s*/, "")}"` }),
          el("ul", { class: "entries" }, one.mine.map(row)),
        ),
      ),
    ),
  );
}

// ---- The picture ----

function drawPicture(data, tasks, listTop) {
  const chart = el("div", { class: "chart", role: "group", "aria-label": "Every problem as one square, by task and by group" });
  chart.style.setProperty("--tasks", tasks.length);
  chart.style.setProperty("--groups", data.groups.length);
  const place = (element, col, row) => {
    element.style.setProperty("--col", col);
    element.style.setProperty("--row", row);
    return element;
  };

  // A row per group: a line under it, and its name as a button at the left.
  const groupButtons = data.groups.map((group, index) => {
    const number = items.filter((item) => item.entry.group === group).length;
    const button = el("button", { type: "button", class: "chart-group", "aria-pressed": "false" }, el("span", { text: capital(groupName(group)) }), el("span", { class: "chip-count", text: count(number) }));
    button.addEventListener("click", () => change({ group: state.group === group ? null : group }));
    chart.append(place(el("div", { class: "chart-band" }), 1, index + 1), place(button, 1, index + 1));
    return button;
  });
  chart.append(place(el("span", { class: "chart-corner", text: "task number" }), 1, data.groups.length + 1));

  // The squares: one per problem, stacked where its task's column meets its group's row.
  tasks.forEach((task, column) => {
    data.groups.forEach((group, row) => {
      const here = task.items.filter((item) => item.entry.group === group);
      if (!here.length) return;
      for (const item of here) item.mark = el("i", { class: item.noProof ? "mark none" : "mark" });
      chart.append(place(el("div", { class: "chart-cell", "aria-hidden": "true" }, here.map((item) => item.mark)), column + 2, row + 1));
    });
  });

  // The line over the picture: what a column is. It follows the pointer and the keyboard, and
  // goes back to the chosen task, or to the tallest column when none is chosen.
  const tallest = tasks.reduce((most, task) => (task.items.length > most.items.length ? task : most));
  const readout = el("p", { class: "readout" });
  const say = (task) => {
    const shown = task ?? tasks.find((one) => one.id === state.task);
    const one = shown ?? tallest;
    readout.replaceChildren(
      shown ? "" : "The tallest column: ",
      el("strong", { text: shown ? taskName(one.id) : taskName(one.id).toLowerCase() }),
      `, ${problems(one.items.length)}. `,
      el("span", { class: "quiet", text: one.title ? `In the build log: "${capital(one.title)}"` : `From ${[...one.files].map(docName).join(" and ")}` }),
    );
  };

  // A column per task: one tall button over its squares, with the task's number at the foot.
  const taskButtons = tasks.map((task, column) => {
    const label = task.id === NO_TASK ? "other" : task.id;
    const button = el("button", { type: "button", class: "chart-task", "aria-pressed": "false", "aria-label": `${taskName(task.id)}: ${problems(task.items.length)}` }, el("span", { text: label }));
    button.addEventListener("click", () => change({ task: state.task === task.id ? null : task.id }));
    for (const name of ["pointerenter", "focus"]) button.addEventListener(name, () => say(task));
    for (const name of ["pointerleave", "blur"]) button.addEventListener(name, () => say(null));
    chart.append(place(button, column + 2, 1));
    return button;
  });

  const legend = el(
    "ul",
    { class: "legend" },
    el("li", {}, el("i", { class: "mark" }), "names a run, a test or a doc that proves what it says"),
    el("li", {}, el("i", { class: "mark none" }), "names none"),
    el("li", {}, el("i", { class: "mark", "data-off": true }), "filtered out"),
  );
  const read = el("button", { type: "button", class: "quiet-button read" });
  read.addEventListener("click", () => listTop().scrollIntoView());

  redraws.push(() => {
    const lit = new Set(matched);
    for (const item of items) item.mark.toggleAttribute("data-off", !lit.has(item));
    groupButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(data.groups[index] === state.group)));
    taskButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(tasks[index].id === state.task)));
    say(null);
    read.replaceChildren(isFiltered() ? `Read these ${count(matched.length)}` : `Read all ${count(matched.length)}`, icon("arrow-down"));
    read.disabled = matched.length === 0;
  });

  return el(
    "section",
    { class: "section picture" },
    el(
      "div",
      { class: "section-head" },
      el("span", { class: "plate", text: "02" }),
      el("h2", { text: "The whole list, in one picture" }),
      el("p", { text: "Each square is one problem, and each column is one numbered task of the build, in order. Press a column or a group to filter the list." }),
    ),
    readout,
    el("div", { class: "scroll-x" }, chart),
    el("div", { class: "under-chart" }, legend, read),
  );
}

// ---- The list ----

// The inside of an opened row: the three texts as they are, then where the entry is taken from.
// `linkWords` are the words on the link to the entry's own address, which is its row in the list.
function drawDetail(item, linkWords = "Link to this entry") {
  const { entry } = item;
  const seen = new Set(); // the known words already made pressable in this entry
  const part = (label, text, gap = false, more = null) => el("div", { class: gap ? "part gap" : "part" }, el("dt", { class: "eyebrow", text: label }), el("dd", {}, withKnownWords(text, seen)), more);
  // Where a proof names a doc whose data this site shows, a link leads to it.
  const shown = SHOWN_HERE.filter(([pattern]) => pattern.test(entry.proof)).map(([, href, name]) => el("a", { href, text: name }));
  const here = shown.length ? el("dd", { class: "shown-here" }, "On this site: ", shown.flatMap((one, index) => (index ? [", ", one] : [one]))) : null;
  const today = TODAY.filter(([pattern]) => pattern.test(entry.title)).map(([, href, words]) => el("dd", { class: "shown-here" }, "On this site: ", el("a", { href, text: words })));
  const parts = el("dl", { class: "parts" }, part("The problem", entry.what_went_wrong), part("What I changed", entry.what_was_changed, false, today), part("The proof", entry.proof, item.noProof, here));
  // The known words of the title that the three texts did not already make pressable.
  const inTitle = withKnownWords(entry.title, seen).filter((piece) => typeof piece !== "string");
  const link = el("a", { href: `#${entry.id}` }, icon("link"), linkWords);
  // The link's address would do this by itself, but not on a second press of the same link.
  link.addEventListener("click", () => location.hash === `#${entry.id}` && openFromAddress());
  return el(
    "div",
    { class: "disclosure-body" },
    parts,
    inTitle.length ? el("p", { class: "title-words" }, "In the title: ", inTitle.flatMap((one, index) => (index ? [", ", one] : [one]))) : null,
    el(
      "p",
      { class: "entry-source" },
      el("span", { text: `The source: ${docName(entry.source.file)}, under "${entry.source.heading}"${DOCS[entry.source.file] ? ` (its file is ${entry.source.file})` : ""}` }),
      link,
    ),
  );
}

// One row. It is a kit .disclosure, so it opens the way everything else on the site opens.
function drawRow(item) {
  const { entry } = item;
  const summary = el(
    "summary",
    {},
    el("span", { class: "entry-title", text: entry.title }),
    el(
      "span",
      { class: "entry-meta" },
      tag(groupName(entry.group)),
      el("span", { class: "entry-task", text: entry.task === NO_TASK ? "no task" : `task ${entry.task}` }),
      el("span", { class: "entry-gaps" }, item.unchanged ? el("span", { class: "tag gap", text: "not changed then" }) : null, item.noProof ? el("span", { class: "tag gap", text: "no proof named" }) : null),
    ),
  );
  const details = el("details", { class: "disclosure entry" }, summary);
  const build = () => {
    if (details.childElementCount === 1) details.append(drawDetail(item));
  };
  // A press on the summary comes before the browser opens the row, so the inside is ready in time.
  summary.addEventListener("click", () => {
    if (details.open) return;
    build();
    history.replaceState(null, "", `#${entry.id}`);
  });
  item.open = () => {
    build();
    details.open = true;
  };
  item.row = el("li", { id: entry.id }, details);
  return item.row;
}

// Put the counts into a row of chips made by the kit.
function addCounts(row, numbers) {
  [...row.children].forEach((button, index) => button.append(el("span", { class: "chip-count", text: count(numbers[index]) })));
}

function drawList(data) {
  const total = items.length;
  const none = items.filter((item) => item.noProof).length;
  const unchanged = items.filter((item) => item.unchanged).length;
  const inGroup = (group) => items.filter((item) => item.entry.group === group);

  const search = searchBox({ label: "Search the problems", placeholder: "A word, like timeout", onInput: (text) => change({ text }) });
  const input = search.querySelector("input");

  const groupChips = chips(["All", ...data.groups.map((group) => capital(groupName(group)))], (index) => change({ group: index ? data.groups[index - 1] : null }));
  addCounts(groupChips, [total, ...data.groups.map((group) => inGroup(group).length)]);
  groupChips.setAttribute("aria-label", "Group");

  const proofs = [null, "named", "none"];
  const proofChips = chips(["All", "With a named proof", "No proof named"], (index) => change({ proof: proofs[index] }));
  addCounts(proofChips, [total, total - none, none]);
  proofChips.setAttribute("aria-label", "Proof");

  const changes = [null, "yes", "no"];
  const changeChips = chips(["All", "Says what was changed", "Not changed at the time"], (index) => change({ changed: changes[index] }));
  addCounts(changeChips, [total, total - unchanged, unchanged]);
  changeChips.setAttribute("aria-label", "What I changed");

  const press = (row, chosen) => [...row.children].forEach((button, index) => button.setAttribute("aria-pressed", String(index === chosen)));
  const filter = (label, row) => el("div", { class: "filter" }, el("span", { class: "eyebrow", text: label }), row);

  // "42 of 348 problems", and one button that takes every filter off.
  const tally = el("p", { class: "tally", role: "status" });
  const clear = el("button", { type: "button", class: "quiet-button", text: "Clear the search and filters" });
  clear.addEventListener("click", () => change(CLEAR));

  // The rows, under a heading per group. They are in the data's order, which is by group.
  const sections = data.groups.map((group) => {
    const mine = inGroup(group);
    const number = el("span", { class: "group-count" });
    const section = el("section", { class: "group" }, el("h3", {}, capital(groupName(group)), number), el("ul", { class: "entries" }, mine.map(drawRow)));
    return { mine, number, section };
  });

  // When nothing matches.
  const emptyWords = el("p", { class: "quiet" });
  const emptyClear = el("button", { type: "button", class: "quiet-button", text: "Clear the search and filters" });
  emptyClear.addEventListener("click", () => {
    change(CLEAR);
    input.focus();
  });
  const empty = el("div", { class: "empty" }, icon("search"), el("h3", { text: "Nothing matches." }), emptyWords, emptyClear);

  // "Show more", when more rows match than are shown.
  const more = el("button", { type: "button", class: "quiet-button" });
  const all = el("button", { type: "button", class: "quiet-button" });
  const moreRow = el("p", { class: "more" }, more, all);
  const showMore = (limit) => {
    const first = matched[state.limit];
    state.limit = limit;
    apply();
    first?.row.querySelector("summary").focus({ preventScroll: true }); // the keyboard goes to the first new row
  };
  more.addEventListener("click", () => showMore(state.limit + STEP));
  all.addEventListener("click", () => showMore(matched.length));

  redraws.push(() => {
    if (input.value !== state.text) input.value = state.text;
    press(groupChips, state.group ? data.groups.indexOf(state.group) + 1 : 0);
    press(proofChips, proofs.indexOf(state.proof));
    press(changeChips, changes.indexOf(state.changed));

    const lit = new Set(matched);
    const shown = new Set(matched.slice(0, state.limit));
    for (const item of items) item.row.hidden = !shown.has(item);
    for (const { mine, number, section } of sections) {
      const hits = mine.filter((item) => lit.has(item)).length;
      section.hidden = !mine.some((item) => shown.has(item));
      number.textContent = hits === mine.length ? count(hits) : `${count(hits)} of ${count(mine.length)}`;
    }

    tally.replaceChildren(el("strong", { text: count(matched.length) }), ` of ${problems(total)}${state.task ? `, ${state.task === NO_TASK ? "" : "in "}${taskName(state.task).toLowerCase()}` : ""}${state.changed === "no" ? ". Some of these were fixed in a later task, and their text says so." : ""}`);
    clear.hidden = !isFiltered();

    empty.hidden = matched.length > 0;
    const typed = state.text.trim();
    emptyWords.textContent = `${typed ? `No problem has "${typed}" in its title or its three texts` : "No problem is left"}${state.group || state.task || state.proof || state.changed ? " with the filters that are on." : "."}`;

    const left = matched.length - state.limit;
    moreRow.hidden = left <= 0;
    more.textContent = `Show ${count(Math.min(STEP, left))} more`;
    all.textContent = `Show all ${count(matched.length)}`;
    all.hidden = left <= STEP;
  });

  const top = el("div", { class: "tally-row" }, tally, clear);
  const section = el(
    "section",
    { class: "section" },
    el(
      "div",
      { class: "section-head" },
      el("span", { class: "plate", text: "03" }),
      el("h2", { text: "Search and read" }),
      el("p", { text: "Press a row to open it: the problem, what I changed, and the proof." }),
    ),
    el("div", { class: "controls" }, search, filter("What I changed", changeChips), filter("Proof", proofChips), filter("Group", groupChips)),
    top,
    empty,
    el("div", { class: "groups" }, sections.map((one) => one.section)),
    moreRow,
    el("p", { class: "note-line", text: `The words are the project's own, from the doc and heading each entry names. ${problems(unchanged)} were not changed at the time, and some of those say that a later task fixed them.` }),
  );
  return { section, top };
}

// ---- An entry's address ----

// Open the entry named after "#" in the address, and scroll to it. If the filters hide it, they come off.
function openFromAddress() {
  let id = "";
  try {
    id = decodeURIComponent(location.hash.slice(1));
  } catch {
    return; // not an address this page made
  }
  const item = items.find((one) => one.entry.id === id);
  if (!item) return;
  if (!matched.includes(item)) change(CLEAR);
  if (matched.indexOf(item) >= state.limit) {
    state.limit = matched.indexOf(item) + 1;
    apply();
  }
  item.open();
  // The web fonts change the height of the rows a little when they arrive. Scrolling waits for
  // them, so the entry is where the scroll ends. (Later on they are there, and it scrolls at once.)
  document.fonts.ready.then(() => item.row.scrollIntoView());
}

// ---- The page ----

async function draw() {
  const data = await getJson(FILE);
  items = readItems(data);
  const tasks = readTasks();
  const list = drawList(data);
  root.append(...[drawHead(data, tasks), drawStart(), drawPicture(data, tasks, () => list.top), list.section].filter(Boolean));
  apply();
  openFromAddress();
  window.addEventListener("hashchange", openFromAddress);
}

draw().then(markReady, showProblem);
