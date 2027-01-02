// Level 2: one box, opened in place (task 010, tidied in task 011).
//
// A page has three levels, and the same picture at each:
//   1  the recording     the chain and its time chart
//   2  inside one box    this file: the box's own steps as a smaller chain with its own time
//                        chart, and what the records say about it
//   3  the record        the views the site already has, opened from here as they are
//
// The visitor never leaves the page to go down a level. "Back to the chain" leads up again.
//
// An opened box says the same things in the same order, every time:
//   what it is                          one line
//   who does it                         the symbol and a sentence, from the recording
//   the tool behind it
//   what happened in this recording     the recording's own sentence, then the box's own steps
//   the evidence                        one idea per row: a small quiet label, then its value
//   the ways into the record            the buttons to level 3
// Code, ids and field names are in the mono face, everything else in the text face. A change
// is shown as a before and an after, side by side, with the lines aligned.
//
// drawLevel2({ name, onClose }) gives back { root, show(thing, now), shown, focus() }
// `thing` is what the page worked out for the opened box:
//   key       what is opened ("box:agent"). The same key again only brings the times up to date
//   level     the small words over the name ("Inside one box")
//   name, icon, belongs             as on the box itself. `icon` is a part's own icon
//   state, words, count             the box's state, its few words, and a second small fact
//   is        one line: what the box is
//   who, whoWords, tool             who does it (from the recording), and the tool behind it
//   said      the recording's own sentence for the box, or null
//   groups    [{ name, short, steps }] the box's own steps (loop-chain.js, insideOf)
//   facts     [{ label, value, mono }] the box's evidence
//   change    [{ change: "removed" | "added", line }] what changed on a page
//   notes     sentences about the box. A word in [[brackets]] can be pressed (terms.js)
//   records   [{ label, onPress(button) }] the ways down to level 3
//   empty     one line for a box with nothing to show yet
//   chartAbove  true where the page's own time chart already shows these very steps (one
//             run on its own): the small chain is drawn, and no second chart under it
//
// Front-end idea used here: the element is built once per opened box, and `show(thing, now)`
// only moves its small time chart. So nothing flickers while a recording plays.
//
// On a phone the opened box is a sheet (task 014d). It covers the whole screen, as every other
// thing that opens does there, and "Back to the chain" is its Close. The element stays where
// it is in the page: panel.css lays it over the screen (`position: fixed`). This file adds
// what a sheet needs besides its look:
//   - the phone's back button closes it (back.js)
//   - the keyboard starts on its name, Escape closes it, and Tab stays inside it
//   - it says to a screen reader that it is a dialog over the page
// `window.matchMedia("(max-width: 46rem)")` answers "is the window as narrow as a phone right
// now?". It is the same question the stylesheets ask with `@media (max-width: 46rem)`.

import { closeOnBack } from "./back.js";
import { drawChain, stateMark, whoMark, WHO } from "./chain.js";
import { count, el } from "./dom.js";
import { icon } from "./icons.js";
import { wholeWords } from "./loop-chain.js";
import { withTerms } from "./terms.js";
import { drawTimeChart } from "./timechart.js";

// Is the window as narrow as a phone? Then the opened box is a sheet over the whole screen.
const phone = window.matchMedia("(max-width: 46rem)");

const WORDS = {
  back: "Back to the chain",
  close: "Close", // the same button, on a phone, where the opened box is a sheet
  is: "What it is",
  who: "Who does it",
  tool: "The tool behind it",
  said: "In this recording",
  steps: "Its own steps",
  evidence: "The evidence",
  change: "What changed",
  before: "Before",
  after: "After",
  moreLines: (lines) => `${count(lines)} more changed ${lines === 1 ? "line" : "lines"} in the page's record.`,
  notes: "What happens here",
  records: "The record",
  recordsLine: "Exactly what happened, in the views built for it.",
  pressStep: "Press a step to open its record.",
};

// A change shows this many rows at most. The page's own record has every line.
const CHANGE_ROWS = 6;

// A change as a before and an after: removed lines on the left, added lines on the right,
// row by row, so a renamed field stands beside its old name.
function drawChange(lines) {
  const removed = lines.filter((one) => one.change === "removed");
  const added = lines.filter((one) => one.change === "added");
  const rows = Math.min(Math.max(removed.length, added.length), CHANGE_ROWS);
  const cell = (one, tag) => el("td", { "data-change": one ? one.change : "none" }, one ? el(tag, { text: one.line }) : "");
  const more = Math.max(removed.length, added.length) - rows;
  return el(
    "div",
    { class: "level2-change" },
    el("table", { class: "change" }, el("thead", {}, el("tr", {}, el("th", { scope: "col", text: WORDS.before }), el("th", { scope: "col", text: WORDS.after }))), el("tbody", {}, Array.from({ length: rows }, (unused, index) => el("tr", {}, cell(removed[index], "del"), cell(added[index], "ins"))))),
    more > 0 ? el("p", { class: "level2-hint", text: WORDS.moreLines(removed.slice(rows).length + added.slice(rows).length) }) : null,
  );
}

export function drawLevel2({ name, onClose }) {
  const root = el("section", { class: "level2", "aria-label": name, hidden: true });
  let shown = null; // the key of what is open, with the shape of its steps
  let chart = null;
  let chain = null;
  let group = 0; // which of the box's runs is shown
  let thing = null;
  let left = null; // on a phone: tells back.js that the sheet has closed

  const close = () => onClose?.();
  // It is no sheet any more: it closed, or the window got wide.
  const noSheet = () => {
    root.removeAttribute("role");
    root.removeAttribute("aria-modal");
    left?.();
    left = null;
  };

  // On a phone, the keyboard in the sheet: Escape closes it, and Tab goes from its last
  // control round to its first, so it never lands on the page hidden behind the sheet.
  root.addEventListener("keydown", (event) => {
    if (!phone.matches || event.defaultPrevented) return;
    if (event.key === "Escape") return close();
    if (event.key !== "Tab") return;
    const stops = [...root.querySelectorAll("button, a[href], summary, [tabindex='0']")].filter((one) => one.getClientRects().length);
    const at = stops.indexOf(document.activeElement);
    const to = event.shiftKey ? (at <= 0 ? stops.at(-1) : null) : at === stops.length - 1 ? stops[0] : null;
    if (!to) return;
    event.preventDefault();
    to.focus();
  });
  // A phone turned on its side is wide: the opened box is in its place in the page again, and
  // is no sheet. Turned back, it is a sheet again. It is drawn again for the words on its button.
  phone.addEventListener("change", () => {
    if (!thing) return;
    if (!phone.matches) noSheet();
    shown = null;
    api.show(thing);
  });

  // The steps of one group: the small chain, and its time chart right under it. The chart
  // starts at the group's first step, and its clock counts from there.
  const drawSteps = () => {
    const steps = thing.groups[group]?.steps ?? [];
    if (!steps.length) return null;
    const boxes = steps.map((step, index) => ({ id: String(index), name: step.name, belongs: "system" }));
    const open = (id, button) => steps[Number(id)].open && thing.openStep?.(steps[Number(id)].open, button);
    chain = drawChain({ name: `${thing.name}: its own steps`, boxes, size: "small", onPress: thing.openStep ? open : null });
    // One result per step: its own name in the records (mono), or what it said where that is five words or fewer.
    chain.show(Object.fromEntries(steps.map((step, index) => [String(index), { state: step.state, who: step.who, words: step.code ?? wholeWords(step.says), mono: Boolean(step.code) }])));
    if (thing.chartAbove) return [(chart = null), chain.root].filter(Boolean);
    chart = drawTimeChart({ name: `${thing.name}: how long each step took`, rows: boxes, onPress: thing.openStep ? open : null });
    chart.set(steps.map((step, index) => ({ row: String(index), from: step.from, to: step.to, state: step.state === "working" ? "done" : step.state, says: step.says ?? step.name, moment: step.to <= step.from, open: step.openEnded })), { start: Math.min(...steps.map((step) => step.from)), relative: true });
    chart.setWho(Object.fromEntries(steps.map((step, index) => [String(index), step.who])));
    return [chain.root, chart.root];
  };

  const row = (label, ...value) => el("div", {}, el("dt", { text: label }), el("dd", {}, value));

  const draw = () => {
    // On a phone the opened box is a sheet, and the way back is its Close, as on every sheet.
    const back = el("button", { type: "button", class: "quiet-button level2-back" }, icon(phone.matches ? "x" : "arrow-up"), el("span", { text: phone.matches ? WORDS.close : (thing.back ?? WORDS.back) }));
    back.addEventListener("click", close);
    const groups = thing.groups.filter((one) => one.steps.length);
    // A box that ran more than once: one small button per run.
    const tabs =
      thing.groups.length > 1
        ? el(
            "div",
            { class: "level2-runs", role: "group", "aria-label": "Which run" },
            thing.groups.map((one, index) => {
              const tab = el("button", { type: "button", class: "level2-run", "aria-pressed": String(index === group), text: one.name });
              tab.addEventListener("click", () => {
                group = index;
                shown = null;
                api.show(thing);
              });
              return tab;
            }),
          )
        : null;
    const steps = groups.length ? drawSteps() : null;
    const records = (thing.records ?? []).map((record, index) => {
      const button = el("button", { type: "button", class: index === 0 ? "step-open" : "step-open quiet", "aria-haspopup": "dialog" }, el("span", { text: record.label }), icon("maximize-2"));
      button.addEventListener("click", () => record.onPress(button));
      return button;
    });

    root.dataset.belongs = thing.belongs ?? "system";
    const pieces = [
      el(
        "header",
        { class: "level2-head" },
        el("p", { class: "level2-level", text: thing.level }),
        el("h2", { class: "level2-name", tabindex: "-1" }, thing.icon ? icon(thing.icon, "level2-icon") : null, el("span", { text: thing.name })),
        el("p", { class: "level2-state" }, stateMark(thing.state, thing.words || null), thing.count ? stateMark(thing.count.state, thing.count.words) : null),
        back,
      ),
      // What it is, who does it, the tool behind it, what happened in this recording.
      el(
        "dl",
        { class: "level2-facts level2-about" },
        thing.is ? row(WORDS.is, thing.is) : null,
        thing.who ? row(WORDS.who, whoMark(thing.who), el("span", { text: thing.whoWords ?? WHO[thing.who]?.words ?? "" })) : null,
        thing.tool ? row(WORDS.tool, thing.tool) : null,
        thing.said ? row(WORDS.said, thing.said) : null,
      ),
      steps ? el("div", { class: "level2-steps" }, el("h3", { text: WORDS.steps }), tabs, steps, thing.openStep ? el("p", { class: "level2-hint", text: WORDS.pressStep }) : null) : thing.empty ? el("p", { class: "level2-empty", text: thing.empty }) : null,
      thing.change?.length ? el("div", { class: "level2-evidence" }, el("h3", { text: WORDS.change }), drawChange(thing.change)) : null,
      thing.facts?.length ? el("div", { class: "level2-evidence" }, el("h3", { text: WORDS.evidence }), el("dl", { class: "level2-facts level2-rows" }, thing.facts.map((fact) => row(fact.label, el("span", { class: fact.mono ? "mono" : null, text: fact.value }))))) : null,
      thing.notes?.length ? el("div", { class: "level2-notes" }, el("h3", { text: WORDS.notes }), thing.notes.map((note) => el("p", {}, withTerms(note)))) : null,
      records.length ? el("footer", { class: "level2-records" }, el("div", {}, el("h3", { text: WORDS.records }), el("p", { text: WORDS.recordsLine })), el("div", { class: "level2-doors" }, records)) : null,
    ];
    // A piece the box does not have (no steps yet, no evidence) is left out.
    root.replaceChildren(...pieces.filter(Boolean));
  };

  // What makes two drawings of the same box differ: its state, and the shape of its steps.
  const shapeOf = (one) => [one.key, one.state, one.words, one.count?.words, one.who, one.whoWords, one.said, group, one.groups.map((each) => each.steps.map((step) => `${step.name}:${step.state}`).join(",")).join("|"), (one.facts ?? []).map((fact) => fact.value).join("~"), (one.change ?? []).length, (one.notes ?? []).length, (one.records ?? []).map((record) => record.label).join(",")].join("#");

  const api = {
    root,
    get shown() {
      return thing?.key ?? null;
    },
    // Open a box, or bring the open one up to date. null closes it.
    show(next, now = Infinity) {
      if (!next) {
        thing = shown = chart = chain = null;
        root.hidden = true;
        root.replaceChildren();
        noSheet();
        return;
      }
      const other = next.key !== thing?.key; // another box than the one that is open
      if (next.key !== thing?.key) group = Math.max(0, next.groups.length - 1);
      // While a recording plays, the newest run is the one on the screen.
      else if (next.groups.length > (thing?.groups.length ?? 0)) group = next.groups.length - 1;
      group = Math.min(group, Math.max(0, next.groups.length - 1));
      thing = next;
      const shape = shapeOf(next);
      if (shape !== shown) {
        shown = shape;
        root.hidden = false;
        draw();
      }
      chart?.show(now);
      if (!phone.matches) return;
      // On a phone: it is a sheet. It opens at its top, with the keyboard on its name.
      if (other) root.scrollTop = 0;
      if (left) return;
      left = closeOnBack(close);
      root.setAttribute("role", "dialog");
      root.setAttribute("aria-modal", "true");
      api.focus();
    },
    focus() {
      root.querySelector(".level2-name")?.focus({ preventScroll: true });
    },
  };
  return api;
}
