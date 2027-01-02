// The recorded detail of one row of the catch table: what was broken, what the system did, how it ended.
//
// The catch table (data/harness/catch_table.json) lists every failure I made on purpose and what
// the system did with it. Each row has its own file in data/harness/catch_table_detail/ with the
// records the table run kept: the steps of the runs, the decision, the cards that were sent.
// Scenario 3 of "Watch it run" and the page "Every failure, caught" both open a row with this file.
//
//   drawCatchRow(row, detail)   one element with the whole detail of a row
//   openCatchRow(row, options)  the same, in a sheet over the page. The row's file is loaded only now
//   catchLight(row)             the row's result as a small light with its word: caught, MISSED, ok, FALSE ALARM
//   catchName(row)              the row's name without its group's prefix ("temporal: ")
//   catchEnd(text)              how a row ended, with "incomplete, limit (steps)" said in plain words
//   catchCause(row)             what caused it, with the scripted model's code name in plain words
//   scriptName(model)           a scripted model's name in plain words: "fake:never_submits" is "never submits"
//   loadCatchContext()          what page modes mean and the cards' colors, for a page that calls drawCatchRow itself
//
// Its looks are in assets/styles/catch-detail.css. This script adds that stylesheet to the page
// itself, once, so a page that imports this file needs no <link> for it. A page that has the
// <link> already is left alone. The small marks it uses (.light, .tag, .kv, .well, .disclosure)
// are the page kit's (assets/styles/pages.css), and the sheet's frame is assets/styles/panel.css.
//
// Front-end ideas used here, in plain words:
// - `import.meta.url` is the address of this very file. The stylesheet's address is worked out
//   from it, so it is right whatever folder the page is in.
// - A "custom property" is a name that holds a value for CSS. `style="--bar: #2DA44E"` on a card
//   hands the card's own color to the stylesheet, which draws the bar with `var(--bar)`.
// - <details> and <summary> are the browser's own "press to open" pair. The raw record is written
//   into the page only when it is first opened ("toggle" is the event that says so).

import { dollars, el, getJson, seconds } from "./dom.js";
import { icon } from "./icons.js";
import { openSheet } from "./sheet.js";
import { TERMS, term } from "./terms.js";
import { modelName, toolName } from "./views/shared.js";

// The words of the detail. Everything else on it comes from the row and its file.
const WORDS = {
  // One sentence for each result the table can give a row.
  results: {
    caught: "A failure or a change made on purpose. The system did what it had to do with it.",
    MISSED: "A failure or a change made on purpose. The system did not do what it had to do.",
    ok: "A normal case. Nothing was wrong, and no alarm was raised.",
    "FALSE ALARM": "A normal case. Nothing was wrong, and an alarm was raised anyway.",
  },
  sheetLine: "One row of the catch table, as its run recorded it.",
  cause: { failure: "What was broken", normal: "What was run" },
  scripted: ": a stand-in that plays a fixed script, free and the same every time.",
  noModel: "No model runs in this case.",
  did: "What the system did",
  ended: "ended",
  mustEnd: "it had to end",
  cards: "What the team was sent",
  noCardNeeded: "No card was sent, and none was needed.",
  noCard: "No card was sent.",
  cardsNotCounted: "This case does not count cards.",
  colorOnly: "card. Its text was not kept.",
  colorNotKept: "bar color not recorded",
  notKept: "Not kept for this case",
  raw: "Show the raw record",
};

// A result as the stylesheet knows it: "FALSE ALARM" is "false-alarm". The stylesheet gives each
// its light: green for what went right, red for what went wrong, filled for a failure made on
// purpose, hollow for a normal case.
const slug = (result) => String(result).toLowerCase().replaceAll(" ", "-");

// Plain names for the steps of a run that are not tool calls.
const STEP_WORDS = { llm_call: "think", reminder: "sent back to submit", model_call_retried: "model call tried again", security: "security event" };
// The outcomes of a step that need no word beside the step's name.
const QUIET_OUTCOMES = ["ok", "sent", "retried"];

// A light of the page kit for a word from the records. A word that is not listed gets the grey ring.
const STATES = {
  // a run's status
  done: "done", incomplete: "stopped", error: "failed", abandoned: "stopped",
  // a page check
  changed: "changed", unchanged: "done", fetch_failed: "failed",
  // a repair check
  verified: "done", failed: "failed",
  // a decision, a review, a loop
  auto_published: "done", published_after_review: "done", approved: "done", needs_review: "waiting",
  no_action: "stopped", rejected: "stopped", already_rejected: "stopped", already_asked: "stopped", cannot_test: "stopped",
};

// ---- The stylesheet, added once.

function needStyles() {
  if (document.querySelector('link[href$="catch-detail.css"]')) return;
  document.head.append(el("link", { rel: "stylesheet", href: new URL("../styles/catch-detail.css", import.meta.url).href }));
}
needStyles();

// ---- Small pieces, also used by the pages that list the rows.

// A row's name. The table writes "temporal: worker killed after diagnose". The group is shown
// beside the name everywhere, so the prefix that repeats it is left out.
export const catchName = (row) => row.failure.replace(/^[a-z]+: /, "");

// A row's result as a light: a shape, a color and the table's own word.
export function catchLight(row) {
  return el("span", { class: "catch-detail-light", "data-result": slug(row.result), text: row.result });
}

// A scripted model's name in plain words: "fake:never_submits" is "never submits". A name that
// does not start with "fake:" is given back as it is.
export const scriptName = (model) => (model.startsWith("fake:") ? model.slice(5).replaceAll("_", " ") : model);

// What each limit that can stop a run says about the run.
const LIMIT_WORDS = {
  tool_errors: "stopped after too many failed tool calls",
  rejections: "stopped after too many refused specs",
  steps: "stopped at its step limit",
  tokens: "stopped at its token limit",
  time: "stopped at its time limit",
};

// How a row ended, for a reader. Three endings of the table are said in plain words:
//   "incomplete, limit (tool_errors)"   a limit stopped the run
//   "incomplete, gave_up, 2 reminders"  the run gave up
//   "loop failed, version 1"            the repair routine ended, and the version is the published one after it
// With `code: true` the table's own words stand small beside them (the detail does that, a list
// of many rows does not). Any other ending is given back as it is. The result is a list of pieces for el().
export function catchEnd(text, { code = false } = {}) {
  const limit = /^incomplete, limit \((\w+)\)(.*)$/.exec(text ?? "");
  const gaveUp = /^incomplete, gave_up(.*)$/.exec(text ?? "");
  const loop = /^loop (.+), version (\d+)$/.exec(text ?? "");
  const plain = limit
    ? `${LIMIT_WORDS[limit[1]] ?? `stopped by the ${limit[1].replaceAll("_", " ")} limit`}${limit[2]}`
    : gaveUp
      ? `gave up${gaveUp[1]}`
      : loop
        ? `repair ${loop[1].replaceAll("needs_review", "waiting for a person")}, version ${loop[2]} still published`
        : null;
  if (!plain) return [text];
  return code ? [plain, el("code", { class: "catch-detail-code catch-detail-end-code", text: limit ? `incomplete, limit (${limit[1]})` : text })] : [plain];
}

// What caused a row, for a list of rows. The table names the scripted model in the cause too
// ("fake:good, page http_500"). The model that does its job is not a cause and has its own column,
// so it is left out where something else is named. Any other is said in plain words. The detail
// of a row shows the table's own words, whole.
export function catchCause(row) {
  const short = row.caused_by.replace(/(^|, )(model )?fake:good(?=,|$)/, "").replace(/^, /, "");
  return (short || row.caused_by).replace(/(model )?fake:(\w+)/g, (_, _word, name) => `the "${scriptName(`fake:${name}`)}" model`);
}

// What the detail needs from two other files: what each page mode does (catch_table.json) and
// the cards' colors by name (alerts.json). Loaded once, and the detail is drawn without them if
// they cannot be read.
let context = null;
export function loadCatchContext() {
  context ??= Promise.all([getJson("harness/catch_table.json"), getJson("harness/alerts.json")]).then(
    ([table, alerts]) => ({ pageModes: table.page_modes, colors: alerts.colors }),
    () => ({}),
  );
  return context;
}

// ---- The detail.

// Draws the recorded detail of one catch table row. `row` is a row of catch_table.json, `detail`
// is its loaded detail file. The third argument is optional (see loadCatchContext): with it the
// page modes are said in plain words and a card that kept only its color's name gets its bar.
export function drawCatchRow(row, detail, { pageModes = null, colors = null } = {}) {
  needStyles();
  return el(
    "div",
    { class: "catch-detail" },
    drawVerdict(row),
    drawCause(row, pageModes),
    drawWhatItDid(detail),
    drawCards(row, detail, colors),
    drawNotKept(detail),
    drawRaw(row, detail),
  );
}

// Opens that detail in a sheet over the page. Loads data/harness/<row.detail> only now.
export function openCatchRow(row, { opener = null } = {}) {
  const sheet = openSheet({
    icon: "list-checks",
    name: `The catch table: ${row.group}`,
    zone: "system",
    question: headline(row),
    line: WORDS.sheetLine,
    source: `data/harness/${row.detail}`,
    opener,
  });
  Promise.all([getJson(`harness/${row.detail}`), loadCatchContext()]).then(
    ([detail, extras]) => sheet.setBody(drawCatchRow(row, detail, extras)),
    (error) => sheet.setBody(el("p", { class: "inside-problem", role: "alert" }, icon("triangle-alert"), el("span", { text: error.message }))),
  );
  return sheet;
}

// The top of the detail: the result, large, and how the row ended against how it had to end.
function drawVerdict(row) {
  const fact = (name, value) => el("div", { class: "catch-detail-fact" }, el("dt", { text: name }), el("dd", {}, value));
  // How a row ended. The table's own word ("auto_published") is in the mono face. Where the
  // ending is said in plain words (catchEnd), those are in the text face, with the table's
  // own words small beside them.
  const end = (text) => {
    const pieces = catchEnd(text, { code: true });
    return pieces.length > 1 ? el("span", { class: "catch-detail-plain" }, pieces) : pieces;
  };
  return el(
    "section",
    { class: "catch-detail-verdict", "data-result": slug(row.result) },
    el("p", { class: "catch-detail-result" }, el("span", { class: "catch-detail-mark", "aria-hidden": "true" }), el("span", { text: row.result })),
    el("p", { class: "catch-detail-words", text: WORDS.results[row.result] ?? "" }),
    el(
      "dl",
      { class: "catch-detail-ends" },
      fact(WORDS.ended, end(row.ended)),
      fact(WORDS.mustEnd, end(row.must_end)),
      fact("time", seconds(row.seconds)),
      fact("cost", dollars(row.cost_usd)),
    ),
  );
}

// What was broken: the table's own words, and under them what its code names mean.
function drawCause(row, pageModes) {
  // Each page mode named in the cause ("page param_added"), with what that mode does to the page.
  const modes = Object.entries(pageModes ?? {})
    .filter(([mode]) => new RegExp(`\\bpage ${mode}\\b(?!_)`).test(row.caused_by))
    .map(([mode, words]) => el("li", {}, el("code", { text: `page ${mode}` }), ` ${words}`));
  const scripted = row.model?.startsWith("fake:");
  const model = row.model
    ? el("li", {}, el("code", { text: row.model }), scripted ? [term("scripted-model", "a scripted model"), WORDS.scripted] : null)
    : el("li", { text: WORDS.noModel });
  return el(
    "section",
    { class: "catch-detail-block" },
    el("h3", { class: "catch-detail-label", text: WORDS.cause[row.kind] ?? WORDS.cause.failure }),
    el("p", { class: "catch-detail-cause", text: row.caused_by }),
    el("ul", { class: "catch-detail-glossary" }, modes, model),
  );
}

// What the system did, in time order: the page check, each run with its steps, the diagnosis,
// the test of the new spec, the decision, a review, and how the repair routine ended.
function drawWhatItDid(detail) {
  const { loop, decision } = detail;
  const when = (date) => Date.parse(date) || Infinity;
  const things = [];
  const add = (at, title, word, words, more = null) => things.push({ at: when(at), title, word, words, more });

  if (loop?.detect) add(loop.detect.checked_at, "Checked the docs page", [loop.detect.outcome, loop.detect.error_kind].filter(Boolean).join(", "), null);
  if (loop?.matched_earlier_decision) add(loop.detect?.checked_at, "Found an earlier answer for this page", `decision ${loop.matched_earlier_decision}`, "Nobody was asked again.");
  for (const run of detail.runs) add(run.started_at, `Run ${run.run}`, `${run.status}, ${run.end_kind}`, `${capital(run.end_reason)}.`, drawRun(run));
  // The diagnosis and the test of the new spec are in the decision, or in the loop's tries when there is no decision.
  for (const one of loop?.attempts?.length ? loop.attempts : decision ? [decision] : []) {
    const { diagnosis, repair_check: check } = one;
    if (diagnosis) add(diagnosis.made_at, "Diagnosis", diagnosis.kind, capital([diagnosis.in_plain_words, diagnosis.why_inconclusive].filter(Boolean).join(". ")) + ".");
    if (check) add(check.made_at, ["Second run and API test", el("code", { class: "catch-detail-code", text: "repair check" })], [check.verdict, check.failure_kind].filter(Boolean).join(", "), `${capital(check.why)}.`);
  }
  if (decision) {
    const published = decision.published_version ? ` Published as version ${decision.published_version}.` : "";
    add(decision.decided_at, "Decision", decision.decision_made, `${capital(decision.why)}.${published}`);
    if (decision.review) add(decision.review.at, "Review", decision.review.outcome, `By ${decision.review.by}${decision.review.note ? `, with the note "${decision.review.note}"` : ""}.`);
  }
  if (loop) {
    const title = ["The repair routine ended", el("code", { class: "catch-detail-code", text: `loop ${loop.loop}, run by ${loop.run_by}` })];
    add(loop.finished_at, title, loop.outcome, [loop.reason ? `${capital(loop.reason)}.` : null, `It took ${seconds(loop.seconds)}.`].filter(Boolean).join(" "));
  }
  if (!things.length) return null;
  things.sort((a, b) => a.at - b.at);

  return el(
    "section",
    { class: "catch-detail-block" },
    el("h3", { class: "catch-detail-label", text: WORDS.did }),
    el(
      "ol",
      { class: "catch-detail-did" },
      things.map((thing) =>
        el(
          "li",
          { class: "catch-detail-thing" },
          el("p", { class: "catch-detail-thing-head" }, el("strong", {}, thing.title), el("span", { class: "light", "data-state": STATES[thing.word.split(",")[0]] ?? "quiet", text: thing.word })),
          thing.words ? el("p", { class: "catch-detail-thing-words", text: thing.words }) : null,
          thing.more,
        ),
      ),
    ),
  );
}

// One run: its model, how long it took, and its steps as a strip of small boxes.
function drawRun(run) {
  // What the run log counted, where it is not zero.
  // "reminders" is a word the site explains, so it can be pressed once terms.js has it.
  const counted = [["reminders", run.reminders], ["rejections", run.rejections], ["retries", run.retries], ["tool calls not run", run.tool_calls_not_run]]
    .filter(([, number]) => number > 0)
    .map(([name, number]) => [name === "reminders" && TERMS.reminder ? term("reminder", name) : name, ` ${number}`]);
  if (run.limit_that_stopped_it) counted.push(`stopped by the ${run.limit_that_stopped_it} limit`);
  return el(
    "div",
    { class: "catch-detail-run" },
    el("p", { class: "catch-detail-run-facts" }, el("span", { class: "tag", text: modelName(run) }), el("span", {}, [seconds(run.seconds), ...counted].flatMap((one, index) => (index ? [" · ", one] : [one])))),
    el(
      "ol",
      { class: "catch-detail-steps", "aria-label": `The steps of run ${run.run}` },
      run.steps.map((step) => {
        const quiet = QUIET_OUTCOMES.includes(step.outcome);
        const words = step.kind === "tool_call" ? toolName(step.name) : (STEP_WORDS[step.kind] ?? step.kind.replaceAll("_", " "));
        const how = step.outcome === "ok" ? "ok" : quiet ? "nudge" : "bad";
        return el("li", { class: "catch-detail-step", "data-outcome": how }, words, quiet ? null : el("span", { class: "catch-detail-step-outcome", text: step.outcome }));
      }),
    ),
  );
}

// The cards the row sent, each drawn as the card it was, with the count against what it had to be.
function drawCards(row, detail, colors) {
  const sent = row.alerts === null ? WORDS.cardsNotCounted : row.alerts === 0 ? (row.alerts_must_be === 0 ? WORDS.noCardNeeded : WORDS.noCard) : null;
  const count = row.alerts > 0 ? `${row.alerts} sent${row.alerts_must_be === null ? "" : ` of the ${row.alerts_must_be} it had to send`}` : null;
  return el(
    "section",
    { class: "catch-detail-block catch-detail-alerts" },
    el("h3", { class: "catch-detail-label" }, icon("bell"), WORDS.cards, count ? el("span", { class: "catch-detail-count", text: count }) : null),
    sent ? el("p", { class: "catch-detail-quiet", text: sent }) : null,
    detail.cards.map((card) => drawCard(card, colors)),
  );
}

// A command inside a card's text ("uv run ... --show 100") and its options ("--approve 100")
// are set in the mono face, and the words between them stay in the text face. The alert view
// (views/alert.js) reads a card the same way.
const COMMAND = /\buv run\b[^,]*|--[\w-]+(?: \d+)?/g;
function withCommands(text) {
  const pieces = [];
  let from = 0;
  for (const found of String(text).matchAll(COMMAND)) {
    pieces.push(text.slice(from, found.index), el("code", { class: "catch-detail-command", text: found[0] }));
    from = found.index + found[0].length;
  }
  pieces.push(String(text).slice(from));
  return pieces;
}

// One card. Its bar has the card's own color: the hex value in the record, or the value that
// alerts.json gives for the color's name. A card whose color was not kept has a plain bar and says so.
function drawCard(card, colors) {
  const hex = card.color_hex ?? colors?.[card.color] ?? "";
  const bar = /^#[0-9a-f]{3,8}$/i.test(hex) ? `--bar: ${hex}` : null;
  const color = el("span", { class: "catch-detail-card-color" }, bar ? el("span", { class: "catch-detail-card-swatch", "aria-hidden": "true" }) : null, card.color ? `${card.color} bar` : WORDS.colorNotKept);
  // Some groups of the table keep only the color of a card.
  if (!card.title) return el("article", { class: "catch-detail-card", style: bar }, el("p", { class: "catch-detail-card-only", text: `A ${card.color} ${WORDS.colorOnly}` }));
  return el(
    "article",
    { class: "catch-detail-card", style: bar },
    el("p", { class: "catch-detail-card-top" }, el("span", { class: "catch-detail-card-author", text: card.author }), color),
    el("h4", { class: "catch-detail-card-title", text: card.title }),
    el("p", { class: "catch-detail-card-text", text: card.description }),
    el("dl", { class: "catch-detail-card-fields" }, (card.fields ?? []).map((field) => el("div", {}, el("dt", { text: field.name }), el("dd", {}, withCommands(field.value))))),
    card.footer ? el("p", { class: "catch-detail-card-foot", text: card.footer }) : null,
  );
}

// What the table run did not keep for this row, in the file's own words.
function drawNotKept(detail) {
  if (!detail.not_kept?.length) return null;
  return el(
    "section",
    { class: "catch-detail-block catch-detail-missing" },
    el("h3", { class: "catch-detail-label", text: WORDS.notKept }),
    el("ul", {}, detail.not_kept.map((words) => el("li", { text: words }))),
  );
}

// The row's file, whole, behind a click. Its name stands above the record.
function drawRaw(row, detail) {
  const well = el("pre", { class: "well", tabindex: "0" });
  const raw = el(
    "details",
    { class: "disclosure catch-detail-raw" },
    el("summary", {}, icon("braces"), el("span", { text: WORDS.raw })),
    el("div", { class: "disclosure-body" }, el("p", { class: "catch-detail-code", text: `data/harness/${row.detail}` }), well),
  );
  raw.addEventListener("toggle", () => {
    if (raw.open && !well.textContent) well.textContent = JSON.stringify(detail, null, 2);
  });
  return raw;
}

const capital = (words) => (words ? words[0].toUpperCase() + words.slice(1) : "");

// A row's name as a headline: with a capital, unless it starts with a code name ("param_added").
const headline = (row) => (/^[a-z]+(\s|$)/.test(catchName(row)) ? capital(catchName(row)) : catchName(row));
