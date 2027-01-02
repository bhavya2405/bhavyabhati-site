// The time chart: how long each box took (task 010, made strict in task 011, relabelled in
// task 013).
//
// It stands directly under a chain. One row per box, in the chain's order and with the same
// names. Time runs left to right, and an axis along the top says where in time a bar stands.
// A bar is one recorded step: it starts where the recording says the step started and is as
// long as the step took. When the run comes back to a box, its row gets more bars further
// right: that is how a retry shows.
//
// A time is read where its bar ends (task 013). There is no column of numbers at the far right:
// - Each bar carries its own time just to the right of its end. Where there is no room there
//   (the chart's edge, or the next bar), the time stands to the left of the bar, or inside
//   its end. Where a row's bars stand too close for any of that, the row gets taller and
//   each time stands over the end of its bar.
// - Steps that follow each other with no gap are drawn as one stretch, and the stretch
//   carries one time: the merged length of its steps. Two bars that overlap in time count
//   once (`mergedLength`, loop-chain.js). A retry is a second stretch, with a second time.
// - A row with more than one time shows its total, small, beside the row's name.
// - A step the records hold one time for, and no length, is a slim mark. It says when it
//   was ("at 21.5 s"). A mark in a crowd of marks shows no time of its own.
// - A row with no recorded time at all has no bar, and says so in words (`silent`).
// - Pointing at a bar, or reaching it with the keyboard, shows its start, its end and its length.
//
// Three things keep it readable:
// - A very short step still has a mark wide enough to see. Its real time is beside it.
// - A long stretch in which nothing works (a wait for a person, for the schedule, for a new
//   worker) would squash every other bar. It is shortened, a hatched strip marks where, and
//   the strip's real length is written right on top of it.
// - The bars fill as the recording plays: `show(now)` draws each bar up to that moment, and
//   each time counts up with its bar.
//
// Colour is a state here too, the same six as on the boxes (chain.js).
//
// drawTimeChart({ name, rows, onPress, note }) gives back
//   { root, set(bars, options), show(now), select(id), place(t), setWho(who) }
//   rows     [{ id, name, icon }] the rows, top to bottom. A row that is a part of the system
//            has the part's own `icon`. A row that is a box or a step gets the symbol of who
//            did it from the recording: setWho({ id: who })
//   onPress  (id, button) => ... pressing a row's name or one of its bars
//   note     the one small line over the chart, where it is not the usual one
//   set(bars, { basis, start, relative, marks, silent })
//            bars     [{ row, from, to, state, says, moment, open }], times in seconds
//            basis    a longer list of bars to take the time scale from, so two charts can
//                     share one scale
//            start    where the time line starts. Left out, it starts at 0. The chart of one
//                     box's own steps starts at that box's first step
//            relative true writes the clock from `start` ("+1.2 s"), not from 0
//            marks    [{ t, words }] a moment that belongs to no row: a line through all of them
//            silent   { row id: words } for a row the records hold no time for
//
// Front-end ideas used here, in plain words:
// - A bar's place is written as two numbers between 0 and 1 (`--x` and `--w`). The stylesheet
//   turns them into a left edge and a width (assets/styles/chain.css).
// - Where a time fits is a question of pixels: how wide its text is, and how far the next bar
//   is. So the chart measures itself (`getBoundingClientRect`, `clientWidth`) and places the
//   times by script. A ResizeObserver calls that again whenever the chart changes size.
// - `data-tip` on a bar holds the words the small box shows (tips.js).
// - A "roving tabindex": the Tab key stops once per row, on its first bar. The left and right
//   arrow keys then move along the bars of that row. So the keyboard reaches every bar, and
//   Tab does not have to pass fifty of them.

import { countOf, el, seconds, whenResized } from "./dom.js";
import { icon } from "./icons.js";
import { shortOf, whoMark } from "./chain.js";
import { mergedLength } from "./loop-chain.js";

// A visitor whose device asks for less motion: bars do not grow, they change one after another (see `paint`).
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

// A stretch with no work in it longer than this many seconds is shortened.
const LONG_GAP = 3;
// How much of the chart's width one shortened stretch takes.
const SHORT_SHARE = 0.05;
// Two small texts on one line keep at least this many pixels between them.
const LABEL_ROOM = 6;
// Bars closer together than this many pixels are one stretch, and share one time.
const TOUCH = 4;
// The room between a bar's end and its time, in pixels. Inside a bar: the room around the time.
const LABEL_GAP = 5;
const INSIDE_PAD = 4;
// The narrowest a bar and a mark are drawn, in pixels (chain.css has the same two as 0.2rem and 0.3rem).
const THIN = 4.8;
// Two marks of the axis are at least this many pixels apart.
const TICK_ROOM = 96;

// The one small line over a chart: how to read it.
const HOW_TO_READ = "Time runs left to right. A bar is one recorded step, with its time at its end. A row with more than one time has its total beside its name.";

// What a row's total says when it is pointed at.
const TOTAL_TIP = "The row's total: its bars together. Time that overlaps counts once.";

// A place on the clock. Its start is written "0 s": "<1 ms" is for a length, not for a place.
const clockAt = (t) => (t <= 0 ? "0 s" : seconds(t));

// The steps of the axis, in seconds: 1, 2 or 5 times a power of ten.
const STEPS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 1800, 3600, 7200, 14400, 43200, 86400];

// The time scale: a function from seconds to a place between 0 and 1, with the shortened
// stretches. Work is every bar that is not a wait. Whatever lies between two stretches of
// work, and is long, is shortened.
function scaleOf(bars, start = 0) {
  const work = bars.filter((bar) => bar.state !== "waiting").map((bar) => [bar.from, bar.to]);
  // A wait's two ends are moments of work too, so the wait's bar starts and ends at a true place.
  for (const bar of bars.filter((one) => one.state === "waiting")) work.push([bar.from, bar.from], [bar.to, bar.to]);
  work.sort((a, b) => a[0] - b[0]);
  const end = Math.max(start, ...bars.map((bar) => bar.to));
  // Join stretches of work that lie close together.
  const joined = [];
  for (const [from, to] of work) {
    const last = joined.at(-1);
    if (last && from - last[1] <= LONG_GAP) last[1] = Math.max(last[1], to);
    else joined.push([from, to]);
  }
  // The pieces of the axis, from the start to the end: true to scale, or shortened.
  const pieces = [];
  let at = start;
  for (const [from, to] of joined) {
    if (from - at > LONG_GAP) pieces.push({ from: at, to: from, short: true });
    else if (from > at) pieces.push({ from: at, to: from, short: false });
    if (to > Math.max(from, at)) pieces.push({ from: Math.max(from, at), to, short: false });
    at = Math.max(at, to);
  }
  if (end > at) pieces.push({ from: at, to: end, short: end - at > LONG_GAP });
  const shorts = pieces.filter((piece) => piece.short).length;
  const real = pieces.filter((piece) => !piece.short).reduce((sum, piece) => sum + piece.to - piece.from, 0);
  let x = 0;
  for (const piece of pieces) {
    piece.x = x;
    piece.w = piece.short ? SHORT_SHARE : real ? ((piece.to - piece.from) / real) * (1 - shorts * SHORT_SHARE) : 0;
    x += piece.w;
  }
  const place = (t) => {
    const piece = pieces.find((one) => t <= one.to) ?? pieces.at(-1);
    if (!piece) return 0;
    const inside = piece.to > piece.from ? Math.min(Math.max((t - piece.from) / (piece.to - piece.from), 0), 1) : 0;
    return piece.x + inside * piece.w;
  };
  return { place, pieces, start, end };
}

export function drawTimeChart({ name, rows, onPress = null, note = HOW_TO_READ }) {
  const made = {};
  const body = el("div", { class: "timechart-rows" });
  for (const row of rows) {
    const who = el("span", { class: "timechart-who" }, row.icon ? icon(row.icon) : whoMark(null));
    // The row's total. It shows only where the row has more than one time.
    const total = el("span", { class: "timechart-total" });
    const label = el(onPress ? "button" : "div", { type: onPress ? "button" : null, class: "timechart-name", "aria-pressed": onPress ? "false" : null }, who, el("span", { class: "timechart-name-words", text: row.name }), el("span", { class: "timechart-name-short", "aria-hidden": "true", text: shortOf(row.name) }), total);
    const silent = el("span", { class: "timechart-silent" });
    const track = el("div", { class: "timechart-track" }, silent);
    if (onPress) label.addEventListener("click", () => onPress(row.id, label));
    // The arrow keys move along the bars of one row (see "roving tabindex" at the top).
    track.addEventListener("keydown", (event) => {
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      const bars = [...track.querySelectorAll(".timechart-bar:not([hidden])")];
      const next = bars[bars.indexOf(document.activeElement) + step];
      if (!step || !next) return;
      event.preventDefault();
      bars.forEach((bar) => (bar.tabIndex = bar === next ? 0 : -1));
      next.focus();
    });
    made[row.id] = { label, who, fixed: Boolean(row.icon), whoShown: null, track, total, silent, bars: [], labels: [], said: null };
    body.append(el("div", { class: "timechart-row", "data-row": row.id, role: "group", "aria-label": row.name }, label, track));
  }
  // Over the rows: the axis, and the real length of each shortened stretch right on top of it.
  const breaks = el("div", { class: "timechart-breaks" });
  const lengths = el("div", { class: "timechart-lengths", "aria-hidden": "true" });
  const lines = el("div", { class: "timechart-marks" });
  const axis = el("div", { class: "timechart-axis", "aria-hidden": "true" });
  const cursor = el("span", { class: "timechart-now", "aria-hidden": "true", hidden: true });
  const shortened = el("span", { class: "timechart-key-short", hidden: true }, el("span", { class: "timechart-break-sample", "aria-hidden": "true" }), "a wait, shortened: its real length is written on it");
  // A place to measure how wide a time's text is, out of sight.
  const ruler = el("span", { class: "timechart-label timechart-ruler", "aria-hidden": "true" });
  const field = el("div", { class: "timechart-field", "data-lengths": "0" }, axis, lengths, body, breaks, lines, cursor, ruler);
  const root = el(
    "section",
    { class: "timechart", "aria-label": name },
    el("p", { class: "timechart-key" }, el("span", {}, icon("clock"), note), shortened),
    field,
  );

  let scale = scaleOf([]);
  let last = null;
  let marks = [];
  let fromStart = false; // true where the clock counts from the chart's own start
  const written = (t) => (fromStart ? `+${clockAt(t - scale.start)}` : clockAt(t));

  // How wide a text is in a time's own face, in pixels.
  const widths = new Map();
  const widthOf = (text) => {
    if (!widths.has(text)) {
      ruler.textContent = text;
      widths.set(text, ruler.getBoundingClientRect().width);
    }
    return widths.get(text);
  };

  // ---- What a time says: the merged length of its bars up to `now`. Marks have no length:
  // they say when they were.
  const wordsOf = (bars, now) => {
    const started = bars.filter((bar) => now >= bar.from);
    const stretches = started.filter((bar) => !bar.moment).map((bar) => [bar.from, Math.min(now, bar.to)]);
    if (stretches.length) return seconds(mergedLength(stretches));
    // Marks that touch are drawn as one: the time is the first one's.
    return started.length ? `at ${written(Math.min(...started.map((bar) => bar.from)))}` : "";
  };

  // ---- The axis: a few round marks in each stretch that is drawn to scale, and the time at
  // which the axis goes on after a shortened one.
  const drawAxis = (width) => {
    const ticks = new Map();
    const add = (t, end = false) => ticks.set(Math.round(t * 1000), { t, end });
    if (scale.pieces.length) add(scale.start);
    for (const piece of scale.pieces.filter((one) => !one.short)) {
      add(piece.from);
      const long = piece.to - piece.from;
      const step = STEPS.find((one) => (one / long) * piece.w * width >= TICK_ROOM);
      if (!step) continue;
      // Round marks count from the chart's own start: 5 s, 10 s, 15 s.
      for (let t = scale.start + Math.ceil((piece.from - scale.start) / step - 1e-9) * step; t < piece.to - step * 0.25; t += step) add(t);
    }
    if (scale.pieces.length) add(scale.end, true);
    // Two marks that would say the same words (two times in one minute, hours in) are one mark.
    const said = new Set();
    const marksOf = [...ticks.values()].sort((a, b) => a.t - b.t).filter((tick) => !said.has(written(tick.t)) && said.add(written(tick.t)));
    axis.replaceChildren(
      ...marksOf.map((tick) => {
        const mark = el("span", { class: "timechart-tick", "data-end": tick.end ? "true" : null }, el("span", { text: written(tick.t) }));
        mark.style.setProperty("--x", scale.place(tick.t).toFixed(5));
        return mark;
      }),
    );
  };

  // ---- Where each time stands (see the top of this file). One row at a time, in pixels.
  //
  // First the row is tried "in line": every stretch gets its time on the bar's own line, to
  // its right, to its left, or inside its end. Where one stretch has no such place (a retry
  // whose bars stand close together), the whole row changes to "above": the row gets taller,
  // and every time stands over the end of its bar. Only two stretches whose times would still
  // touch there share one time. A slim mark whose time fits nowhere shows none: pointing at
  // it still says when it was.
  const placeLabels = (row, width) => {
    for (const label of row.labels) label.element.remove();
    row.labels = [];
    delete row.track.parentElement.dataset.tall;
    const items = row.bars.map((bar) => ({ bar, left: bar.x * width, right: bar.x * width + Math.max(bar.w * width, THIN) })).sort((a, b) => a.left - b.left);
    for (const item of items) delete item.bar.element.dataset.label;
    if (!items.length) return;
    // Bars that touch are one stretch.
    const groups = [];
    for (const item of items) {
      const before = groups.at(-1);
      if (before && item.left - before.right < TOUCH) {
        before.items.push(item);
        before.right = Math.max(before.right, item.right);
      } else groups.push({ items: [item], left: item.left, right: item.right });
    }
    const strips = scale.pieces.filter((piece) => piece.short).map((piece) => [piece.x * width, (piece.x + piece.w) * width]);
    const inside = (from, to) => from >= 0 && to <= width;
    const offStrips = (from, to) => !strips.some(([a, b]) => from < b && to > a);
    const marksOnly = (group) => group.items.every((item) => item.bar.moment);
    const barsOf = (group) => group.items.map((item) => item.bar);
    const wideOf = (group) => widthOf(wordsOf(barsOf(group), Infinity));
    const add = (bars, side, at, count = false) => {
      const index = row.labels.length;
      const tip = count ? "Moments with one recorded time each. Point at a mark to see when it was." : bars.filter((bar) => !bar.moment).length > 1 ? `${countOf(bars.length, "step")} together. Time that overlaps counts once.` : null;
      const element = el("span", { class: "timechart-label", "data-side": side, "data-label": String(index), hidden: true, "data-tip": tip });
      row.track.append(element);
      row.labels.push({ bars, side, element, ...at, count, said: null });
      for (const bar of bars) bar.element.dataset.label = String(index);
    };
    const placeOf = (group) => ({ left: group.left, last: group.items.at(-1) });

    // In line. It gives back each stretch's side, or null where a bar has no place. A mark
    // with no place gets no side. With `noMarks`, no mark is given one.
    const inLine = (noMarks) => {
      const sides = [];
      let taken = -Infinity; // the right edge of the time before this one
      for (const [index, group] of groups.entries()) {
        const wide = wideOf(group);
        const until = index < groups.length - 1 ? groups[index + 1].left - LABEL_ROOM : width;
        const after = Math.max(index ? groups[index - 1].right + LABEL_ROOM : 0, taken + LABEL_ROOM);
        const end = group.items.at(-1);
        const [right, left] = [[group.right + LABEL_GAP, group.right + LABEL_GAP + wide], [group.left - LABEL_GAP - wide, group.left - LABEL_GAP]];
        const fitsRight = right[1] <= until && inside(...right);
        const fitsLeft = left[0] >= after && inside(...left);
        let side = null;
        if (noMarks && marksOnly(group)) side = null;
        else if (fitsRight && offStrips(...right)) side = "right";
        else if (fitsLeft && offStrips(...left)) side = "left";
        else if (!end.bar.moment && end.right - end.left >= wide + 2 * INSIDE_PAD) side = "inside";
        // The last choice: on a hatched strip. The time has a ground of its own there.
        else if (fitsRight) side = "right";
        else if (fitsLeft) side = "left";
        if (!side && !marksOnly(group)) return null;
        sides.push(side);
        if (side === "right") taken = right[1];
      }
      return sides;
    };
    // The marks that got no time of their own: one label counts them, after the last of them
    // or before the first, where that touches nothing.
    const countMarks = (side, boxes) => {
      const missed = groups.filter((group) => marksOnly(group) && !("label" in group.items[0].bar.element.dataset));
      if (!missed.length) return;
      const bars = missed.flatMap(barsOf);
      const wide = widthOf(countOf(bars.length, "moment"));
      // (Two pixels less than the room between a bar and its own time, so the label may stand beside the mark it counts.)
      const open = (from, to) => inside(from, to) && !boxes.some(([a, b]) => from < b + LABEL_GAP - 2 && to > a - LABEL_GAP + 2);
      const clear = (from, to) => open(from, to) && offStrips(from, to);
      const [first, end] = [missed[0], missed.at(-1)];
      const [right, left] = [[end.right + LABEL_GAP, end.right + LABEL_GAP + wide], [first.left - LABEL_GAP - wide, first.left - LABEL_GAP]];
      if (side === "above") {
        const over = Math.min(Math.max(end.right, wide), width);
        if (open(over - wide, over)) add(bars, "above", placeOf(end), true);
      } else if (clear(...right)) add(bars, "right", placeOf(end), true);
      else if (clear(...left)) add(bars, "left", placeOf(first), true);
      // The last choice: on a hatched strip.
      else if (open(...right)) add(bars, "right", placeOf(end), true);
      else if (open(...left)) add(bars, "left", placeOf(first), true);
    };

    const first = inLine(false);
    if (first) {
      // Either every mark of the row says when it was, or one label counts them.
      const crowded = groups.some((group, index) => marksOnly(group) && !first[index]);
      const sides = crowded ? inLine(true) : first;
      groups.forEach((group, index) => sides[index] && add(barsOf(group), sides[index], placeOf(group)));
      if (crowded) countMarks("line", [...groups.map((group) => [group.left, group.right]), ...groups.flatMap((group, index) => (sides[index] === "right" ? [[group.right, group.right + LABEL_GAP + wideOf(group)]] : sides[index] === "left" ? [[group.left - LABEL_GAP - wideOf(group), group.left]] : []))]);
      return;
    }

    // Above. A time's right edge stands over its bar's end. Two times that would touch are joined.
    row.track.parentElement.dataset.tall = "true";
    const boxOf = (group) => {
      const wide = wideOf(group);
      const right = Math.min(Math.max(group.right, group.left + wide, wide), width);
      return [right - wide, right];
    };
    const long = groups.filter((group) => !marksOnly(group));
    for (let index = 1; index < long.length; ) {
      if (boxOf(long[index])[0] >= boxOf(long[index - 1])[1] + LABEL_ROOM) index++;
      else long.splice(index - 1, 2, { items: [...long[index - 1].items, ...long[index].items], left: long[index - 1].left, right: Math.max(long[index - 1].right, long[index].right) });
    }
    const boxes = long.map(boxOf);
    for (const group of long) add(barsOf(group), "above", placeOf(group));
    // The marks, where every one of them has room. Else one label counts them.
    const alone = groups.filter((group) => marksOnly(group) && !long.some((one) => one.items.includes(group.items[0])));
    const taken = [...boxes];
    const fit = alone.every((group) => {
      const [from, to] = boxOf(group);
      if (taken.some(([a, b]) => from < b + LABEL_ROOM && to > a - LABEL_ROOM)) return false;
      return taken.push([from, to]);
    });
    if (fit) for (const group of alone) add(barsOf(group), "above", placeOf(group));
    else countMarks("above", boxes);
  };

  // Two small labels that would touch: a gap's length goes one row up (there are three rows),
  // and the later mark of the axis is left out. The mark at the very end is kept.
  const tidy = () => {
    const edges = [-Infinity, -Infinity, -Infinity];
    let rows = 0;
    const room = lengths.getBoundingClientRect();
    for (const label of lengths.children) {
      label.dataset.row = "1";
      // A length stands over the middle of its strip. Where that would carry it out of the
      // chart (a strip at the chart's very end, on a phone), it is moved back in (task 014c).
      label.style.translate = "";
      const out = label.getBoundingClientRect();
      const shift = out.right > room.right ? room.right - out.right : out.left < room.left ? room.left - out.left : 0;
      if (shift) label.style.translate = `${shift.toFixed(1)}px`;
      const box = label.getBoundingClientRect();
      const free = edges.findIndex((edge) => box.left >= edge + LABEL_ROOM);
      const row = free < 0 ? edges.length - 1 : free;
      label.dataset.row = String(row + 1);
      edges[row] = box.right;
      rows = Math.max(rows, row + 1);
    }
    field.dataset.lengths = String(rows);
    const ticks = [...axis.children];
    const endBox = ticks.at(-1)?.dataset.end ? ticks.at(-1).firstElementChild.getBoundingClientRect() : null;
    const rightEdge = axis.getBoundingClientRect().right;
    let edge = -Infinity;
    for (const tick of ticks) tick.dataset.quiet = "false";
    for (const tick of ticks) {
      const box = tick.firstElementChild.getBoundingClientRect();
      const hitsEnd = endBox && !tick.dataset.end && box.right > endBox.left - LABEL_ROOM;
      // A mark whose time would touch the one before it, the one at the end, or the chart's edge.
      if (box.left < edge + LABEL_ROOM || hitsEnd || box.right > rightEdge + 0.5) tick.dataset.quiet = "true";
      else edge = box.right;
    }
  };

  // Draw every bar and every time up to this moment of the recording.
  // With reduced motion nothing grows or slides: a bar stands there whole, with its time, as
  // soon as its step has started, and changes its state when the step ends. So the bars
  // change one after another. The line that shows where the recording is now is not drawn.
  const paint = (now) => {
    const width = rows.length ? made[rows[0].id].track.clientWidth : 0;
    const whole = reducedMotion.matches;
    cursor.hidden = whole || !(now > scale.start && now < scale.end);
    cursor.style.setProperty("--x", scale.place(now).toFixed(5));
    [...lines.children].forEach((line, index) => (line.hidden = now < marks[index].t));
    for (const row of Object.values(made)) {
      const stretches = [];
      for (const bar of row.bars) {
        const started = now >= bar.from;
        const over = now >= bar.to;
        const played = !started ? 0 : bar.moment || over || whole ? 1 : (now - bar.from) / (bar.to - bar.from);
        // A wait that nobody answered in the recording is still a wait at its end.
        const state = !started ? "none" : over && !bar.open ? bar.state : bar.state === "waiting" ? "waiting" : "working";
        const key = `${state}|${played.toFixed(3)}`;
        if (bar.shown !== key) {
          bar.shown = key;
          bar.element.hidden = !started;
          bar.element.dataset.state = state;
          bar.element.style.setProperty("--played", played.toFixed(3));
        }
        if (started && !bar.moment) stretches.push([bar.from, whole ? bar.to : Math.min(now, bar.to)]);
      }
      // Each time: what it says so far, and where its bar ends right now.
      for (const label of row.labels) {
        const begun = label.bars.filter((bar) => now >= bar.from);
        const shown = begun.length;
        // The moment the time is read at. With reduced motion: the end of the newest bar that has started.
        const at = whole ? Math.max(now, ...begun.map((bar) => bar.to)) : now;
        const words = label.count && shown > 1 ? countOf(shown, "moment") : wordsOf(label.bars.filter((bar) => !whole || now >= bar.from), at);
        // A bar is drawn at least a few pixels wide, so its end is never left of that.
        const end = Math.max(0, ...begun.map((bar) => Math.max(bar.x * width + THIN, scale.place(bar.moment ? bar.from : Math.min(at, bar.to)) * width)));
        const key = `${words}|${end.toFixed(1)}`;
        if (label.said === key) continue;
        label.said = key;
        label.element.textContent = words;
        // Inside a bar, the time waits until the bar is wide enough to hold it.
        label.element.hidden = !words || (label.side === "inside" && end - label.last.left < widthOf(words) + 2 * INSIDE_PAD);
        if (label.side === "right") label.element.style.left = `${(end + LABEL_GAP).toFixed(1)}px`;
        else if (label.side === "left") label.element.style.right = `${(width - label.left + LABEL_GAP).toFixed(1)}px`;
        else if (label.side === "inside") label.element.style.right = `${(width - end + INSIDE_PAD).toFixed(1)}px`;
        // Above: the time's right edge over the bar's end, and never outside the chart.
        else label.element.style.right = `${(width - Math.min(Math.max(end, label.left + widthOf(words), widthOf(words)), width)).toFixed(1)}px`;
      }
      // The row's total, where more than one time shows.
      const said = row.labels.filter((label) => !label.element.hidden).length > 1 && stretches.length ? seconds(mergedLength(stretches)) : "";
      if (row.said === said) continue;
      row.total.textContent = row.said = said;
      if (said) row.total.dataset.tip = TOTAL_TIP;
      else delete row.total.dataset.tip;
    }
  };

  // Measure the chart and place everything that depends on its width. It is asked again
  // whenever the chart changes size, and once the fonts have loaded (a text is then wider).
  const layout = () => {
    const width = rows.length ? made[rows[0].id].track.clientWidth : 0;
    if (!root.isConnected || !width) return;
    widths.clear();
    drawAxis(width);
    for (const row of Object.values(made)) placeLabels(row, width);
    tidy();
    if (last !== null) paint(last);
  };
  // The chart lays itself out again whenever its size changes. Laying out can change the
  // chart's own height, so it waits for the next frame (dom.js, whenResized, says why).
  whenResized(field, layout);
  document.fonts?.ready.then(layout);

  return {
    root,
    set(bars, { basis = null, start = 0, relative = false, marks: moments = [], silent = {} } = {}) {
      scale = scaleOf([...(basis ?? bars), ...moments.map((mark) => ({ from: mark.t, to: mark.t, state: "done" }))], start);
      last = null;
      fromStart = relative;
      marks = moments;
      for (const [id, row] of Object.entries(made)) {
        row.bars = [];
        row.labels = [];
        row.said = null;
        row.silent.textContent = silent[id] ?? "";
        row.track.replaceChildren(row.silent);
        row.total.textContent = "";
      }
      for (const bar of bars) {
        const row = made[bar.row];
        if (!row) continue;
        const x = scale.place(bar.from);
        // What the bar says when it is pointed at: its step, its start, its end and its length.
        const when = bar.moment ? `at ${written(bar.from)}` : bar.open ? `from ${written(bar.from)}, still waiting when the recording ends` : `from ${written(bar.from)} to ${written(bar.to)}: ${seconds(bar.to - bar.from)}`;
        const element = el("button", { type: "button", class: "timechart-bar", tabindex: row.bars.length ? "-1" : "0", "data-state": bar.state, "data-moment": bar.moment ? "true" : null, hidden: true, "data-tip": [bar.says, when].filter(Boolean).join(" \u00b7 "), "aria-label": [bar.says, when].filter(Boolean).join(", ") });
        element.style.setProperty("--x", x.toFixed(5));
        element.style.setProperty("--w", (scale.place(bar.to) - x).toFixed(5));
        if (onPress) element.addEventListener("click", () => onPress(bar.row, row.label));
        row.track.append(element);
        row.bars.push({ ...bar, element, x, w: scale.place(bar.to) - x, shown: null });
      }
      // The shortened stretches: a hatched strip through every row, and its real length on top of it.
      const shorts = scale.pieces.filter((piece) => piece.short);
      const strip = (piece, className, inside = null) => {
        const one = el("span", { class: className }, inside);
        one.style.setProperty("--x", piece.x.toFixed(5));
        one.style.setProperty("--w", piece.w.toFixed(5));
        return one;
      };
      breaks.replaceChildren(...shorts.map((piece) => strip(piece, "timechart-break")));
      lengths.replaceChildren(...shorts.map((piece) => strip(piece, "timechart-length", seconds(piece.to - piece.from))));
      shortened.hidden = !shorts.length;
      // A moment that belongs to no row: a line through all of them, with its words.
      lines.replaceChildren(
        ...moments.map((mark) => {
          // In the right half of the chart the words stand to the left of their line, so they stay inside it.
          const line = el("span", { class: "timechart-mark", hidden: true, "data-flip": scale.place(mark.t) > 0.5 ? "true" : null, "data-tip": mark.says ?? mark.words }, el("span", { class: "timechart-mark-words", text: mark.words }));
          line.style.setProperty("--x", scale.place(mark.t).toFixed(5));
          return line;
        }),
      );
      axis.replaceChildren();
      layout();
    },
    // Who did the newest step of each row, from the recording: { row id: "model" }.
    setWho(who) {
      for (const [id, row] of Object.entries(made)) {
        const next = who[id] ?? null;
        if (row.fixed || row.whoShown === next) continue;
        row.whoShown = next;
        row.who.replaceChildren(whoMark(next));
      }
    },
    // Draw every bar up to this moment of the recording, and each bar's time so far.
    show(now) {
      if (now === last) return;
      last = now;
      paint(now);
    },
    // Where a time lies on the chart's shortened time line, from 0 to 1.
    place: (t) => scale.place(t),
    select(id) {
      for (const [own, row] of Object.entries(made)) {
        if (onPress) row.label.setAttribute("aria-pressed", String(own === id));
        row.track.parentElement.dataset.chosen = String(own === id);
      }
    },
  };
}
