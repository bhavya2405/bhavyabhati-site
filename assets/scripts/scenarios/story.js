// What scenarios 1 to 5 share: the steps most of their stories are made of (task 006).
//
// A stop builds its story from the steps below, each with its own longer words. A step starts
// at a moment of the recording (`when`): scene.js marks the moments (pageChanged, runStarted,
// apiTest ...), so nothing here knows a time or a number.
//
// The map is the same on every stop (task 009): ten parts in fixed places (simple-map.js),
// with fixed lines between them (map-lines.js). A stop only says what it adds to a part
// (`parts("docs", { id: "routine", says })`): its own words, its own way to open.
//
// The parts' names are the map's: docs, api, agent, spec, routine, stronger, records, notes,
// alerts, reviewer.

import { el } from "../dom.js";
import { openSheet } from "../sheet.js";
import { withTerms } from "../terms.js";
import { yamlBlock } from "../views/shared.js";

// What a stop adds to the map's parts: parts("docs", { id: "spec", open }). A part given by
// its name alone adds nothing: it is on the map anyway.
export const parts = (...wanted) => wanted.map((one) => (typeof one === "string" ? { id: one } : one));

// ---- The steps most stories share. Each takes the longer words the stop has for it: they are
// behind "More" in the panel. `plain` is the one plain sentence the panel shows for the step.
// `word` is the one word on its key. `who` is who does the step: the part of the map that
// lights says it, so it is not on the key (task 009).
// `record` is where the panel's button leads: the tile of the whole system whose pop-up holds it.
// A stop that tells a step another way gives its own: { ...notices(line), plain: "..." }.

export const changes = (line, word = "changes") => ({ who: "the page", word, plain: "The docs page changes.", line, parts: ["docs"], record: { part: "fake-docs-site" }, when: (moment) => Boolean(moment.pageChanged) });

export const notices = (line = "The [[repair-routine|repair routine]] checks the page and finds the change.") => ({ who: "the routine", word: "notices", plain: "The repair routine checks the page and finds the change.", line, parts: ["routine", "docs"], record: { part: "temporal-server" }, when: (moment) => Boolean(moment.pageChecked) });

export const rewrites = (line = "The agent reads the new page and writes a new [[spec|API spec]].") => ({ who: "the agent", word: "rewrites", plain: "The agent reads the new page and writes a new spec.", line, parts: ["agent", "docs"], record: { part: "agent" }, when: (moment) => moment.runStarted !== undefined });

// The test starts once the first run has named the change: a second run, then the API.
// The API is the made-up one of the test site (task 007: the line used to say "the real API").
export const tests = (line = "A [[second-run|second run]] must agree. Then code sends test requests to the API on my [[test-site|test site]].") => ({ who: "code", word: "tests", plain: "Code sends test requests to the API, to see if the new spec works.", line, parts: ["agent", "routine", "api"], record: { part: "fake-api" }, when: (moment) => moment.diagnosis !== undefined });

// The story stops here until the visitor has answered, so the step ends "waiting".
export const asks = (line) => ({ who: "the routine", word: "asks", plain: "The change would break other programs, so the routine asks a person.", line, parts: ["routine", "alerts", "reviewer"], lines: ["alerts", "asks"], record: { part: "reviewer" }, endsAs: "waiting", when: (moment) => Boolean(moment.request) });

// The visitor's answer goes back to the routine (scene.js sends a dot from the reviewer).
export const answers = (line) => ({ who: "you", word: "answer", plain: "Your press plays the recorded answer, and it goes back to the routine.", line, parts: ["reviewer", "routine"], lines: ["answers"], record: { part: "reviewer" }, when: (moment) => moment.fly?.[0] === "reviewer" });

export const publishes = (line) => ({ who: "the routine", word: "publishes", plain: "The routine publishes the new spec.", line, parts: ["routine", "spec"], record: { part: "versions-rollback" }, when: (moment) => moment.published !== undefined });

export const alerts = (line) => ({ who: "the routine", word: "alerts", plain: "The routine sends a card to the team's chat.", line, parts: ["routine", "alerts"], record: { part: "alert-catcher" }, when: (moment) => Boolean(moment.card) });

// ---- Small things more than one stop needs.

// The honest line about a recording: what it is, and whether the model in it is real. Read from the recording.
// What is real in a recording with a scripted model is the system around the model, so the line
// says "the real system" and then names each model as real or scripted (task 007).
export function noteOf(recording, words = "A recording of the real system at work, on my test site.") {
  const isScripted = (one) => Boolean(one.scripted || one.model.startsWith("fake:"));
  const namesOf = (models) => [...new Set(models.map((one) => one.model.split(":").at(-1)))].join(", ");
  const real = namesOf(recording.info.models.filter((one) => !isScripted(one)));
  const scripted = namesOf(recording.info.models.filter(isScripted));
  if (real && scripted) return `${words} Real model: ${real}. Scripted model, which plays a fixed script: ${scripted}.`;
  return `${words} ${scripted ? `The model is scripted, it plays a fixed script: ${scripted}.` : `The model is a real AI model: ${real}.`}`;
}

// Open the spec one run wrote, as a sheet. `run` is the run's record: { file, data }.
export function openSpecOf(run, opener = null) {
  openSheet({
    icon: "file-code",
    name: "API spec",
    zone: "system",
    question: "What did the agent write?",
    body: [sheetLine(`The spec that run ${run.data.run} submitted, written by `, modelIn(run.data), "."), yamlBlock(run.data.spec)],
    source: `data/${run.file}`,
    opener,
  });
}

// ---- The text rules of task 011, for what a scenario shows under the line and in a sheet of
// its own (docs/DESIGN.md, "The text inside a box"). The looks are the shared ones of chain.css.

// A name from the records (a field, a path, a model's id) is set in the mono face.
export const code = (name) => el("code", { class: "mono", text: String(name) });

// A sentence that holds names from the records: each name goes in the mono face, and the words
// around it stay in the text face. `names` are the names to look for, as the records write
// them. A word in [[brackets]] can still be pressed (terms.js). It gives back a list of pieces.
// A "regular expression" is a pattern to look for in a text. `(?<![\w/])` says "no letter and no
// slash right before", so the name "email" is not found inside "email_address".
export function withNames(sentence, names = []) {
  const known = [...new Set(names.filter(Boolean).map(String))].sort((a, b) => b.length - a.length);
  if (!known.length) return withTerms(sentence);
  const asPattern = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?<![\\w/])(${known.map(asPattern).join("|")})(?![\\w])`);
  // `split` with a pattern in brackets keeps what it found: every second piece is a name.
  return String(sentence).split(pattern).map((piece, index) => (index % 2 ? code(piece) : withTerms(piece)));
}

// The code names in a sentence of a record, found by their shape: small letters joined by an
// underscore ("is_admin", "delete_customer"). No plain word is written that way.
export const codeNamesIn = (sentence) => String(sentence).match(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g) ?? [];

// One idea per row: a small quiet label, then its value. `rows` are [label, ...value]. A value
// is text, an element or a list of pieces: it is put in one <span>, so a sentence with a name
// in it wraps as one sentence. A row that is null is left out.
export function facts(rows, look = "") {
  return el(
    "dl",
    { class: `level2-facts ${look}`.trim() },
    rows.filter(Boolean).map(([label, ...value]) => el("div", {}, el("dt", { text: label }), el("dd", {}, el("span", {}, value)))),
  );
}

// A change as a before and an after, side by side: what was removed on the left, what was
// added on the right, row by row. `pairs` are [removed, added]. Either may be missing.
export function changeTable(before, after, pairs, look = "") {
  const cell = (text, tag, change) => el("td", { "data-change": text ? change : "none" }, text ? el(tag, { text }) : "");
  return el(
    "table",
    { class: `change ${look}`.trim() },
    el("thead", {}, el("tr", {}, el("th", { scope: "col", text: before }), el("th", { scope: "col", text: after }))),
    el("tbody", {}, pairs.map(([removed, added]) => el("tr", {}, cell(removed, "del", "removed"), cell(added, "ins", "added")))),
  );
}

// The model of a run, as pieces for a sentence: its name in the mono face, and the plain words
// "a scripted model" where it is one. `run` is a run's record, or { model, model_is_scripted }.
export const modelIn = (run) => [code(run.model.split(":").at(-1)), run.model_is_scripted ? " (a scripted model)" : ""];

// The one sentence at the top of a sheet, where it holds a name from the records. A sheet
// takes its `line` as plain text (sheet.js), so a line with a name in it is the first piece
// of the sheet's body. The class is the sheet's own, from panel.css.
export const sheetLine = (...pieces) => el("p", { class: "inside-line" }, pieces);
