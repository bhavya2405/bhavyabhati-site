// The page "Words used here" (projects/words/): every word of terms.js, one line each.
//
// The words and their lines are not written on this page. They are in terms.js, the file every
// other page reads when a word is pressed. This script only draws that list: one section per
// group, the words of a group in the order of the alphabet.
//
// The list is long, so there are two ways into it, above the list:
//   a box to type in   it keeps only the words whose name or line holds what was typed. A code
//                      name works too ("fetch_page", "heal loop"): it is shown small under its word.
//   the groups         one link to each group's heading.
//
// A word has an address of its own: projects/words/#trace goes to "trace" and marks it. The
// small box of a pressed word links here that way ("All the words").
//
// A few words have a second id (ALIASES in terms.js: "allowlist" is the allowed list). A second
// id is not listed: its word is already there, once. An address that ends in a second id goes
// to that word.
//
// Front-end ideas used here, in plain words:
// - <dl>, <dt> and <dd> are HTML's own list of words and what they mean: a term and its description.
// - `location.hash` is the part of the address after the "#". The browser scrolls to the
//   element with that id, and the stylesheet marks it with the selector `:target`.
// - `localeCompare` puts words in the order of the alphabet, whatever their capitals.
// - The box to type in is the page kit's search field (page.js: searchBox). It calls find()
//   with what is in the box, every time that changes.
// - `hidden` takes an element out of the page until it is set back to false.
// - `aria-live="polite"` on an element makes a screen reader say its text when the text changes.

import { el, markReady } from "./dom.js";
import { searchBox } from "./page.js";
import { ALIASES, codeName, GROUPS, TERMS } from "./terms.js";

// The site's top folder. This file is in assets/scripts/, so that is two folders up.
const ROOT = new URL("../../", import.meta.url);

function drawWord([id, one]) {
  return el(
    "div",
    { class: "word", id },
    el("dt", {}, one.word, one.code ? codeName(one.code) : null),
    el("dd", {}, one.line, one.see ? [" ", el("a", { href: new URL(one.see.to, ROOT).href, text: one.see.name })] : null),
  );
}

function drawGroup(group) {
  const words = Object.entries(TERMS)
    .filter(([id, one]) => one.group === group.id && !(id in ALIASES))
    .sort(([, a], [, b]) => a.word.localeCompare(b.word));
  if (!words.length) return null;
  return el("section", { class: "section", "aria-labelledby": `group-${group.id}` }, el("h2", { id: `group-${group.id}`, text: group.name }), el("dl", { class: "words" }, words.map(drawWord)));
}

const list = document.getElementById("words");
const sections = GROUPS.map(drawGroup).filter(Boolean);

// ---- The two ways in: the box to type in, and the links to the groups.

const found = el("p", { class: "find-count", "aria-live": "polite" });
const ways = el(
  "nav",
  { class: "word-groups", "aria-label": "The groups of words" },
  sections.map((section) => el("a", { href: `#${section.getAttribute("aria-labelledby")}`, text: section.querySelector("h2").textContent })),
);

// Keep the words that hold what was typed, in their name or their line. A group with no word
// left is taken away with them. An empty box shows every word again.
function find(text) {
  const typed = text.trim().toLowerCase();
  let kept = 0;
  for (const section of sections) {
    let inGroup = 0;
    for (const word of section.querySelectorAll(".word")) {
      word.hidden = Boolean(typed) && !word.textContent.toLowerCase().includes(typed);
      if (!word.hidden) inGroup += 1;
    }
    section.hidden = inGroup === 0;
    kept += inGroup;
  }
  ways.hidden = Boolean(typed);
  found.textContent = !typed ? "" : kept === 0 ? "No word here holds that." : kept === 1 ? "1 word" : `${kept} words`;
}

list.append(el("div", { class: "find" }, searchBox({ label: "Find a word", onInput: find }), found), ways, ...sections);

// The list was drawn after the browser looked for the address's "#word". Go there now, in one
// jump. It is done again when the fonts have loaded: they change how high every line above the
// word is, so the word would otherwise slide out of the window.
function goToWord() {
  if (!location.hash) return;
  let id = decodeURIComponent(location.hash.slice(1));
  // An address with a second id is changed to the word's own id, so the browser marks the word.
  if (id in ALIASES) {
    id = ALIASES[id];
    location.replace(`#${id}`);
  }
  document.getElementById(id)?.scrollIntoView({ behavior: "instant", block: "start" });
}
goToWord();
document.fonts.ready.then(goToWord);
// "load" comes when everything the page asked for has arrived, the fonts too.
addEventListener("load", goToWord);
markReady();
