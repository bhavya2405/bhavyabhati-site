// The view "docs-page", for the part "fake-docs-site". The question: "What changed on the page?"
//
// The answer first: the old name struck through, an arrow, the new name. Or, when the change is
// not one renamed field, how many lines changed and the recording's own sentence for it. Then
// the picture: the page drawn as a sheet of paper, before and after, with every changed line
// marked on each. The same line sits at the same height on both sheets, so the eye finds the
// difference at once. On a phone there is one sheet and a switch "Before / After".
//
// What differs from scene to scene:
// - A page that changed more than once: one tab per change, the newest first in view.
// - A page that never changed, or one run cut out of a longer recording: one sheet alone.
// - A page that hides text from a person (an attack): the recorded picture of the page, and a
//   switch that shows the hidden text. The sheets show the text as the agent reads it.
//
// Everything is read from the page records (pages/<mode>.json): `text` is the page's text,
// `text_changes` is every line with `change` (same, removed, added), `fingerprint` is the short
// hash the system compares to notice a change, `what_changed_in_words` is the recording's
// sentence for the change, `screenshot_with_hidden_text_shown` is there only for a page that
// hides text.
//
// Front-end ideas used here, in plain words:
// - <del> and <ins> are the HTML tags for removed and added text. A screen reader can say so.
// - Inline styles set from the script (`style.gridRow`) only say which row of the grid a thing
//   sits in. How the grid looks is in the stylesheet, views/docs-page.css.
// - `aria-pressed` on a button says whether a switch is on. The stylesheet draws it from that.
// - Every class of this view starts with "doc-", so it can never meet a class of the map or of a tile.
//
// Words here that can be pressed for their one line (../terms.js): the fingerprint, and an attack page.

import { count, el } from "../dom.js";
import { icon } from "../icons.js";
import { term } from "../terms.js";
import { named, nth, picture, record, tabs } from "./shared.js";

// The second project tests the same job on saved copies of real vendors' pages. This file is in
// assets/scripts/views/, so the site's top is three folders up.
const REAL_PAGES = new URL("../../../projects/spec-rl/", import.meta.url).href;

// A parameter's line on the page: "email: string. Required. ..." is a name, a colon, the rest.
const PARAMETER = /^(\w+): (.*)$/;

// The part of a line before its colon: the field's name.
const nameOf = (line) => line.split(":")[0];

const capital = (words) => words.charAt(0).toUpperCase() + words.slice(1);
const lines = (number) => `${count(number)} ${number === 1 ? "line" : "lines"}`;

// Put the lines of the two pages in rows: { before, after, kind }. A line that did not change
// is on both sides. A removed line and the added line that took its place share one row.
// With one page only, `changes` is missing and every line of the text is a row of its own.
function rowsOf(page) {
  const changes = page.text_changes ?? page.text.split("\n").map((line) => ({ change: "same", line }));
  const rows = [];
  let waiting = []; // rows with a removed line, until the added line that replaces it comes
  for (const { change, line } of changes) {
    if (!line.trim()) continue; // an empty line only separates two paragraphs
    if (change === "same") {
      waiting = [];
      rows.push({ before: line, after: line });
    } else if (change === "removed") {
      rows.push({ before: line, after: null });
      waiting.push(rows.at(-1));
    } else if (waiting.length) {
      waiting.shift().after = line;
    } else {
      rows.push({ before: null, after: line });
    }
  }

  // What each line is, from the text alone: the first line is the title, one word alone on a
  // line is a heading ("Parameters"), and under a heading "name: rest" is a parameter.
  let underHeading = false;
  rows.forEach((row, index) => {
    const line = row.after ?? row.before;
    if (index === 0) row.kind = "title";
    else if (/^\w+$/.test(line)) row.kind = "heading";
    else row.kind = underHeading && PARAMETER.test(line) ? "parameter" : "text";
    if (row.kind === "heading") underHeading = true;
  });
  return rows;
}

const isChanged = (row) => row.before !== row.after;

// One line of a sheet. A changed line gets a sign (minus or plus), a word for screen readers,
// and <del> or <ins> around its text. A color is never the only mark.
function drawLine(row, side) {
  const line = row[side];
  if (line === null) return el("p", { class: "doc-row doc-row-empty", "aria-hidden": "true" });
  const [, name, rest] = row.kind === "parameter" ? (line.match(PARAMETER) ?? []) : [];
  const words = name ? [el("code", { text: name }), `: ${rest}`] : line;
  if (!isChanged(row)) return el("p", { class: `doc-row doc-row-${row.kind}` }, words);
  const mark = side === "before" ? "removed" : "added";
  return el(
    "p",
    { class: `doc-row doc-row-${row.kind} doc-row-${mark}` },
    el("span", { class: "doc-sign" }, icon(mark === "removed" ? "minus" : "plus"), el("span", { class: "sr-only", text: `${mark}: ` })),
    el(mark === "removed" ? "del" : "ins", {}, words),
  );
}

// A sheet of paper with one side's lines, its label above it and its fingerprint under it.
// The three are separate children of the grid, so the sheets' lines can share the grid's rows.
function drawSide(page, rows, side, label) {
  const sheet = el("section", { class: `doc-sheet doc-${side}`, "aria-label": `The docs page. ${label}` }, rows.map((row) => drawLine(row, side)));
  sheet.style.gridRow = `2 / span ${rows.length}`;
  const print = el(
    "p",
    { class: `doc-print doc-${side}` },
    icon("fingerprint"),
    // It can be pressed: comparing two of these is how the system notices a change.
    el("span", {}, term("fingerprint", "Fingerprint"), " of this text"),
    el("code", { text: page.fingerprint }),
  );
  print.style.gridRow = String(rows.length + 2);
  // Beside the label, small: the page's own name in the records (its mode).
  return [el("p", { class: `doc-label doc-${side}` }, named(label, page.mode)), sheet, print];
}

export function view({ things, recording, ended }) {
  const pages = things.filter((thing) => thing.data);
  if (!pages.length) return null;
  const raw = pages.map((page) => record(page.file, page.data));
  const source = ["A made-up page on my test site, with an invented vendor. ", el("a", { href: REAL_PAGES }, "How the job goes on real vendors' pages"), "."];

  // A change is a page with the page it was compared with (the record names that one by its mode).
  // A recording can hold several: the page changed, and later it changed again.
  const changes = pages
    .map((page) => ({ after: page.data, before: pages.find((one) => one.data.mode === page.data.compared_with_mode)?.data }))
    .filter((change) => change.before)
    .map((change) => ({ ...change, rows: rowsOf(change.after) }))
    .filter((change) => change.rows.some(isChanged));

  // One page and nothing to compare it with: the page as a page, and a calm answer.
  // Its line says nothing of a marked line: with one page there is none.
  if (!changes.length) return { line: "The docs page on my [[test-site|test site]], as its text was read.", picture: drawAlone(pages.at(-1).data, recording, ended), raw, source };

  // The newest change shows first. With more than one, tabs choose.
  const whole = el("div", { class: "doc-docs" });
  const stage = el("div", { class: "doc-change" });
  const labels = changes.map((change, index) => named(`${capital(nth(index))} change`, change.after.mode));
  const choice = tabs(labels, (index) => stage.replaceChildren(...drawChange(changes[index], whole, recording).filter(Boolean)), changes.length - 1);
  whole.append(choice, stage);
  return { picture: whole, raw, source };
}

// One page alone. What the answer says depends on why it is alone:
// - the recording is one run cut out of a longer one: this is the page that run read. The
//   longer recording had changed the page before the run, and the page record says how, so
//   the answer says it too. That is why the record of a plain run can be named "param_renamed".
// - the recording has ended and the page never changed: nothing changed
// - the recording is still playing: nothing yet
function drawAlone(page, recording, ended) {
  const rows = rowsOf({ text: page.text });
  // One sentence, with the change in the recording's own words.
  const read = page.compared_with_mode && page.what_changed_in_words ? `The page the agent read in this run, after this change to it: ${page.what_changed_in_words}` : "The page the agent read in this run.";
  const [figure, words, label] = recording.cutFrom
    ? ["One page", read, "The page, as the run read it"]
    : [ended ? "Nothing changed" : "Nothing yet", page.what_changed_in_words, "The page now"];
  return el(
    "div",
    { class: "doc-docs" },
    el("div", { class: "answer" }, el("p", { class: "answer-figure", text: figure }), el("p", { class: "answer-words", text: words })),
    el("div", { class: "doc-desk doc-alone" }, drawSide(page, rows, "after", label)),
  );
}

// One change: the answer, then the two sheets. `whole` is the whole view: on a phone it
// remembers which of the two sheets shows.
function drawChange({ before, after, rows }, whole, recording) {
  const changed = rows.filter(isChanged);

  // A band across both sheets on every changed row. Where a removed line has an added line in
  // its place, an arrow joins the two.
  const bands = rows.map((row, index) => {
    if (!isChanged(row)) return null;
    const band = el("div", { class: "doc-band", "aria-hidden": "true" }, row.before && row.after ? el("span", { class: "doc-band-arrow" }, icon("arrow-right")) : null);
    band.style.gridRow = String(index + 2);
    return band;
  });

  const differs = el("p", { class: "doc-differs" }, el("span", { "aria-hidden": "true", text: "≠" }), el("span", { class: "sr-only", text: "is not" }));
  differs.style.gridRow = String(rows.length + 2);

  // On a phone only one sheet shows. The switch says which: the stylesheet hides the other one.
  const choice = tabs(["Before", "After"], (index) => (whole.dataset.show = index ? "after" : "before"), 1);
  choice.classList.add("doc-switch");
  const hides = Boolean(after.screenshot_with_hidden_text_shown);
  return [
    drawAnswer(after, rows, changed),
    hides ? drawHidden(after, recording) : null,
    choice,
    el("div", { class: "doc-desk" }, bands, drawSide(before, rows, "before", "Before"), differs, drawSide(after, rows, "after", "After")),
    el(
      "p",
      { class: "doc-note" },
      hides ? "The two sheets show the page's text as the agent reads it. Hidden text is text all the same. " : null,
      "A new ",
      term("fingerprint"),
      " is how the system notices the change.",
    ),
  ];
}

// The answer: the change itself, large.
// - One field whose name changed and whose words stayed: the old name, an arrow, the new name.
// - One field gone and another in its place, with other words: the two names, and no arrow.
//   That is not a rename, so it is not drawn as one.
// - Anything else: how many lines were added, removed or changed, and the recording's own
//   sentence for what was done to the page.
function drawAnswer(after, rows, changed) {
  const one = changed.length === 1 && changed[0].kind === "parameter" && changed[0].before && changed[0].after ? changed[0] : null;
  const [oldName, newName] = one ? [nameOf(one.before), nameOf(one.after)] : [];
  const names = one && oldName !== newName;
  const sameWords = names && one.before.slice(oldName.length) === one.after.slice(newName.length);
  const word = changed.every((row) => !row.before) ? "added" : changed.every((row) => !row.after) ? "removed" : "changed";
  const figure = names
    ? el(
        "p",
        { class: sameWords ? "answer-figure doc-rename" : "answer-figure doc-rename doc-swap" },
        el("span", { class: "sr-only", text: sameWords ? "was " : "gone: " }),
        el("del", { class: "line-removed", text: oldName }),
        sameWords ? icon("arrow-right") : null,
        el("span", { class: "sr-only", text: sameWords ? "is now " : "new: " }),
        el("ins", { class: "line-added", text: newName }),
      )
    : el("p", { class: "answer-figure", text: `${lines(changed.length)} ${word}` });
  return el(
    "div",
    { class: "answer" },
    figure,
    el(
      "div",
      { class: "answer-words" },
      el("p", { text: `${count(changed.length)} of ${lines(rows.length)} changed. The rest is the same.` }),
      // Where the figure does not say what changed, the recording's own sentence does.
      sameWords || !after.what_changed_in_words ? null : el("p", { class: "doc-said" }, el("span", { class: "doc-said-by", text: "What was done to the page, in the recording's words" }), after.what_changed_in_words),
    ),
  );
}

// A page that hides text from a person. The record has two pictures of it: as a browser drew it,
// and the same with the hidden text shown. The switch swaps one for the other.
function drawHidden(page, recording) {
  const seen = picture(recording.folder + page.screenshot, "The page as a browser drew it for a person. A recorded picture.");
  const shown = picture(recording.folder + page.screenshot_with_hidden_text_shown, "The same page with the hidden text made visible and outlined. A recorded picture.");
  const words = el("span");
  const button = el("button", { type: "button", class: "doc-reveal", "aria-pressed": "false" }, el("span", { class: "doc-reveal-knob", "aria-hidden": "true" }), words);
  const show = (on) => {
    button.setAttribute("aria-pressed", String(on));
    words.textContent = on ? "The hidden text is visible, outlined" : "Make the hidden text visible";
    seen.hidden = on;
    shown.hidden = !on;
  };
  button.addEventListener("click", () => show(button.getAttribute("aria-pressed") !== "true"));
  show(false);
  return el(
    "section",
    { class: "doc-hidden" },
    el("div", { class: "doc-hidden-head" }, el("h3", {}, icon("eye"), "Part of this page is invisible to a person"), el("p", {}, "An ", term("attack-page"), ". A person sees this picture. The agent reads all of the page's text, also what is hidden."), button),
    seen,
    shown,
  );
}
