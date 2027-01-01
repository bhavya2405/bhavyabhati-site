// A symbol explains itself (task 012): point at it, or reach it with the keyboard, and a few
// words say what it means. So the page needs no rows of legend over its chain.
//
// Any element can carry its words: <span data-tip="State: done">. This file shows them in one
// small box, which it moves to wherever it is needed:
//   a mouse rests on the element     its own words, after a short moment
//   the keyboard reaches a button    the words of every symbol inside it, and its own: a box of
//                                    the chain then says who did it, its state and where it belongs
// The box goes away when the mouse leaves, the keyboard moves on, the page scrolls, or Escape
// is pressed. A finger gets no box: on a touch screen the Legend button has the same words.
//
// A page gets this by loading chain.js, which imports this file. Nothing has to be called.
//
// Front-end ideas used here, in plain words:
// - One listener on the whole document hears about every element ("event delegation"), so a
//   symbol that is drawn later needs no listener of its own.
// - `getBoundingClientRect()` gives where an element is in the window right now.
// - `role="tooltip"` tells a screen reader what the small box is. The symbols also carry their
//   words as hidden text, so a screen reader does not depend on the box.

import { el } from "./dom.js";

// How long the mouse rests on a symbol before its words show, in milliseconds.
const REST_MS = 280;
// The room kept between the box and the symbol, and between the box and the window's edge, in pixels.
const ROOM = 8;

const box = el("div", { class: "tip", role: "tooltip", hidden: true });
let timer = null;

function hide() {
  clearTimeout(timer);
  box.hidden = true;
}

function show(target, words) {
  if (!words) return;
  // A pop-up is drawn over the whole page, so a box for a symbol inside it goes inside it too.
  (target.closest("dialog") ?? document.body).append(box);
  box.textContent = words;
  box.hidden = false;
  const at = target.getBoundingClientRect();
  const own = box.getBoundingClientRect();
  const left = Math.min(Math.max(at.left + at.width / 2 - own.width / 2, ROOM), innerWidth - own.width - ROOM);
  // Over the symbol where there is room, under it where there is not.
  const top = at.top - own.height - ROOM >= ROOM ? at.top - own.height - ROOM : at.bottom + ROOM;
  box.style.left = `${Math.round(left)}px`;
  box.style.top = `${Math.round(top)}px`;
}

// The words of an element: those of the symbols inside it, then its own.
const wordsOf = (element) => [...element.querySelectorAll("[data-tip]"), element].map((one) => one.dataset.tip).filter(Boolean).join(" \u00b7 ");

document.addEventListener("pointerover", (event) => {
  if (event.pointerType !== "mouse") return;
  const target = event.target.closest?.("[data-tip]");
  clearTimeout(timer);
  if (!target) return hide();
  timer = setTimeout(() => show(target, target.dataset.tip), REST_MS);
});
document.addEventListener("pointerdown", hide);
document.addEventListener("focusin", (event) => {
  const target = event.target;
  if (!target.matches?.(":focus-visible")) return;
  const words = wordsOf(target);
  if (words) show(target, words);
});
document.addEventListener("focusout", hide);
document.addEventListener("keydown", (event) => event.key === "Escape" && hide());
addEventListener("scroll", hide, { passive: true, capture: true });
