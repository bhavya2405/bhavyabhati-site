// The lines between the blocks of "The whole system" (task 010, shortened in task 012,
// moved to the one-screen layout in task 013).
//
// Every line is a real connection: a part of one block that, in data/harness/system.json,
// talks to a part of another (`talks_to`). Each carries a few words that say what goes along
// it, right beside it. There is no line for decoration.
//
// system-blocks.js lists the arrows (ARROWS). Each is
//   { id, from, to, word, how, at, parts, waits, after, blocks }
//   from, to   the ids of two blocks
//   word       the words beside the line, one string per row
//   how        "across": level, through the gap between two blocks side by side
//              "down": upright, through the gap between two blocks one above the other
//              "around": out of the side of the first block, up through the gap, and into
//              the side of the second, which stands higher and on the other side of the gap
//   at         where the line runs, as a share from 0 to 1 of the stretch along which the
//              two blocks stand beside each other. So a line always meets both blocks.
//              For "around": how far down the second block's side the line arrives
//   parts      the connections in the data that the arrow stands for, as [part, part] pairs
//
// One more line is not an arrow between two blocks: the connector to the records (WRITES).
// Every part writes there. It is drawn once: a bracket under the blocks of a run, and one
// stem down into the records, with its words beside the stem.
//
// A line lights when the recording uses it (`show(states)`, with each part's state at this
// moment, from loop-chain.js):
//   working    blue, and its dashes move: both parts of one of its connections work right now
//   waiting    amber: its second part waits for a person (`waits`)
//   blocked    the blocked colour: its first part blocked something (`blocks`)
//   used       bright and solid: the recording has lit both parts of one of its connections
//   none       dim and dashed: not used yet
//
// drawSystemLines({ root, blockOf, arrows, writes }) gives back { layer, place(), show(states) }.
// `layer` is an SVG drawing to lay over the blocks. `place()` measures the blocks and moves
// every line.
//
// Front-end ideas used here, in plain words:
// - SVG is the browser's own drawing format. A <path> is a line through points, a <polygon>
//   the arrow's head, a <text> its word.
// - `getBoundingClientRect()` gives where an element is on the screen right now.
// - A ResizeObserver calls a function whenever an element changes size, so the lines follow
//   the blocks when the window gets wider or narrower.
// - `getComputedTextLength()` gives how wide a piece of SVG text is drawn, in pixels.

import { whenResized } from "./dom.js";

const SVG = "http://www.w3.org/2000/svg";
// The length of an arrow's head, in pixels.
const HEAD = 8;
// The height of one row of a line's words, in pixels.
const ROW = 12;
// Two blocks stand "beside each other" when they share at least this many pixels.
const SHARED = 16;
// How far under the blocks of a run the bracket of the records' connector lies, in pixels.
const BRACKET = 9;
// Two blocks stand side by side when the gap between them is at least this wide, in pixels.
const GAP = 24;

function svg(tag, attributes = {}, ...children) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

// The three corners of an arrow head at `tip`, for a line that arrives from `before`.
function headPoints(before, tip) {
  const length = Math.hypot(tip.x - before.x, tip.y - before.y) || 1;
  const [dx, dy] = [(tip.x - before.x) / length, (tip.y - before.y) / length];
  const back = { x: tip.x - dx * HEAD, y: tip.y - dy * HEAD };
  return [tip, { x: back.x - dy * 4, y: back.y + dx * 4 }, { x: back.x + dy * 4, y: back.y - dx * 4 }].map((point) => `${point.x},${point.y}`).join(" ");
}
const pathOf = (points) => points.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" ");

export function drawSystemLines({ root, blockOf, arrows, writes = null }) {
  const layer = svg("svg", { class: "sys-lines", "aria-hidden": "true" });
  const drawn = arrows.map((arrow) => {
    const path = svg("path", { class: "sys-line-path" });
    const head = svg("polygon", { class: "sys-line-head" });
    // The words, one <tspan> per row.
    const rows = arrow.word.map((text) => svg("tspan", {}, text));
    const word = svg("text", { class: "sys-line-word" }, ...rows);
    const group = svg("g", { class: "sys-line", "data-line": arrow.id, "data-state": "none" }, path, head, word);
    layer.append(group);
    return { ...arrow, group, path, head, label: word, rows, used: false };
  });
  // The connector to the records: a bracket, a stem with a head, and its words.
  const bus = writes ? { ...writes, bracket: svg("path", { class: "sys-line-path" }), stem: svg("path", { class: "sys-line-path" }), head: svg("polygon", { class: "sys-line-head" }), label: svg("text", { class: "sys-line-word" }, writes.word), used: false } : null;
  if (bus) layer.append((bus.group = svg("g", { class: "sys-line", "data-line": "writes", "data-state": "none" }, bus.bracket, bus.stem, bus.head, bus.label)));

  // A block's box, measured from the corner of the picture's own frame.
  const boxOf = (id) => {
    const element = blockOf(id);
    if (!element) return null;
    const [box, frame] = [element.getBoundingClientRect(), root.getBoundingClientRect()];
    return { left: box.left - frame.left, top: box.top - frame.top, right: box.right - frame.left, bottom: box.bottom - frame.top, width: box.width, height: box.height };
  };
  // A place in the stretch two blocks share: `at` is a share of that stretch. Where they
  // share too little, the place is the middle between them.
  const shared = (lowA, highA, lowB, highB, at = 0.5) => {
    const [low, high] = [Math.max(lowA, lowB), Math.min(highA, highB)];
    return high - low >= SHARED ? low + (high - low) * at : (low + high) / 2;
  };

  // The points of one arrow, from the edge of one block to the edge of the other.
  const pointsOf = (arrow) => {
    const [a, b] = [boxOf(arrow.from), boxOf(arrow.to)];
    if (!a || !b || !a.width || !b.width) return null;
    if (arrow.how === "across") {
      const y = shared(a.top, a.bottom, b.top, b.bottom, arrow.at);
      return a.right <= b.left ? [{ x: a.right, y }, { x: b.left, y }] : [{ x: a.left, y }, { x: b.right, y }];
    }
    if (arrow.how === "down") {
      const x = shared(a.left, a.right, b.left, b.right, arrow.at);
      return a.bottom <= b.top ? [{ x, y: a.bottom }, { x, y: b.top }] : [{ x, y: a.top }, { x, y: b.bottom }];
    }
    if (arrow.how === "around") {
      // Out of the first block's left side, to the middle of the gap, up, and into the right
      // side of the second block. Only where the two really stand on two sides of a gap.
      if (a.left - b.right < GAP || a.top < b.bottom) return null;
      const x = (a.left + b.right) / 2;
      const [from, to] = [a.top + a.height / 2, b.top + b.height * (arrow.at ?? 0.5)];
      return [{ x: a.left, y: from }, { x, y: from }, { x, y: to }, { x: b.right, y: to }];
    }
    return null;
  };

  const place = () => {
    if (!root.isConnected || !root.offsetWidth) return;
    const frame = root.getBoundingClientRect();
    layer.setAttribute("viewBox", `0 0 ${frame.width} ${frame.height}`);
    for (const arrow of drawn) {
      const points = pointsOf(arrow);
      arrow.group.style.display = points ? "" : "none";
      if (!points) continue;
      const [before, to] = points.slice(-2);
      const length = Math.hypot(to.x - before.x, to.y - before.y) || 1;
      // The line stops a little inside the arrow's head, so its blunt end does not show at the tip.
      const short = { x: to.x - ((to.x - before.x) / length) * (HEAD - 2), y: to.y - ((to.y - before.y) / length) * (HEAD - 2) };
      arrow.path.setAttribute("d", pathOf([...points.slice(0, -1), short]));
      arrow.head.setAttribute("points", headPoints(before, to));
      // The words sit beside the line: in rows above a level line, to the right of an upright
      // one. A line that goes around has them to the left of its upright stretch, under the
      // block it arrives at.
      const around = points.length > 2;
      const level = !around && Math.abs(before.y - to.y) < 1;
      const lowest = around ? (boxOf(arrow.to)?.bottom ?? 0) + ROW + 2 : 0;
      const x = around ? points[1].x - 6 : (before.x + to.x) / 2 + (level ? 0 : 7);
      const y = around ? Math.max(lowest, (points[1].y + points[2].y) / 2 - ((arrow.rows.length - 1) * ROW) / 2) : (before.y + to.y) / 2 + (level ? -5 - (arrow.rows.length - 1) * ROW : 4);
      arrow.label.setAttribute("text-anchor", around ? "end" : level ? "middle" : "start");
      arrow.rows.forEach((row, index) => {
        row.setAttribute("x", x);
        row.setAttribute("y", y + index * ROW);
      });
    }
    // The records' connector: a bracket under the blocks it names, and a stem into the records.
    const over = bus ? bus.under.map(boxOf).filter((box) => box?.width) : [];
    const records = bus ? boxOf(bus.to) : null;
    const bottom = Math.max(0, ...over.map((box) => box.bottom));
    const joined = Boolean(over.length && records?.width && records.top > bottom + BRACKET);
    if (bus) bus.group.style.display = joined ? "" : "none";
    if (!joined) return;
    const [left, right] = [Math.min(...over.map((box) => box.left)), Math.max(...over.map((box) => box.right))];
    const y = bottom + BRACKET;
    const x = (left + right) / 2;
    bus.bracket.setAttribute("d", pathOf([{ x: left + 12, y: y - 6 }, { x: left + 12, y }, { x: right - 12, y }, { x: right - 12, y: y - 6 }]));
    bus.stem.setAttribute("d", pathOf([{ x, y }, { x, y: records.top - (HEAD - 2) }]));
    bus.head.setAttribute("points", headPoints({ x, y }, { x, y: records.top }));
    // The words stand to the right of the stem. Where the picture ends before they do (a
    // phone), they stand to its left.
    const fits = x + 8 + bus.label.getComputedTextLength() <= frame.width;
    bus.label.setAttribute("text-anchor", fits ? "start" : "end");
    bus.label.setAttribute("x", fits ? x + 8 : x - 8);
    bus.label.setAttribute("y", (y + records.top) / 2 + 4);
  };
  whenResized(root, place);

  // Light the lines the recording uses at this moment. `states` is { part: { state } }.
  const stateOf = (arrow, states) => {
    const of = (part) => states[part]?.state ?? "none";
    const pairs = arrow.parts;
    if (arrow.blocks && pairs.some(([a]) => of(a) === "blocked")) return "blocked";
    if (arrow.waits && pairs.some(([, b]) => of(b) === "waiting")) return "waiting";
    if (pairs.some(([a, b]) => of(a) === "working" && of(b) === "working")) return "working";
    // An answer is in use once it has been given: its first part is done, and the part it went to has worked.
    if (arrow.after) return pairs.some(([a, b]) => of(a) === "done" && of(b) !== "none") || arrow.used ? "used" : "none";
    // In use once the recording has lit both parts of one connection: a test request is one
    // moment, so its two parts are never "working" at the same time.
    return arrow.used || pairs.some(([a, b]) => of(a) !== "none" && of(b) !== "none") ? "used" : "none";
  };
  const show = (states, facts = {}) => {
    // A recording that starts again has no part with a state: every line is "not used yet" again.
    const fresh = !Object.keys(states).length;
    for (const arrow of drawn) {
      if (fresh) arrow.used = false;
      // Words that hold a count are read from the recording: "ran it 2 times".
      if (arrow.wordOf) arrow.wordOf(facts).forEach((text, index) => arrow.rows[index] && arrow.rows[index].textContent !== text && (arrow.rows[index].textContent = text));
      const state = stateOf(arrow, states);
      if (state !== "none") arrow.used = true;
      if (arrow.group.dataset.state !== state) arrow.group.dataset.state = state;
    }
    if (!bus) return;
    // The connector to the records is in use once anything has been written to one of them.
    if (fresh) bus.used = false;
    if (bus.parts.some((part) => states[part])) bus.used = true;
    const state = bus.used ? "used" : "none";
    if (bus.group.dataset.state !== state) bus.group.dataset.state = state;
  };

  return { layer, place, show };
}
