// The overview of spec-rl: the project's first page (task 012).
//
// The page itself is plain HTML: the project's name, its one sentence, and the ways on. This
// script adds, from data/spec-rl/:
//   "What spec-rl is"    one quiet button beside the ways on. It opens the project's own
//                        summary in a sheet (spec-rl-sheets.js)
//   three short blocks   the score, what I tried, the limits (#score, #tried, #limits). Each
//                        is at most two sentences, a button that opens it in place under the
//                        three, and a link into the data page. What opens is the screen the
//                        project's page had for it (spec-rl-screens.js)
//
// The three blocks stood under the chain until task 012. They do not change when a visitor
// picks another docs page, so they are here now. The chain is one folder down, in run/.
//
// Front-end ideas used here, in plain words:
// - `aria-expanded` on a button says "the thing I open is open now". The stylesheet reads the
//   same attribute (overview.css).
// - `history.replaceState(null, "", address)` changes the address without loading anything.
// - "hashchange" tells that the part of the address after "#" changed.

import { closeOnBack } from "./back.js";
import { count, el, getJson, markReady, showProblem } from "./dom.js";
import { icon } from "./icons.js";
import { makeScreens } from "./spec-rl-screens.js";
import { openAbout } from "./spec-rl-sheets.js";
import { withTerms } from "./terms.js";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
// A phone held upright: the same condition as the stylesheets' `@media (max-width: 46rem)`.
const phone = matchMedia("(max-width: 46rem)");
const main = document.querySelector("main.spec-rl-overview");
const ofRuns = (passed, runs) => `${count(passed)} of ${count(runs)}`;

async function draw() {
  const names = ["notes_pages", "project", "notes_results", "story", "limits", "lessons", "models", "fresh_runs", "rules"];
  const [pagesFile, project, results, story, limits, lessons, models, fresh, rules] = await Promise.all(names.map((name) => getJson(`spec-rl/${name}.json`)));

  // What spec-rl is, one press away: a quiet button at the end of the ways on.
  const what = el("button", { type: "button", class: "quiet-button", "aria-haspopup": "dialog" }, "What spec-rl is");
  what.addEventListener("click", () => openAbout(what, { project, fresh }));
  main.querySelector(".overview-ways").append(el("li", {}, what));

  const screens = makeScreens({ results, story, limits, lessons, project, pagesFile, models, fresh, rules });
  const all = results.all_pages_with_tips;
  const rowOf = (letter) => all.rows.find((one) => one.row.startsWith(`${letter},`) && one.row.endsWith("all"));
  const [alone, tipped] = [rowOf("A"), rowOf("C")];
  const BLOCKS = [
    { id: "score", icon: "square-check-big", name: "The score", says: `${ofRuns(alone.passed, alone.runs)} runs passed without tips, ${ofRuns(tipped.passed, tipped.runs)} with tips. ${count(all.pages)} real docs pages, ${count(alone.runs / all.pages)} runs each way.`, open: "Show the score", to: "data/#notes", more: "The score, measured" },
    { id: "tried", icon: "list-checks", name: "What I tried", says: screens.tried.headline, open: "Show what I tried", to: "data/#tried", more: `All ${count(story.steps.length)} tries, in order` },
    { id: "limits", icon: "ruler", name: "The limits", says: `What this does not show: ${count(limits.limits.length)} limits, each in one line.`, open: "Show the limits", to: "data/#limits", more: "All the limits and lessons" },
  ];
  const opened = el("section", { class: "under-open spec-rl-first", id: "under-open", hidden: true, tabindex: "-1" });
  let openBlock = null;
  const toggles = {};
  const blocks = BLOCKS.map((block, index) => {
    const toggle = el("button", { type: "button", class: "step-open quiet", "aria-expanded": "false", "aria-controls": "under-open" }, el("span", { text: block.open }), icon("chevron-down"));
    toggle.addEventListener("click", () => showBlock(openBlock === block.id ? null : block.id, { byPress: true }));
    toggles[block.id] = { toggle, index };
    return el("article", { class: "under-block", id: block.id, "aria-labelledby": `${block.id}-name` }, icon(block.icon, "under-icon"), el("h2", { id: `${block.id}-name`, text: block.name }), el("p", { text: block.says }), el("div", { class: "under-ways" }, toggle, el("a", { class: "under-data", href: block.to }, block.more, icon("arrow-right"))));
  });
  main.append(el("section", { class: "under", "aria-label": "The score, what I tried, and the limits" }, blocks, opened));

  // Open one block in place, under the three. null closes it.
  // On a phone the opened block fills the screen (overview.css), so the phone's back button
  // closes it and stays on the page (back.js). `left` tells back.js that it closed another way.
  let left = null;
  function showBlock(id, { byPress = false } = {}) {
    if (id && !openBlock && phone.matches) left = closeOnBack(() => showBlock(null, { byPress: true }));
    if (!id) {
      left?.();
      left = null;
    }
    openBlock = id;
    for (const [name, { toggle }] of Object.entries(toggles)) toggle.setAttribute("aria-expanded", String(name === id));
    if (byPress) history.replaceState(null, "", id ? `#${id}` : location.pathname + location.search);
    opened.hidden = !id;
    if (!id) return opened.replaceChildren();
    const block = BLOCKS.find((one) => one.id === id);
    const screen = screens[id];
    const close = el("button", { type: "button", class: "quiet-button level2-back" }, icon("arrow-up"), el("span", { text: "Close" }));
    close.addEventListener("click", () => {
      showBlock(null, { byPress: true });
      toggles[id].toggle.focus();
    });
    opened.style.setProperty("--at", String(toggles[id].index * 2 + 1));
    opened.replaceChildren(
      el("header", { class: "under-open-head" }, el("p", { class: "level2-level", text: block.name }), el("h3", { text: screen.headline }), screen.line ? el("p", { class: "under-open-line" }, withTerms(screen.line)) : null, close),
      ...[screen.body].flat(),
      el("div", { class: "under-foot" }, screen.foot),
    );
    if (byPress) opened.scrollIntoView({ block: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });
  }

  // An address that names a block (#score) opens it and brings it into the window.
  function route() {
    const hash = location.hash.slice(1);
    if (!BLOCKS.some((block) => block.id === hash)) return;
    if (openBlock !== hash) showBlock(hash);
    document.getElementById(hash).scrollIntoView({ block: "start" });
  }
  route();
  window.addEventListener("hashchange", route);
}

draw().then(markReady, (error) => {
  showProblem(error);
  markReady();
});
