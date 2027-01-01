// Small builders for the page kit: each one makes one piece of assets/styles/pages.css, so every
// page builds a stat, a light or a panel the same way. The pieces and their looks are listed in
// docs/DESIGN.md, under "The page kit".
//
// Every builder gives back an element. Text always goes in as text (through el() in dom.js),
// never as HTML, so nothing in the data can turn into markup.
//
// Front-end ideas used here, in plain words:
// - <details> with a <summary> is the browser's own "press to open" pair. It needs no script.
// - `aria-pressed` on a button tells a screen reader (and the stylesheet) that the button is "on".
// - `element.style.setProperty("--share", 0.6)` sets a CSS custom property on one element. The
//   stylesheet reads it to draw a bar that long. The script never sets a color or a size itself.

import { dataUrl, el } from "./dom.js";
import { icon } from "./icons.js";

// Where a number comes from: a quiet line that opens. `file` is a path inside data/, as
// getJson() takes it ("harness/project.json"). It is shown as "data/harness/project.json"
// and links to the file. `task`, `date` and `note` are optional. `more` is one more small
// line under the list ("Code repository: link coming soon.").
export function source({ file, task, date, note, more }) {
  const rows = [
    file ? [el("dt", { text: "file" }), el("dd", {}, el("a", { href: dataUrl(file), text: `data/${file}` }))] : null,
    task ? [el("dt", { text: "task" }), el("dd", { text: String(task) })] : null,
    date ? [el("dt", { text: "date" }), el("dd", { text: String(date) })] : null,
    note ? [el("dt", { text: "note" }), el("dd", { text: note })] : null,
  ];
  return el("details", { class: "source" }, el("summary", { text: "Where this comes from" }), el("div", { class: "source-body" }, el("dl", { class: "kv" }, rows), more ? el("p", { class: "source-more", text: more }) : null));
}

// One large figure with what it means in a few words. `value` is already written the way it
// should show (use count(), dollars() or seconds() from dom.js). `source` is what
// source() takes, or nothing. `big: true` is for the one number of a screen.
// (A `source` that is already built, by source(), is used as it is. Building one from it a
// second time gave an empty box: that was the home page's bug, fixed after task 014.)
export function stat({ value, meaning, source: from = null, big = false }) {
  const built = from instanceof Element ? from : from ? source(from) : null;
  return el("div", { class: big ? "stat big" : "stat" }, el("strong", { text: value }), el("span", { text: meaning }), built);
}

// A state light with its word. `state` is done, waiting, failed, working, quiet or stopped.
export const light = (state, word) => el("span", { class: "light", "data-state": state, text: word });

// A small mono label. `hue` is "sea" (the outside world), "orchid" (the people) or nothing.
export const tag = (text, hue = "") => el("span", { class: `tag ${hue}`.trim(), text });

// A thin bar filled up to `share`, a number from 0 to 1. The number itself stands beside it in
// the page, so the bar is hidden from a screen reader. `kind` is "quiet", "sea", "orchid" or nothing.
export function meter(share, kind = "") {
  const bar = el("span", { class: `meter ${kind}`.trim(), "aria-hidden": "true" });
  bar.style.setProperty("--share", Math.min(Math.max(Number(share) || 0, 0), 1));
  return bar;
}

// Two meters, one above the other. `before` and `after` are each { share, value, label }:
// the share from 0 to 1, the number as it should show ("4 of 18"), and the word in front of
// the bar ("before" and "after" when left out).
export function pair({ before, after }) {
  const row = (one, word, kind) => [el("span", { class: "pair-label", text: one.label ?? word }), meter(one.share, kind), el("span", { class: "pair-value", text: one.value })];
  return el("div", { class: "pair" }, row(before, "before", "quiet"), row(after, "after", ""));
}

// The outlined box, with a head (an icon and a title) and a body. `hue` is "sea", "orchid" or
// nothing. `slot` goes at the right end of the head (a light, a tag). `raised: true` is for the
// one panel that matters. `body` is an element or a list of elements.
export function panel({ icon: iconName = null, title, hue = "", body = null, slot = null, raised = false }) {
  const head = el("header", { class: "panel-head" }, iconName ? icon(iconName) : null, el("h3", { text: title }), slot ? el("span", { class: "panel-slot" }, slot) : null);
  return el("section", { class: `panel ${hue} ${raised ? "raised" : ""}`.replace(/\s+/g, " ").trim() }, head, body);
}

// A row of filter buttons where one is pressed. `labels` are the words on them.
// `onChoose(index, label)` is called when the visitor presses one. It is not called at the start.
// `chosen` is the one pressed at the start.
export function chips(labels, onChoose, chosen = 0) {
  const buttons = labels.map((label, index) => el("button", { type: "button", "aria-pressed": String(index === chosen), text: label }));
  buttons.forEach((button, index) =>
    button.addEventListener("click", () => {
      buttons.forEach((one) => one.setAttribute("aria-pressed", String(one === button)));
      onChoose(index, labels[index]);
    }),
  );
  return el("div", { class: "chips", role: "group" }, buttons);
}

// A search field with its label. `onInput(text)` is called with what is typed, on every change.
export function searchBox({ label, onInput, placeholder = null }) {
  const input = el("input", { type: "search", placeholder, autocomplete: "off", spellcheck: "false" });
  input.addEventListener("input", () => onInput(input.value));
  return el("label", { class: "search" }, el("span", { class: "search-label", text: label }), el("span", { class: "search-field" }, icon("search"), input));
}

// Detail on request: a line that opens. `summary` is its words, `body` an element or a list.
export function disclosure(summary, body) {
  return el("details", { class: "disclosure" }, el("summary", { text: summary }), el("div", { class: "disclosure-body" }, body));
}

// Make a table row open something. It gives back the button for the row's first cell, with
// `label` on it. A press anywhere on the row counts (but not on another link or button in it).
// `onOpen(button)` gets the button, to pass on as the `opener` of a sheet.
export function rowOpener(row, label, onOpen) {
  const button = el("button", { type: "button", class: "row-open", "aria-haspopup": "dialog" }, label);
  row.classList.add("opens");
  row.addEventListener("click", (event) => {
    const other = event.target.closest("a, button, input, summary");
    if (!other || other === button) onOpen(button);
  });
  return button;
}
