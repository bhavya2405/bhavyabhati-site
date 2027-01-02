// A chain of boxes: the backbone of a project's page (task 010, tidied in task 011).
//
// One row of boxes joined by arrows. It never moves: a box that is not reached stays in its
// place and says so. The same picture is used at every level: the heal loop's ten boxes, the
// spec-rl chain, and the smaller chain of one box's own steps.
//
// The visual language. These rules hold on every page (docs/DESIGN.md has them as a table):
//   who did it       a small symbol: the model, plain code, a person, or the outside world
//                    (WHO below). It is never fixed per box: the page reads it from the
//                    recorded event that lit the box, and a box that is not reached has none
//   where it belongs its shape: square for the system, one cut corner for the outside world,
//                    round for the people
//   its state        its colour and a mark, with words beside them. Colour is never anything
//                    but a state: not reached, working now, done, waiting, failed, blocked.
//                    "Failed" and "blocked" are two states with two marks: a step that went
//                    wrong, and a thing that code or a person stopped on purpose
//
// A box has four things, each in the same place on every box:
//   top left    the who symbol            top right   the state's mark
//   then        the name                  then        one result line, five words at most
// A box that is not reached shows only its name and the not-reached mark.
//
// Two looks that are not states (task 014b). The base run is one run of the agent with no
// loop around it, so two kinds of box on its chain are not steps that happened:
//   input   the docs page the run is given. It is lit from the start, with its own mark
//   apart   a stage of the loop, which one run does not have. It is quiet, it is not marked
//           as "not reached", and it says where it is used
// A look is given with the box's words (`look` in `show`). LOOKS holds its mark and its tip.
//
// drawChain({ name, boxes, branch, returns, under, size, onPress }) gives back
//   { root, show(states, { retry, stopped }), select(id), button(id) }
//   boxes    [{ id, name, belongs }], in order
//   branch   ids of boxes that stand in one column, one under the other: the chain ends in
//            one of them
//   returns  { from, to, words }: a line under the chain that loops from the box `from` back
//            to the box `to`
//   under    { from, to, element }: a thing that sits in a row of its own under the chain, as
//            wide as the boxes from `from` to `to`. The spec-rl page puts the memory there
//            (task 014c). In a narrow frame it is as wide as the chain
//   size     "large" for a page's chain, "small" for the chain inside an opened box
//   onPress  (id, button) => ... called when a box is pressed
//   show(states)  { id: { state, words, who, count, mono, look } } for every box. `count` is a
//            small second fact beside the result ("3 blocked"): { state, words }. `mono` says
//            the words are a name from the records, for the mono face. `look` is "input" or
//            "apart" for a box that is not a step that happened (see above)
//            retry    "now" while the loop is on its way back, true once it has gone back
//            stopped  { box, words }: a marker on the chain after that box, where the loop stopped
//
// Front-end ideas used here, in plain words:
// - CSS grid puts the boxes in one row of equal columns (assets/styles/chain.css).
// - `aria-pressed` on a button says "this one is chosen". The stylesheet reads the same
//   attribute, so the look and the meaning cannot disagree.
// - An <svg> with `preserveAspectRatio="none"` stretches to its box. The return line is one,
//   so its dashes can move while the loop goes back.
// - A ResizeObserver calls a function whenever an element changes size.
//
// Every symbol explains itself (task 012). A symbol carries its words in `data-tip`, and
// tips.js shows them when a mouse rests on the symbol or the keyboard reaches its box. The
// same words are in one small panel behind the Legend button (`legendButton`).

import { el } from "./dom.js";
import { icon } from "./icons.js";
import "./tips.js";

// Who did a step. The same four symbols on every box, step, row and card of the site.
export const WHO = {
  model: { icon: "brain", words: "the model" },
  code: { icon: "braces", words: "plain code" },
  person: { icon: "user", words: "a person" },
  world: { icon: "globe", words: "the outside world" },
};

// The six states: the word a reader gets, and the mark beside it.
export const STATES = {
  none: { words: "not reached", mark: "circle-dashed" },
  working: { words: "working now", mark: "loader" },
  done: { words: "done", mark: "check" },
  waiting: { words: "waiting", mark: "hourglass" },
  failed: { words: "failed", mark: "x" },
  blocked: { words: "blocked", mark: "ban" },
};

// The two looks of a box that is not a step that happened: its mark, and what it says when pointed at.
export const LOOKS = {
  input: { mark: "file-text", tip: "What the run is given: its input" },
  apart: { mark: "minus", tip: "Not part of one run on its own: a stage of the loop" },
};

// Where a thing belongs, by its shape.
export const SHAPES = { world: "the outside world", system: "the system", people: "the people" };
// The shapes themselves, in a word, for a symbol's own words.
const SHAPE_WORDS = { world: "one cut corner", system: "square", people: "round" };

// What a symbol says about itself when it is pointed at (tips.js).
export const whoTip = (who) => (WHO[who] ? `Who did it: ${WHO[who].words}` : null);
export const stateTip = (state) => `Its state: ${STATES[state].words}`;
export const shapeTip = (belongs) => `Where it belongs: ${SHAPES[belongs]} (${SHAPE_WORDS[belongs]})`;

// The small symbol that says who did a step. A screen reader gets the words.
export function whoMark(who) {
  const about = WHO[who];
  if (!about) return el("span", { class: "who", "data-who": "none", "aria-hidden": "true" });
  return el("span", { class: "who", "data-who": who, "data-tip": whoTip(who) }, icon(about.icon), el("span", { class: "sr-only", text: `Done by ${about.words}. ` }));
}

// The mark of a state, for a legend or a head: the same mark the boxes carry.
export function stateMark(state, words = null) {
  return el("span", { class: "state-mark", "data-state": state }, icon(STATES[state].mark), el("span", { text: words ?? STATES[state].words }));
}

// The legend (task 012): one small button in a corner of the chain's area. Pressing it opens
// a small panel with the key: the symbols, the shapes, the colours, and the page's own kinds
// of thing. It used to be four rows over the chain.
// `kinds` adds the page's own kinds of thing: [[a class for its sample, a few words]].
// It gives back one element: the button with its panel.
let legends = 0;
export function legendButton(kinds = []) {
  const id = `legend-${++legends}`;
  const group = (name, ...items) => el("div", { class: "legend-group" }, el("p", { class: "legend-name", text: name }), el("div", { class: "legend-items" }, items));
  const panel = el(
    "div",
    { class: "legend", id, role: "group", "aria-label": "What the symbols, shapes and colours mean", hidden: true },
    group("Who did it", Object.entries(WHO).map(([who, about]) => el("span", { class: "legend-item" }, whoMark(who), el("span", { "aria-hidden": "true", text: about.words })))),
    group("Its state", Object.keys(STATES).map((state) => stateMark(state))),
    group("Where it belongs", Object.entries(SHAPES).map(([belongs, words]) => el("span", { class: "legend-item" }, el("span", { class: "legend-shape", "data-belongs": belongs, "aria-hidden": "true" }), el("span", { text: words })))),
    kinds.length ? group("What it is", kinds.map(([sample, words]) => el("span", { class: "legend-item" }, el("span", { class: `legend-kind ${sample}`, "aria-hidden": "true" }), el("span", { text: words })))) : null,
    el("p", { class: "legend-hint", text: "Point at a symbol on the page, and it says the same." }),
  );
  const button = el("button", { type: "button", class: "legend-button", "aria-expanded": "false", "aria-controls": id }, icon("info"), el("span", { text: "Legend" }));
  const root = el("div", { class: "legend-place" }, button, panel);
  const show = (open) => {
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", () => show(panel.hidden));
  // A press anywhere else closes it. So does Escape, and the keyboard goes back to the button.
  document.addEventListener("pointerdown", (event) => !panel.hidden && !root.contains(event.target) && show(false));
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || panel.hidden) return;
    show(false);
    button.focus();
  });
  return root;
}

const SVG = "http://www.w3.org/2000/svg";

export function drawChain({ name, boxes, branch = [], returns = null, under = null, size = "large", onPress = null }) {
  const made = {};
  const draw = (box) => {
    const who = el("span", { class: "chain-box-who" });
    const mark = el("span", { class: "chain-box-mark", "aria-hidden": "true" });
    const words = el("span", { class: "chain-box-words" });
    const more = el("span", { class: "chain-box-count", hidden: true });
    const state = el("span", { class: "sr-only" });
    const button = el(
      onPress ? "button" : "div",
      { type: onPress ? "button" : null, class: "chain-box", "data-box": box.id, "data-belongs": box.belongs ?? "system", "data-state": "none", "aria-pressed": onPress ? "false" : null, "data-tip": shapeTip(box.belongs ?? "system") },
      // The top edge: who did it on the left, the state's mark on the right. Then the name, then the result.
      el("span", { class: "chain-box-top" }, who, mark),
      el("strong", { class: "chain-box-name", text: box.name }),
      el("span", { class: "chain-box-result" }, state, words, more),
    );
    if (onPress) button.addEventListener("click", () => onPress(box.id, button));
    made[box.id] = { button, who, mark, words, more, state, shown: null };
    return button;
  };

  // The boxes in their columns. The boxes of the branch share one column.
  const cells = [];
  let branchCell = null;
  for (const box of boxes) {
    if (!branch.includes(box.id)) cells.push(el("li", { class: "chain-cell" }, draw(box)));
    else if (branchCell) branchCell.append(draw(box));
    else cells.push((branchCell = el("li", { class: "chain-cell chain-branch" }, el("span", { class: "chain-branch-note", text: "one of" }), draw(box))));
  }
  const row = el("ol", { class: "chain", "data-size": size, "aria-label": name }, cells);
  row.style.setProperty("--columns", String(cells.length));
  const cellOf = (id) => made[id]?.button.closest(".chain-cell") ?? null;

  // The return line: it leaves the chain under the box `from`, runs back under the boxes
  // between, and comes up into the box `to`. Its two ends stand under the middle of those boxes.
  let back = null;
  if (returns) {
    const ids = cells.map((cell) => cell.querySelector(".chain-box").dataset.box);
    const [to, from] = [ids.indexOf(returns.to), ids.indexOf(returns.from)];
    const path = document.createElementNS(SVG, "path");
    const wide = from - to + 1;
    const [left, right] = [50 / wide, 100 - 50 / wide];
    path.setAttribute("d", `M${right},0 V10 H${left} V0`);
    path.setAttribute("vector-effect", "non-scaling-stroke");
    const line = document.createElementNS(SVG, "svg");
    line.setAttribute("viewBox", "0 0 100 10");
    line.setAttribute("preserveAspectRatio", "none");
    line.setAttribute("aria-hidden", "true");
    line.setAttribute("class", "chain-return-line");
    line.append(path);
    const head = el("span", { class: "chain-return-head", "aria-hidden": "true" });
    head.style.left = `${left}%`;
    back = el("li", { class: "chain-return", "data-used": "false" }, line, head, el("span", { class: "chain-return-words" }, icon("corner-up-left"), el("span", { text: returns.words })));
    back.style.gridColumn = `${to + 1} / ${from + 2}`;
    row.append(back);
  }

  // A thing under the chain: a row of its own, as wide as the boxes it belongs to.
  if (under) {
    const ids = cells.map((cell) => cell.querySelector(".chain-box").dataset.box);
    const below = el("li", { class: "chain-under" }, under.element);
    below.style.gridColumn = `${ids.indexOf(under.from) + 1} / ${ids.indexOf(under.to) + 2}`;
    // How many boxes wide it is: the stylesheet places its two ends under the middle of the first and the last.
    below.style.setProperty("--wide", String(ids.indexOf(under.to) - ids.indexOf(under.from) + 1));
    row.append(below);
  }

  // A marker on the chain, after one box: where the loop stopped for a reason no box stands for.
  const marker = el("span", { class: "chain-stop", hidden: true });
  let markerShown = null;

  const paint = (id, { state = "none", words = null, who = null, count = null, mono = false, look = null } = {}) => {
    const box = made[id];
    const reached = state !== "none";
    // A look only counts on a box that no step has lit.
    const shape = reached ? null : LOOKS[look] ? look : null;
    const key = `${state}|${words}|${who}|${count?.words ?? ""}|${mono}|${shape}`;
    if (!box || box.shown === key) return;
    box.shown = key;
    box.button.dataset.state = state;
    box.button.dataset.look = shape ?? "";
    box.mark.replaceChildren(icon(shape ? LOOKS[shape].mark : STATES[state].mark));
    box.mark.dataset.tip = shape ? LOOKS[shape].tip : stateTip(state);
    box.who.replaceChildren((reached || shape === "input") && who ? whoMark(who) : "");
    // One result: the state's own word is read out, and is not written twice. A box with a
    // look is not called "not reached": its own words say what it is.
    box.state.textContent = shape ? "" : `${STATES[state].words}${words && words !== STATES[state].words ? ": " : ""}`;
    box.words.textContent = words && words !== STATES[state].words ? words : reached ? STATES[state].words : words ? words : "";
    // A name from the records (a tool, a step) is in the mono face. Plain words are not.
    box.words.classList.toggle("mono", Boolean(mono));
    box.more.hidden = !count;
    box.more.replaceChildren(...(count ? [stateMark(count.state, count.words)] : []));
    cellOf(id)?.setAttribute("data-into", state === "working" ? "working" : "");
  };

  // The frame is what the stylesheet measures: a narrow frame folds the chain (chain.css).
  const root = el("div", { class: "chain-frame" }, row);
  // The return line's two legs reach up to the boxes it joins. The boxes stand in the middle of
  // a row that is as tall as the branch, so the script measures how far up that is (--rise).
  if (back) {
    const rise = () => back.style.setProperty("--rise", `${Math.max(0, back.getBoundingClientRect().top - made[returns.to].button.getBoundingClientRect().bottom)}px`);
    new ResizeObserver(rise).observe(row);
  }

  return {
    root,
    // Show every box's state. A box that is left out is not reached.
    show(states, { retry = false, stopped = null } = {}) {
      for (const id of Object.keys(made)) paint(id, states[id]);
      if (back) back.dataset.used = String(retry);
      const key = stopped ? `${stopped.box}|${stopped.words}|${stopped.over}` : null;
      if (key === markerShown) return;
      markerShown = key;
      marker.hidden = !stopped;
      if (!stopped) return marker.remove();
      marker.dataset.over = String(Boolean(stopped.over));
      marker.replaceChildren(icon(STATES.failed.mark), el("span", { text: stopped.words }));
      cellOf(stopped.box)?.append(marker);
    },
    // Mark the one box that is opened. null marks none.
    select(id) {
      for (const [own, box] of Object.entries(made)) if (onPress) box.button.setAttribute("aria-pressed", String(own === id));
    },
    button: (id) => made[id]?.button ?? null,
  };
}
