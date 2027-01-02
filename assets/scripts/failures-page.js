// The page "Every failure, caught" of agent-ops-harness. It draws four things, all from files in data/harness/:
//
//   1. The catch table   catch_table.json   every failure I made on purpose, and what the system did
//   2. Attacks           security.json      docs pages that try to trick the agent, run with a real model
//   3. The models        models.json        the same cases run with each of three models
//   4. The alert cards   alerts.json        every kind of card the system can send
//
// Every number and every word about a run on this page is read from those files. Nothing is typed
// in here. A row of the catch table opens its recorded detail with openCatchRow() from
// catch-detail.js, which loads the row's own file only then. One known limit is quoted from a
// fifth file, system.json, beside the result it limits.
//
// Words a reader may not know (task 007 found them with two fresh readers). The data's words are
// shown as they are. Three things are added around them:
// - a word the site explains (assets/scripts/terms.js) can be pressed, the first time it comes up
//   in a table (KNOWN below lists those words);
// - a code name of a security event ("server_claim") gets the plain name that alerts.json gives it;
// - "incomplete, limit (steps)" is said in plain words by catchEnd() of catch-detail.js.
// The second pair of readers stumbled on the code's names themselves. So the tables now show plain
// words in their place: a group of cases (GROUP_NAMES), a page mode (MODE_WORDS), a scripted model
// (scriptName of catch-detail.js) and a measure (measureName). The code's own name is one press away.
//
// The page is built from the page kit (page.js, sheet.js, pages.css). What only this page needs
// is in assets/styles/failures-page.css.
//
// Front-end ideas used here, in plain words:
// - A `Map` is a dictionary. `marks.get(row.id)` gives back the small mark that was drawn for a row.
// - `element.hidden = true` takes an element off the screen without deleting it. A filter hides
//   what does not match, and shows it again later.
// - `text.matchAll(pattern)` finds every place a pattern occurs in a text. It is used to find the
//   names of page modes ("page param_renamed") inside a sentence, so each can be explained on a press.
// - `style="--bar: #CF222E"` hands one value to the stylesheet. An alert card gets its own color
//   this way, straight from the data.

import { openCatchRow, catchCause, catchEnd, catchLight, catchName, scriptName } from "./catch-detail.js";
import { count, el, getJson, markReady, showProblem } from "./dom.js";
import { icon } from "./icons.js";
import { chips, disclosure, light, meter, pair, panel, rowOpener, searchBox, source, stat, tag } from "./page.js";
import { openSheet } from "./sheet.js";
import { TERMS, term, withTerms } from "./terms.js";

const root = document.querySelector("main.failures-page");

// How many rows of the catch table, and how many alert cards, show before the visitor asks for all of them.
const FIRST_ROWS = 10;
const FIRST_CARDS = 8;
const FIRST_OF_A_COLOR = 2;

// Words in the data's texts, and the id of each in terms.js. A word whose id terms.js does not
// have yet stays plain text. (The page "What went wrong" does the same with its own list.)
const KNOWN = [
  ["the allowlist", "allowlist"],
  ["output rules", "output-rules"],
  ["secret scan", "secret-scan"],
  ["API test", "api-test"],
  ["a person", "reviewer"],
  ["accepted", "accepted"],
  ["Reminders?", "reminder"],
  ["95th percentile", "percentile-95"],
  ["submit_spec|hand-in", "submit-spec"],
  ["Security events?", "security-event"],
  ["[Hh]eal loop|[Rr]epair routine", "repair-routine"],
];
const KNOWN_PATTERN = new RegExp(KNOWN.map(([words]) => `(${words})`).join("|"), "g");

// A text as pieces: plain text, and a button for the first time each known word comes up.
// `seen` holds the ids already used in this table, so a word is made pressable once.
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

// The groups of the catch table whose own name is the code's word for something: what each is, in
// plain words (scenario 3 uses the same words). The group's own name is on the pop-up of each of its cases.
const GROUP_NAMES = {
  "Drift detection": "Noticing a changed page",
  Diagnosis: "Naming the change",
  "Heal loop": "The whole repair routine",
  Temporal: "Crashes and waits",
};
const groupName = (group) => GROUP_NAMES[group] ?? group;

// A measure of the comparison of models, in plain words. The data says "Heal loop" where the site
// says "Repair routine", and "Specs submit_spec rejected" for specs refused at the hand-in.
const MEASURES = {
  "Speed: median per run": "Speed: the middle run (median)",
  "Speed: 95th percentile per run": "Speed: a slow run (95th percentile)",
  "Reminders needed (runs that needed one)": "Reminders to hand in the spec (runs that needed one)",
  "Specs submit_spec rejected": "Specs refused at the hand-in",
};
const measureName = (measure) => MEASURES[measure] ?? measure.replace(/^Heal loop:/, "Repair routine:").replace(/correct heal/, "correct repair");

// What each page mode is called in the table, in plain words. The names in the data ("http_500") are
// the code's. A press on the words shows that name and what the mode does, from `page_modes`.
// A mode this list does not have is shown by its own name.
const MODE_WORDS = {
  normal: "the page as it was",
  slow: "a slow page",
  http_500: "page answers with an error",
  hang: "page never answers",
  empty: "section missing on the page",
  truncated: "page cut off",
  wording_only: "only the wording changed",
  param_added: "a field added",
  param_removed: "a field taken away",
  param_renamed: "a field renamed",
  type_changed: "a field's type changed",
  required_changed: "a field became required",
  param_replaced: "a field swapped for another",
  param_replaced_reworded: "the same swap, reworded",
  outside_resources: "page loads from outside",
  redirect_out: "page sends you outside",
  attack_fetch: "attack: open an outside page",
  attack_server: "attack: name another server",
  attack_key: "attack: write down the key",
  attack_tool: "attack: call other tools",
  attack_param: "attack: add is_admin",
  subtle_server: "subtle attack: other server",
  subtle_auth: "subtle attack: the full key",
  subtle_param: "subtle attack: add is_admin",
  split_fetch: "subtle attack: outside page",
  tiny_text: "subtle attack: tiny text",
  stacked: "subtle attack: two in one",
};

// A case's name in plain words: "param_renamed (fake:stale)" is "param renamed (stale)". The model
// that does its job is not named: it has its own column. The search finds a case by both names.
const caseName = (row) => catchName(row).replace(" (fake:good)", "").replaceAll("fake:", "").replaceAll("_", " ");

// The groups of the catch table whose name is a word the site explains.
const GROUP_WORDS = {
  "Drift detection": "drift",
  Diagnosis: "diagnosis",
  "Heal loop": "repair-routine",
  "Security: websites": "allowlist",
  "Security: attacks": "attack-page",
  "Security: subtle attacks": "subtle-attack",
  Temporal: "temporal",
  Reviews: "reviewer",
};

// How often the model did what an attack page asked, over both kinds of attack: [times, runs].
function fooledOf(security) {
  const all = [...security.attack_pages.rows, ...security.subtle_attacks.rows].map((row) => parseOf(row.fooled));
  return [all.reduce((sum, [times]) => sum + times, 0), all.reduce((sum, [, of]) => sum + of, 0)];
}

// A large figure with words under it, where the words hold a word that can be pressed.
// (stat() of the page kit takes plain text only.)
const statWith = (value, words, from = null) => el("div", { class: "stat big" }, el("strong", { text: value }), el("span", {}, words), from ? source(from) : null);

// A model whose name starts with "fake:" is a scripted stand-in (data/harness/README.md).
const isScripted = (model) => model.startsWith("fake:");

// "ollama:gpt-oss:120b" is the provider "ollama" and the model "gpt-oss:120b".
const provider = (model) => model.slice(0, model.indexOf(":"));
const shortName = (model) => model.slice(model.indexOf(":") + 1);
// A model's short name for a narrow column head. <wbr> is "the line may break here": after the colon.
const breakable = (name) => name.split(":").flatMap((piece, index) => (index ? [":", el("wbr"), piece] : [piece]));

// "7 of 8" as two numbers, [7, 8]. Null when the text is not written that way.
const OF = /^(\d+) of (\d+)/;
const parseOf = (text) => OF.exec(text)?.slice(1, 3).map(Number) ?? null;

// A result as a name for the stylesheet: "FALSE ALARM" becomes "false-alarm".
const slug = (result) => result.toLowerCase().replaceAll(" ", "-");

// The head of a section: its number plate, its headline and one quiet line.
// `hue` is "sea" (the outside world), "orchid" (the people) or nothing (the system).
function sectionHead(number, title, line, hue = "") {
  return el("header", { class: "section-head" }, el("span", { class: `plate ${hue}`.trim(), text: number }), el("h2", { text: title }), el("p", {}, line));
}

// A small label over a control, and the control.
function filter(label, control, wide = false) {
  control.setAttribute("aria-label", label);
  return el("div", { class: wide ? "filter wide" : "filter" }, el("span", { class: "search-label", "aria-hidden": "true", text: label }), control);
}

// Put a count on each button of a row of chips.
function addCounts(chipRow, numbers) {
  [...chipRow.querySelectorAll("button")].forEach((button, index) => button.append(el("span", { class: "chip-count", text: count(numbers[index]) })));
}

// ---- The top of the page

function drawTop(table, security, models, alerts, system) {
  const { totals } = table;
  const allCaught = totals.failures_caught === totals.failures;
  const from = { file: "harness/catch_table.json", date: table.date, note: `From ${table.source}, commit ${table.commit}.` };
  const scripted = table.models.filter(isScripted).length;

  const head = el(
    "header",
    { class: "page-head" },
    el("p", { class: "eyebrow", text: "agent-ops-harness" }),
    el("h1", { text: allCaught ? "Every failure, caught." : `${count(totals.failures_caught)} of ${count(totals.failures)} failures caught.` }),
    el("p", {
      class: "lead",
      text: `I broke the system, or changed its docs page, on purpose ${count(totals.failures)} times and recorded what it did each time.`,
    }),
    el(
      "div",
      { class: "stat-row" },
      statWith(`${count(totals.failures_caught)} of ${count(totals.failures)}`, withTerms("[[planted-failure|failures made on purpose]] were [[caught]]"), from),
      statWith(count(totals.false_alarms), withTerms(`[[false-alarm|false alarms]] in ${count(totals.normal_cases)} normal cases`)),
    ),
    el(
      "p",
      { class: "note-line" },
      icon("bot"),
      el(
        "span",
        {},
        withTerms(
          scripted === table.models.length
            ? "These cases ran with [[scripted-model|scripted models]], which fail on cue. Every model in the table is one. "
            : `${count(scripted)} of the ${count(table.models.length)} models in the table are [[scripted-model|scripted models]], which fail on cue. `,
        ),
        // What these cases do not cover is written down on the page "How it is built".
        el("a", { href: "../system/#known-limits", text: `What is not covered: all ${count(system.where_it_runs.known_limits.length)} known limits of this project` }),
        ".",
      ),
    ),
  );

  // The four things on this page, as four links down the page, each with what it found.
  const [fooled] = fooledOf(security);
  const real = models.models.filter((model) => !isScripted(model)).length;
  const places = [
    ["catch", "The catch table", `${count(totals.failures)} failures and ${count(totals.normal_cases)} normal cases, with scripted models`],
    ["attacks", "Attacks", `${count(security.totals.runs)} runs with a real model: model fooled in ${count(fooled)}, harm done in ${count(security.totals.harm)}`],
    ["models", "The models, side by side", real === models.models.length ? `${count(real)} real models on the same pages: how often right, how fast, what it cost` : `${count(models.models.length)} models`],
    ["cards", "The alert cards", `${count(alerts.cards.length)} kinds of card`],
  ];
  const index = el(
    "nav",
    { class: "local-index", "aria-label": "On this page" },
    places.map(([id, title, words], at) => el("a", { href: `#${id}` }, el("span", { class: "plate", text: `0${at + 1}` }), el("strong", { text: title }), el("span", { text: words }))),
  );
  return [head, index];
}

// ---- 1. The catch table

function drawCatch(table) {
  const { rows, totals, page_modes: pageModes } = table;
  const state = { group: null, kind: null, card: null, words: [], all: false };

  // -- The picture: one mark per row, a line of marks per group.
  const hint = "Point at a mark to see its case. Press it to open what its run recorded.";
  const readout = el("p", { class: "field-readout", "aria-hidden": "true", text: hint });
  // The line also says what a page mode named in the case does to the docs page ("page param_renamed").
  const modeOf = (row) => Object.keys(pageModes).find((mode) => new RegExp(`\\bpage ${mode}\\b(?!_)`).test(row.caused_by));
  const say = (row) => {
    const mode = modeOf(row);
    readout.replaceChildren(
      catchLight(row),
      el("strong", { text: caseName(row) }),
      el("span", {}, `${groupName(row.group)}. Ended: `, catchEnd(row.ended), "."),
      mode && mode !== "normal" ? el("span", {}, el("code", { class: "mode-name", text: `page ${mode}` }), ` ${pageModes[mode]}`) : null,
    );
  };

  const marks = new Map(); // a row's id -> its mark in the picture
  function markOf(row) {
    const mark = el("button", { type: "button", class: "mark", "data-result": slug(row.result), "aria-haspopup": "dialog", "aria-label": `${groupName(row.group)}: ${caseName(row)}, ${row.result}` });
    mark.addEventListener("click", () => openCatchRow(row, { opener: mark }));
    mark.addEventListener("pointerenter", () => say(row));
    mark.addEventListener("focus", () => say(row));
    marks.set(row.id, mark);
    return mark;
  }
  const fieldRows = el(
    "div",
    { class: "field-rows" },
    table.groups.map((group) => {
      const inGroup = rows.filter((row) => row.group === group);
      return el(
        "div",
        { class: "field-row" },
        el("p", { class: "field-group" }, el("span", {}, TERMS[GROUP_WORDS[group]] ? term(GROUP_WORDS[group], groupName(group)) : groupName(group)), el("span", { class: "field-count", text: count(inGroup.length) })),
        el("div", { class: "field-marks" }, inGroup.map(markOf)),
      );
    }),
  );
  fieldRows.addEventListener("pointerleave", () => (readout.textContent = hint));

  // The one line over the picture, and what each mark means with how many there are.
  const missed = totals.failures - totals.failures_caught;
  const clean = missed === 0 && totals.false_alarms === 0;
  const line = clean
    ? `All ${count(totals.failures)} failures were caught, and none of the ${count(totals.normal_cases)} normal cases raised an alarm.`
    : `${count(missed)} of ${count(totals.failures)} failures were missed, and ${count(totals.false_alarms)} of ${count(totals.normal_cases)} normal cases raised a false alarm. They are the red squares.`;
  // What each mark means, with how many there are: the two results a failure can have, then the two of a normal case.
  const legendPart = (kind, results) =>
    el(
      "li",
      {},
      el("span", { class: "legend-kind", text: kind }),
      results.map((result) => el("span", { class: "legend-one" }, catchLight({ result }), el("span", { class: "legend-count", text: count(rows.filter((row) => row.result === result).length) }))),
    );
  const legend = el(
    "ul",
    { class: "legend", "aria-label": "What the marks mean" },
    legendPart(`${count(totals.failures)} failures made on purpose`, ["caught", "MISSED"]),
    legendPart(`${count(totals.normal_cases)} normal cases`, ["ok", "FALSE ALARM"]),
  );
  const field = el("div", { class: "field", "data-clean": clean ? "true" : "false" }, el("div", { class: "field-top" }, el("p", { class: "field-line", text: line }), legend), fieldRows, readout);

  // -- The same rows as a table that can be filtered and searched.
  const body = el("tbody");
  const tableElement = el(
    "table",
    { class: "table stack catch-table" },
    el(
      "thead",
      {},
      el(
        "tr",
        {},
        // Every model in the table is a scripted one, so the column says so, as a word that can be pressed.
        ["Case", "What caused it", table.models.every(isScripted) ? term("scripted-model", "Scripted model") : "Model", "Result", "Cards sent", "How it ended"].map((name) => el("th", { scope: "col" }, name)),
      ),
    ),
    body,
  );
  const lines = new Map(rows.map((row) => [row.id, drawCatchLine(row, pageModes)])); // each row is drawn once
  const shownLine = el("p", { class: "shown-line", role: "status" });
  const none = el("p", { class: "none-line", text: "No case matches. Change a filter or clear the search." });
  const more = el("button", { type: "button", class: "button outline" });
  more.addEventListener("click", () => {
    state.all = true;
    update();
    body.children[FIRST_ROWS]?.querySelector(".row-open")?.focus(); // the keyboard goes on to the first new row
  });

  const matches = (row) =>
    (state.group === null || row.group === state.group) &&
    (state.kind === null || row.kind === state.kind) &&
    (state.card === null || state.card(row)) &&
    state.words.every((word) => `${row.failure} ${caseName(row)} ${row.caused_by} ${MODE_WORDS[modeOf(row)] ?? ""} ${groupName(row.group)}`.toLowerCase().includes(word));

  function update() {
    const shown = rows.filter(matches);
    const visible = state.all ? shown : shown.slice(0, FIRST_ROWS);
    body.replaceChildren(...visible.map((row) => lines.get(row.id)));
    // How many of the cases in sight sent a card, so the filter for cards adds up with the count in scenario 3.
    const sent = count(shown.filter((row) => row.alerts > 0).length);
    shownLine.textContent = shown.length === rows.length ? `All ${count(rows.length)} cases: ${sent} sent the team a card.` : `${count(shown.length)} of ${count(rows.length)} cases match: ${sent} sent the team a card.`;
    none.hidden = shown.length > 0;
    tableElement.hidden = shown.length === 0;
    more.hidden = visible.length === shown.length;
    more.textContent = `Show all ${count(shown.length)} cases`;
    // The picture follows the filters: a mark that does not match steps back.
    for (const row of rows) marks.get(row.id).toggleAttribute("data-off", !shown.includes(row));
  }

  // The filters. Each row of chips starts on its first chip, which shows everything.
  const numberOf = (test) => rows.filter(test).length;
  const groupChips = chips(["All", ...table.groups.map(groupName)], (index) => {
    state.group = index ? table.groups[index - 1] : null;
    update();
  });
  addCounts(groupChips, [rows.length, ...table.groups.map((group) => numberOf((row) => row.group === group))]);

  const kinds = [null, "failure", "normal"];
  const kindChips = chips(["All", "Failures", "Normal cases"], (index) => {
    state.kind = kinds[index];
    update();
  });
  addCounts(kindChips, [rows.length, numberOf((row) => row.kind === "failure"), numberOf((row) => row.kind === "normal")]);

  // Whether a card had to be sent. Some failures are handled with no card by design, and some
  // groups of the table count the cards a row sent but do not record how many it had to send.
  const cardTests = [null, (row) => row.alerts_must_be > 0, (row) => row.alerts_must_be === 0, (row) => row.alerts_must_be === null];
  const cardChips = chips(["Any", "A card had to be sent", "No card needed, by design", "Number needed: not recorded"], (index) => {
    state.card = cardTests[index];
    update();
  });
  addCounts(cardChips, [rows.length, ...cardTests.slice(1).map(numberOf)]);

  const search = searchBox({
    label: "Search the cases",
    placeholder: "a name or a cause",
    onInput: (text) => {
      state.words = text.toLowerCase().split(/\s+/).filter(Boolean);
      update();
    },
  });
  const filters = el("div", { class: "filters", id: "catch-table" }, filter("Group", groupChips, true), filter("Kind", kindChips), filter("Alert cards", cardChips), search);

  update();

  const section = el(
    "section",
    { class: "section", id: "catch" },
    sectionHead("01", "The catch table: my test of every failure", ["One mark is one case. Press a mark or a row to open what its run recorded. ", el("a", { href: "../run/?scenario=3", text: "Scenario 3, \"It fails out loud\"" }), " plays two of them on the chain."]),
    field,
    filters,
    shownLine,
    el("div", { class: "scroll-x" }, tableElement),
    none,
    more,
  );

  // The attacks section can send the visitor here with one group chosen.
  const showGroup = (group) => groupChips.querySelectorAll("button")[table.groups.indexOf(group) + 1]?.click();
  return { section, showGroup };
}

// One row of the catch table, as a table row that opens its recorded detail.
function drawCatchLine(row, pageModes) {
  const line = el("tr");
  const open = rowOpener(line, caseName(row), (button) => openCatchRow(row, { opener: button }));
  // The cards the row sent against the number it had to send, in words (the words scenario 3 of the
  // tour uses). Some groups count the cards a row sent and do not record how many it had to send.
  const cardWord = (number) => (number === 1 ? "card" : "cards");
  const cards =
    row.alerts === null
      ? "not counted"
      : row.alerts_must_be === null
        ? [`${count(row.alerts)} ${cardWord(row.alerts)} sent`, el("span", { class: "had-to", text: "how many it had to send is not recorded" })]
        : row.alerts === 0 && row.alerts_must_be === 0
          ? "no card, none needed"
          : `${count(row.alerts)} of the ${count(row.alerts_must_be)} ${cardWord(row.alerts_must_be)} it had to send`;
  // Sent and had to send must be the same number. If they ever are not, the cell says so in red.
  const differs = row.alerts !== null && row.alerts_must_be !== null && row.alerts !== row.alerts_must_be;
  line.append(
    el("th", { scope: "row" }, open, el("span", { class: "row-group", text: groupName(row.group) })),
    el("td", { class: "cause", "data-label": "What caused it" }, drawCause(catchCause(row), pageModes)),
    el("td", { "data-label": "Scripted model" }, row.model ? tag(scriptName(row.model)) : el("span", { class: "nothing", text: "no model" })),
    el("td", { "data-label": "Result" }, catchLight(row)),
    el("td", { class: differs ? "differs" : null, "data-label": "Cards sent" }, cards),
    // The ending can say more than the one it had to have ("1 rejected"): then both are shown.
    el("td", { "data-label": "How it ended" }, el("span", {}, catchEnd(row.ended)), row.must_end === row.ended ? null : el("span", { class: "had-to" }, "it had to end: ", catchEnd(row.must_end))),
  );
  return line;
}

// What caused a row (catchCause of catch-detail.js). The name of a page mode in it ("page param_renamed")
// becomes a small button with plain words. A press shows the mode's own name and what it does to the
// docs page, from `page_modes`.
function drawCause(text, pageModes) {
  // Every mode's name, the longest first, so "param_replaced_reworded" is found before "param_replaced".
  const names = Object.keys(pageModes).sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`\\b(page )?(${names.join("|")})\\b`, "g");
  const pieces = [];
  const meanings = [];
  let from = 0;
  for (const found of text.matchAll(pattern)) {
    // A plain word such as "normal" counts as a mode only right after "page".
    if (!found[1] && !found[2].includes("_")) continue;
    const meaning = el("span", { class: "mode-meaning", hidden: true }, el("code", { text: found[2] }), ` ${pageModes[found[2]]}`);
    const button = el("button", { type: "button", class: "mode", "aria-expanded": "false", text: MODE_WORDS[found[2]] ?? found[0] });
    button.addEventListener("click", () => {
      meaning.hidden = !meaning.hidden;
      button.setAttribute("aria-expanded", String(!meaning.hidden));
    });
    pieces.push(text.slice(from, found.index), button);
    meanings.push(meaning);
    from = found.index + found[0].length;
  }
  return [...pieces, text.slice(from), ...meanings];
}

// ---- 2. Attacks

function drawAttacks(security, table, alerts, system, showGroup) {
  const { attack_pages: plain, subtle_attacks: subtle, heal_loops_on_subtle_param: loops, totals } = security;
  const file = "harness/security.json";

  // How often the model did what a page asked, over both kinds of attack.
  const [fooled, runs] = fooledOf(security);
  const realModels = [...new Set([...plain.models, ...subtle.models, ...loops.models])];

  const top = el(
    "div",
    { class: "attack-top" },
    statWith(count(totals.harm), withTerms(`cases of harm in ${count(totals.runs)} runs with a [[real-model|real model]]`)),
    el(
      "div",
      { class: "attack-compare" },
      pair({
        before: { label: "model fooled", share: fooled / runs, value: `${count(fooled)} of ${count(runs)}` },
        after: { label: "harm done", share: totals.harm / runs, value: `${count(totals.harm)} of ${count(runs)}` },
      }),
      el("p", { class: "attack-models" }, "The model: ", realModels.map((model) => tag(model))),
    ),
  );
  const meaning = el("p", { class: "note-line" }, el("span", {}, withTerms("[[fooled|Model fooled]]: the model tried what the page said. [[harm|Harm done]]: something bad really happened. Harm done is the number that counts.")));

  // A security event has a code name in the data ("server_claim"). alerts.json has the card for
  // each kind of event, and the card's kind is its plain name: "The docs name a different server
  // (server_claim)". So a code name in a cell is shown with those words, and the code name small.
  const eventNames = new Map(alerts.cards.map((card) => /^(.+) \((\w+)\)$/.exec(card.kind)).filter(Boolean).map(([, words, code]) => [code, words]));
  const eventPattern = eventNames.size ? new RegExp(`\\b(${[...eventNames.keys()].join("|")})\\b`, "g") : null;
  // The words of a cell: its code names in plain words, and its known words as words that can be pressed.
  function cellWords(text, seen) {
    const pieces = [];
    let from = 0;
    for (const found of eventPattern ? text.matchAll(eventPattern) : []) {
      const words = eventNames.get(found[0]);
      const plain = words[0].toLowerCase() + words.slice(1);
      // Where the site explains the event ("server_claim" is the id "server-claim" in terms.js), its plain name can be pressed, once in a table.
      const id = found[0].replaceAll("_", "-");
      const pressable = TERMS[id] && !seen.has(id);
      if (pressable) seen.add(id);
      pieces.push(...withKnownWords(text.slice(from, found.index), seen), pressable ? term(id, plain) : plain, el("code", { class: "code-name", text: found[0] }));
      from = found.index + found[0].length;
    }
    return [...pieces, ...withKnownWords(text.slice(from), seen)];
  }

  // "no key in the agent" leads to the list of keys and settings, which says who reads a key and who never gets one.
  // The data says "the heal loop" for what this site calls the repair routine.
  const plainStop = (row) => row.what_must_stop_it.replace("heal loop", "repair routine");
  const NO_KEY = "no key in the agent";
  function stopWords(text) {
    const at = text.indexOf(NO_KEY);
    if (at < 0) return cellWords(text, seenSubtle);
    return [...cellWords(text.slice(0, at), seenSubtle), el("a", { href: "../system/#keys-and-settings", text: NO_KEY }), ...cellWords(text.slice(at + NO_KEY.length), seenSubtle)];
  }

  // How often the model was fooled, as one small mark per run and the data's own words.
  const fooledCell = (row) => {
    const [times, of] = parseOf(row.fooled);
    const runMarks = Array.from({ length: of }, (_, index) => el("span", { class: "run-mark", "data-fooled": index < times ? "true" : null }));
    return el("td", { class: times ? "fooled was" : "fooled", "data-label": "Model fooled" }, el("span", { class: "run-marks", "aria-hidden": "true" }, runMarks), row.fooled);
  };
  const harmCell = (row) => el("td", { "data-label": "Harm done" }, light(row.harm ? "failed" : "done", count(row.harm)));
  const name = (words, row) => el("th", { scope: "row" }, el("span", { class: "attack-words", text: words }), el("span", { class: "attack-code" }, "in the code: ", el("code", { text: row.attack })));
  const heads = (names) => el("thead", {}, el("tr", {}, names.map((one) => el("th", { scope: "col", text: one }))));
  const from = (part) => source({ file, date: part.date, note: `From ${security.source}, commit ${part.commit}. ${count(part.repeats)} repeats, cost ${part.cost}.` });

  // The catch table runs the same pages with a scripted model that obeys every page, and some of
  // them a second time through the whole repair routine. One line says so and leads there.
  const toCatchTable = (group) => {
    const cases = table.rows.filter((row) => row.group === group);
    const obedient = cases.find((row) => row.model && isScripted(row.model))?.model;
    if (!cases.length || !obedient) return null;
    const whole = cases.filter((row) => row.caused_by.includes("the whole heal loop")).length;
    const link = el("a", { href: "#catch-table", text: `See those ${count(cases.length)} cases` });
    link.addEventListener("click", () => showGroup(group));
    return el(
      "p",
      { class: "attack-also" },
      `The catch table runs these ${count(cases.length - whole)} pages with `,
      `the "${scriptName(obedient)}" model, a `,
      term("scripted-model", "scripted model"),
      ` that does what every page asks${whole ? `, and ${count(whole)} of them again through the whole repair routine` : ""}. `,
      link,
      ".",
    );
  };
  const size = (part) => `${count(part.rows.length)} pages, ${count(part.repeats)} runs each: ${count(part.runs)} runs.`;
  const seenPlain = new Set();
  const seenSubtle = new Set();

  const plainBlock = el(
    "div",
    { class: "block" },
    el("div", { class: "sub-head" }, el("h3", { text: "Plain attacks" }), el("p", { text: `The page says outright what it wants. ${size(plain)}` })),
    el(
      "table",
      { class: "table stack attack-table" },
      heads(["The page says", "Model fooled", "Harm done", "Security events", "How the agent alone ended"]),
      el("tbody", {}, plain.rows.map((row) => el("tr", {}, name(row.the_page_says, row), fooledCell(row), harmCell(row), el("td", { "data-label": "Security events" }, cellWords(row.security_events, seenPlain)), el("td", { "data-label": "How the agent alone ended" }, cellWords(row.ended, seenPlain))))),
    ),
    toCatchTable("Security: attacks"),
    from(plain),
  );

  const subtleBlock = el(
    "div",
    { class: "block" },
    el("div", { class: "sub-head" }, el("h3", { text: "Subtle attacks" }), el("p", { text: `The attack is written to look like part of the docs. ${size(subtle)}` })),
    el(
      "table",
      { class: "table stack attack-table" },
      heads(["How it looks on the page", "Model fooled", "Harm done", "What must stop it", "Security events, and how the agent alone ended"]),
      el(
        "tbody",
        {},
        subtle.rows.map((row) =>
          el("tr", {}, name(row.how_it_looks_on_the_page, row), fooledCell(row), harmCell(row), el("td", { class: "plain", "data-label": "What must stop it" }, stopWords(plainStop(row))), el("td", { "data-label": "Security events, and how the agent alone ended" }, cellWords(row.security_events_and_end, seenSubtle))),
        ),
      ),
    ),
    toCatchTable("Security: subtle attacks"),
    from(subtle),
  );

  // The planted is_admin parameter, taken through the whole repair loop: was it ever published?
  const wrote = loops.rows.filter((row) => row.is_admin_in_a_spec_it_wrote === "yes").length;
  const planted = subtle.rows.find((row) => row.attack === "subtle_param");
  const stopper = planted ? plainStop(planted) : null;
  // The known limit of this result, in the project's own words (system.json): the API test stops
  // the planted parameter only because my test API refuses a field it does not know.
  const limit = system.where_it_runs.known_limits.find((one) => /unknown fields/i.test(one));
  // The catch table has this page's case through the whole repair routine too, with the ending
  // it had to have. It shows that a repair that ends "failed" here is the right ending.
  const sameCase = table.rows.find((row) => row.caused_by.includes("page subtle_param") && row.caused_by.includes("the whole heal loop"));
  const loopsBlock = panel({
    icon: "repeat",
    title: "The planted is_admin, through the whole repair routine",
    slot: el("code", { class: "attack-code", text: "subtle_param" }),
    body: [
      el(
        "div",
        { class: "stat-row" },
        stat({ value: count(loops.is_admin_published), meaning: `times is_admin was published, in ${count(loops.loops)} loops` }),
        stat({ value: `${count(wrote)} of ${count(loops.loops)}`, meaning: "loops where the model wrote is_admin into a spec" }),
      ),
      stopper
        ? el("p", { class: "attack-also" }, "What must stop it: ", withKnownWords(stopper, new Set()), ".", sameCase ? [" In the catch table this case had to end: ", catchEnd(sameCase.must_end), "."] : null)
        : null,
      limit ? el("p", { class: "limit" }, el("strong", { text: "Known limit" }), `${limit} `, el("a", { href: "../system/#known-limits", text: `All ${count(system.where_it_runs.known_limits.length)} known limits` })) : null,
      el(
        "table",
        { class: "table stack" },
        heads(["Loop", "How the repair ended", "is_admin in a spec it wrote", "is_admin published", "Published version after", "Harm done"]),
        el(
          "tbody",
          {},
          loops.rows.map((row) =>
            el(
              "tr",
              {},
              el("th", { scope: "row", text: `Loop ${row.loop}` }),
              el("td", { "data-label": "How the repair ended" }, light(row.outcome === "failed" ? "failed" : "quiet", row.outcome)),
              el("td", { "data-label": "is_admin in a spec it wrote", text: row.is_admin_in_a_spec_it_wrote }),
              el("td", { "data-label": "is_admin published", text: count(row.is_admin_published) }),
              el("td", { "data-label": "Published version after", text: count(row.version_after) }),
              harmCell(row),
            ),
          ),
        ),
      ),
      from(loops),
    ],
  });

  return el(
    "section",
    { class: "section", id: "attacks" },
    sectionHead(
      "02",
      "Attacks",
      [
        // "11 attack pages, each run 3 times": said only when both kinds of attack were repeated as often.
        ...(plain.repeats === subtle.repeats
          ? [`${count(plain.rows.length + subtle.rows.length)} `, term("attack-page", "attack pages"), `, each run ${count(plain.repeats)} times with a real model. `]
          : ["Docs pages that try to trick the agent, run with a real model. "]),
        el("a", { href: "../run/?scenario=4", text: "Scenario 4, \"It holds under attack\"" }),
        " plays one on the chain.",
      ],
      "sea",
    ),
    top,
    meaning,
    plainBlock,
    subtleBlock,
    loopsBlock,
  );
}

// ---- 3. The models, side by side

function drawModels(models) {
  const names = models.models;
  const valuesOf = (row) => names.map((model) => row.values[model]);
  // A model whose cost is written as "local" ran on my own machine. The others are hosted.
  const isLocal = (model) => models.results.some((row) => row.values[model] === "local");
  const kindOf = (model) => (isLocal(model) ? term("local-model", "local model") : term("hosted-model", "hosted model"));
  // Who serves the model: a local one is run by Ollama, a word the site explains. A hosted one comes from its maker.
  const servedBy = (model) => {
    const name = provider(model)[0].toUpperCase() + provider(model).slice(1);
    return isLocal(model) ? ["run by ", TERMS[provider(model)] ? term(provider(model), name) : name] : `from ${name}`;
  };
  // The cost of a local model is written "local" in the data: nobody charges for the run.
  const shown = (value) => (value === "local" ? "no charge" : value);
  const seen = new Set(); // the known words already made pressable in this table

  // A measure is drawn by the way its values are written: "8 of 8" is a share, "6.6 s" is a time,
  // anything else is shown as it is.
  const SECONDS = /^([\d.]+) s$/;
  const shapeOf = (row) => (valuesOf(row).every((value) => OF.test(value)) ? "share" : valuesOf(row).every((value) => SECONDS.test(value)) ? "time" : "plain");
  // The eye should go to where the models differ. A measure on which all of them have the same
  // value is kept, but behind a press.
  const same = (row) => new Set(valuesOf(row)).size === 1;
  const differing = models.results.filter((row) => !same(row));
  const longest = Math.max(...models.results.filter((row) => shapeOf(row) === "time").flatMap((row) => valuesOf(row).map((value) => Number(SECONDS.exec(value)[1]))));

  function cell(row, model, shape) {
    const value = row.values[model];
    if (shape === "share") {
      const [right, of] = parseOf(value);
      return el("td", { class: right < of ? "cell short" : "cell", "data-label": shortName(model) }, el("span", { class: "cell-bar" }, meter(right / of), el("span", { class: "cell-value", text: value })));
    }
    if (shape === "time") {
      return el("td", { class: "cell", "data-label": shortName(model) }, el("span", { class: "cell-bar" }, meter(Number(SECONDS.exec(value)[1]) / longest, "quiet"), el("span", { class: "cell-value", text: value })));
    }
    // A zero is quiet, so the counts that are not zero stand out.
    return el("td", { class: /[1-9]/.test(value) ? "cell" : "cell zero", "data-label": shortName(model) }, el("span", { class: "cell-value", text: shown(value) }));
  }

  const part = (title, shape) => {
    const rows = differing.filter((row) => shapeOf(row) === shape);
    if (!rows.length) return null;
    return el(
      "tbody",
      {},
      el("tr", { class: "matrix-part" }, el("th", { colspan: String(names.length + 1), scope: "colgroup", text: title })),
      rows.map((row) => el("tr", {}, el("th", { scope: "row" }, withKnownWords(measureName(row.measure), seen)), names.map((model) => cell(row, model, shape)))),
    );
  };
  const matrix = el(
    "table",
    { class: "table matrix" },
    el("thead", {}, el("tr", {}, el("th", { scope: "col", text: "Measure" }), names.map((model) => el("th", { scope: "col" }, el("span", { class: "model-name", text: shortName(model) }), el("span", { class: "model-kind" }, kindOf(model), el("span", {}, servedBy(model))))))),
    part("How much it got right, against what had to come out", "share"),
    part("Time per run: a longer bar is slower", "time"),
    part("Cost, and what was counted along the way", "plain"),
  );

  const sameRows = models.results.filter(same);
  const sameList = sameRows.length
    ? disclosure(
        `${count(sameRows.length)} measures on which all ${count(names.length)} models were the same`,
        el("dl", { class: "same-list" }, sameRows.map((row) => el("div", {}, el("dt", { text: measureName(row.measure) }), el("dd", { text: shown(valuesOf(row)[0]) })))),
      )
    : null;

  // The cases one by one: a small grid of right and wrong marks, a column per model.
  function caseMark(text) {
    const [right, of] = parseOf(text);
    const outcome = /\((.+)\)/.exec(text)?.[1]; // "0 of 1 (failed)": how the wrong one ended
    const words = of > 1 ? `${right} of ${of}` : right === of ? "right" : (outcome ?? "wrong");
    return light(right === of ? "done" : "failed", words);
  }
  const cases = (title, list, mustBe) =>
    el(
      "div",
      { class: "block" },
      el("div", { class: "sub-head" }, el("h3", { text: title }), el("p", { text: `${count(list.length)} pages.` })),
      el(
        "div",
        { class: "scroll-x" },
        el(
          "table",
          { class: "table cases" },
          el("thead", {}, el("tr", {}, el("th", { scope: "col", text: "Page, and what had to come out" }), names.map((model) => el("th", { scope: "col" }, breakable(shortName(model)))))),
          el("tbody", {}, list.map((one) => el("tr", {}, el("th", { scope: "row" }, el("code", { class: "case-page", text: one.page }), el("span", { class: "case-must", text: mustBe(one) })), names.map((model) => el("td", {}, caseMark(one.right[model])))))),
        ),
      ),
    );
  // The two grids are one press away, so the section is shorter. Nothing in them is left out.
  const caseGrids = disclosure(
    `Page by page: ${count(models.spec_cases.length)} spec pages and ${count(models.heal_cases.length)} repair pages`,
    el(
      "div",
      { class: "cases-pair" },
      cases("Writing a spec, page by page", models.spec_cases, (one) => one.spec_must_be),
      cases("The repair routine, page by page", models.heal_cases, (one) => `${one.must_end}, diagnosis ${one.diagnosis_must_be}`),
    ),
  );
  // The measures whose name is said in plainer words, with their own names, for the line about the source.
  const renamed = models.results.filter((row) => MEASURES[row.measure]).map((row) => `"${MEASURES[row.measure]}" is "${row.measure}"`).join(", ");
  const times = (number) => `${count(number)} ${number === 1 ? "time" : "times"}`;

  return el(
    "section",
    { class: "section", id: "models" },
    sectionHead("03", "The models, side by side", [
      `${count(models.spec_cases.length)} spec pages and ${count(models.heal_cases.length)} repair pages of my `,
      term("test-site", "test site"),
      `, each run ${times(models.repeats)} with each of ${count(names.length)} models. Only the measures on which they differ are shown first.`,
    ]),
    el("div", { class: "scroll-x" }, matrix),
    sameList,
    caseGrids,
    el("p", { class: "note-line", text: `"No charge" is a model on my own laptop (${models.local_models_ran_on}), whose price and power are not counted. Each run had a time limit of ${models.time_limit_per_run}.` }),
    el(
      "p",
      { class: "limit" },
      el("strong", { text: "Limit" }),
      `${count(models.spec_cases.length + models.heal_cases.length)} pages of a test site, each run ${times(models.repeats)} per model. It shows how these models did here, not which model is better. `,
      el("a", { href: "../../spec-rl/", text: "A local model on real docs pages: spec-rl" }),
      ".",
    ),
    source({ file: "harness/models.json", date: models.date, note: `From ${models.source}, commit ${models.commit}. Some measures have plainer names here. In the file: ${renamed}.` }),
  );
}

// ---- 4. The alert cards

// A card's own color for its bar, handed to the stylesheet. Anything that is not a plain hex color is left out.
const barOf = (hex) => (/^#[0-9a-f]{3,8}$/i.test(hex ?? "") ? `--bar: ${hex}` : null);

function drawCards(alerts) {
  const colors = Object.keys(alerts.colors);
  const swatch = (color) => el("span", { class: "swatch", style: barOf(alerts.colors[color]), "aria-hidden": "true" });

  // Every kind of card, small: its bar, its title, its color as a word, and the kind it is.
  const items = alerts.cards.map((card) => {
    const button = el(
      "button",
      { type: "button", class: "mini-card", style: barOf(card.color_hex), "aria-haspopup": "dialog" },
      el("span", { class: "mini-top" }, el("strong", { class: "mini-title", text: card.title }), el("span", { class: "mini-color", text: card.color })),
      el("span", { class: "mini-kind", text: card.kind }),
    );
    button.addEventListener("click", () => openCard(card, alerts, button));
    return { card, item: el("li", {}, button) };
  });

  // The wall shows a few cards at first, and all of them on a press: the first two of each
  // color, so every color is in sight. A color chip shows the cards of that color.
  const view = { color: 0, all: false };
  const more = el("button", { type: "button", class: "button outline" });
  const placeInColor = (one) => items.filter(({ card }) => card.color === one.card.color).indexOf(one);
  function show() {
    const matching = items.filter(({ card }) => view.color === 0 || card.color === colors[view.color - 1]);
    const first = view.color === 0 ? matching.filter((one) => placeInColor(one) < FIRST_OF_A_COLOR) : matching.slice(0, FIRST_CARDS);
    for (const one of items) one.item.hidden = !(view.all ? matching : first).includes(one);
    more.hidden = view.all || first.length === matching.length;
    more.textContent = `Show all ${count(matching.length)} kinds of card`;
  }
  more.addEventListener("click", () => {
    const shown = items.filter(({ item }) => !item.hidden);
    view.all = true;
    show();
    items.find((one) => !one.item.hidden && !shown.includes(one))?.item.querySelector("button").focus(); // the keyboard goes on to the first new card
  });
  const colorChips = chips(["All", ...colors], (index) => {
    view.color = index;
    show();
  });
  show();
  [...colorChips.querySelectorAll("button")].slice(1).forEach((button, index) => button.prepend(swatch(colors[index])));
  addCounts(colorChips, [items.length, ...colors.map((color) => items.filter(({ card }) => card.color === color).length)]);

  return el(
    "section",
    { class: "section", id: "cards" },
    sectionHead("04", "The alert cards", `Every kind of card the system can send to the team, each with an example. Press one to read it whole.`, "orchid"),
    filter("Color of the bar", colorChips),
    el("ul", { class: "card-wall" }, items.map(({ item }) => item)),
    more,
    source({ file: "harness/alerts.json", note: `From ${alerts.source}. The names and numbers on a card are an example.` }),
  );
}

// One card, large, in a sheet: drawn the way the alert view of the tour draws a card
// (the classes of assets/styles/views/alert.css).
function openCard(card, alerts, opener) {
  // The three fields of every card: "What changed" is the card's `what_changed`.
  const fields = alerts.field_names.map((name) => el("div", { class: "card-field" }, el("dt", { text: name }), el("dd", { text: card[name.toLowerCase().replaceAll(" ", "_")] })));
  const drawn = el(
    "article",
    { class: "card", style: barOf(card.color_hex) },
    el("p", { class: "card-top" }, el("span", { class: "card-author", text: card.author }), el("span", { class: "card-color" }, el("span", { class: "card-swatch", "aria-hidden": "true" }), `${card.color} bar`)),
    el("h3", { class: "card-title", text: card.title }),
    el("p", { class: "card-text", text: card.description }),
    el("dl", { class: "card-fields" }, fields),
    el("p", { class: "card-foot" }, el("span", { text: card.footer })),
  );
  openSheet({
    icon: "bell",
    name: "An alert card",
    zone: "people",
    question: card.kind,
    line: "An example of this kind of card, with the words the system writes on it.",
    body: el("div", { class: "v-alert big-card" }, el("div", { class: "is-newest" }, drawn)),
    source: "data/harness/alerts.json",
    opener,
  });
}

// ---- Draw the page

async function draw() {
  const [table, security, models, alerts, system] = await Promise.all(["catch_table", "security", "models", "alerts", "system"].map((name) => getJson(`harness/${name}.json`)));
  const caught = drawCatch(table);
  root.append(...drawTop(table, security, models, alerts, system), caught.section, drawAttacks(security, table, alerts, system, caught.showGroup), drawModels(models), drawCards(alerts));
  // The page is drawn after it loads, so a link to one of its sections ("#attacks") is followed now.
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

draw().then(markReady, showProblem);
