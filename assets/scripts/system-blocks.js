// The whole system: every part of the harness, as small cards in eight groups (task 010,
// fitted to its content in task 012, made to fit one screen in task 013).
//
// The parts are the ones of data/harness/system.json, all of them. This file only says which
// group each part stands in, and in which column of that group, gives each group a few words,
// and each part an icon. A part's name, what it does and where it runs are read from the data.
//
//   a block    in the picture: its name, the tiny headings of its columns, and its cards.
//              Nothing else. What the group is, and how its pieces run, are one press away:
//              the name is a button, and it opens a small box with those words
//   a column   cards that belong together, under a tiny quiet heading. The columns run left
//              to right in the order things happen. Inside a column the first thing is on top
//   a card     one part, on one line: its icon, a short name, and the mark of its state.
//              Every card has the same height. It is a button: a press opens the part's pop-up.
//              A long name has a short form on the card (SHORT_NAMES). The full name is in the
//              pop-up, and the card says it when it is pointed at
//
// The blocks use the chain's visual language, only smaller (chain.css, chain.js):
//   shape     where a block belongs: one cut corner for the outside world, round for the
//             people, square for the system
//   colour    a state and nothing else. While a recording plays, a card is lit while its part
//             works and then shows how it ended: the same six states as the boxes of the
//             chain. Its block is lit with it. A part the recording never uses stays quiet
//
// On a phone held upright the picture keeps its arrangement and each box says less (task 014d):
//   a card     is a small tile, its icon with the mark of its state. The stylesheet does that
//   a block    is the thing to press, because a tile is too small for a thumb. It opens a
//              sheet that lists the block's parts by their full names (`openBlock`). A press on
//              a part in that list is a press on its card: the same `onPress`
//
// drawSystem(system, { onPress, still }) gives back { root, show(states), card(id), count, tiles() }
//   show(states)   { part id: { state, says } } at this moment (loop-chain.js, statesAt)
//   onPress(id, button, listed)   a card was pressed. `listed` is true when it was pressed in
//                  the list of a block's sheet. `button` is then the row of that list
//   tiles()        true while the picture is drawn with tiles (a phone held upright)
//   still          true where nothing plays (the page "How it is built"): every card looks the
//                  same, no card has a state, and every line is drawn as a plain solid line.
//                  A card is then a button that can be chosen (`aria-pressed`), not one that
//                  opens a pop-up
//
// The look is in assets/styles/system-blocks.css.
//
// Front-end ideas used here, in plain words:
// - `data-state` on a card is an attribute the stylesheet reads. The script never sets a colour.
// - `element.animate(...)` plays a short animation on one element, once. A card pulses like
//   this when something is written to its part: a ring in the card's own state colour
//   (the stylesheet names it --pulse) that widens and fades.
// - `--cols` is a custom property: the script says how many columns a block has, and the
//   stylesheet (harness.css) works out the block's width from it.
// - `aria-expanded` on a block's name tells a screen reader whether its small box is open.
// - `getComputedStyle(element).getPropertyValue("--tiles")` reads a custom property the
//   stylesheet set. The stylesheet decides when the picture is narrow, and the script asks it.
// - A listener with `true` as its last argument hears a press on its way down to the pressed
//   thing, before that thing's own listener. `stopPropagation()` then keeps the press from it.

import { STATES, shapeTip, stateMark, stateTip } from "./chain.js";
import { countOf, el } from "./dom.js";
import { icon } from "./icons.js";
import { openUnder } from "./sheet.js";
import { drawSystemLines } from "./system-lines.js";

// The eight groups, and the parts of system.json inside each. They are listed in the order
// of the flow.
//   is        what the group is, in a few words. A count in it is read from the data. It is
//             not in the picture: it shows in the small box behind the group's name
//   icon      the group's icon, for its row of the groups' time chart
//   belongs   its shape: "world", "people", or the system (left out)
//   whole     the card for the whole thing (the agent, the heal loop). It stands beside the
//             group's name
//   columns   [{ name, parts }] the group's cards, sorted: a column's tiny heading, and its
//             parts from top to bottom. The columns and the parts are in the order things
//             happen in a run. Each order was checked against the data's `talks_to`:
//               site      the switch is set before the page is read. The heading says "the
//                         system", not "the agent": in the data the agent's tools reach the
//                         docs site only, and it is the heal loop that calls the fake API
//               agent     fetch_page drives the browser. The model writes. validate_spec,
//                         then submit_spec
//               loop      the four steps as the data numbers them. Then what a decision
//                         leads to. Help and memory in the order the loop reaches them:
//                         lessons at detect, notes before diagnose, escalation after a failed test
//               temporal  the server starts the worker's work
//               security  a fetch is checked on the way in, a spec on the way out
//               records   the collector hands its spans on to Grafana
//               people    a card arrives, a person decides
//   inside    Temporal is not a block of its own: it is a slim strip along the bottom edge of
//             this block. `lead` is the words before its name there ("runs on")
//   flat      Records is one slim row: its name, its headings and its cards in one line
//   runs      the pieces of system.json's "where_it_runs" that the group's parts run as.
//             Each piece says how it runs: a local process, a container, a file, a hosted service
//   runsIn    for a group whose parts have no piece of their own: where they run, in a few words
//   parts     (worked out below) every part of the group, the whole one first
const LAYOUT = [
  { id: "site", icon: "server", name: "Docs site and API", is: "A made-up vendor, so it can be broken on purpose.", belongs: "world", columns: [{ name: "How I change it", parts: ["break-switches"] }, { name: "What the system sees", parts: ["fake-docs-site", "fake-api"] }], runs: ["Fake docs site and fake API", "Break mode switch"] },
  { id: "loop", icon: "repeat", name: "The heal loop", is: "Plain code that notices a change and repairs the spec.", whole: "heal-loop", columns: [{ name: "The steps, in order", parts: ["heal-detect", "heal-diagnose", "heal-repair", "heal-decide"] }, { name: "After a decision", parts: ["versions-rollback"] }, { name: "Help and memory", parts: ["lessons", "notes-tips", "escalation"] }], runs: ["Agent run or heal loop in a terminal", "Approved specs and versions"] },
  { id: "temporal", icon: "workflow", name: "Temporal", is: "The heal loop runs on it. A dead worker loses nothing.", inside: "loop", lead: "runs on", columns: [{ name: null, parts: ["temporal-server", "temporal-worker"] }], runs: ["Temporal development server", "Temporal worker"] },
  { id: "agent", icon: "bot", name: "The agent", is: (system) => `An AI model with a browser and ${countOf(system.parts.filter((part) => part.name.startsWith("Tool: ")).length, "tool")}.`, whole: "agent", columns: [{ name: "Reads the page", parts: ["fetch-page", "browser"] }, { name: "Writes the spec", parts: ["model"] }, { name: "Checks and finishes", parts: ["validate-spec", "submit-spec"] }], runs: ["Agent run or heal loop in a terminal", "Model provider"] },
  { id: "people", icon: "users", name: "People", is: "Where a person is told, decides, and looks.", belongs: "people", columns: [{ name: "Is told", parts: ["discord-cards", "alert-catcher"] }, { name: "Decides", parts: ["heal-review"] }, { name: "Looks", parts: ["dashboard"] }], runs: ["Dashboard", "Alert catcher", "Discord"] },
  { id: "security", icon: "shield", name: "Security", is: "Rules in code that hold when the model is fooled.", columns: [{ name: "On the way in", parts: ["website-allowlist"] }, { name: "On the way out", parts: ["output-rules"] }, { name: "The test target", parts: ["outside-server"] }], runsIn: "inside the browser and the spec check" },
  { id: "records", icon: "database", name: "Records", is: "Every step is written down here.", flat: true, columns: [{ name: "Numbers", parts: ["run-log"] }, { name: "Content", parts: ["langsmith"] }, { name: "Timings", parts: ["otel-collector", "grafana"] }], runs: ["Run log", "Grafana and the OpenTelemetry collector", "LangSmith"] },
  { id: "proof", icon: "table", name: "The proof", is: "Not part of a run. The tests that break it on purpose, and count.", columns: [{ name: null, parts: ["catch-table", "model-comparison", "fake-models"] }], runsIn: "its own servers, started for each test" },
];
export const BLOCKS = LAYOUT.map((block) => ({ ...block, parts: [block.whole, ...block.columns.flatMap((column) => column.parts)].filter(Boolean) }));

// ---- How the blocks stand, and the lines between them (the owner's layout, task 013).
//
// The picture starts where the chain starts, with the docs page, top left:
//
//   Docs site and API  <--   The heal loop        <-->   People
//          ^                 (runs on Temporal)
//          |________________ The agent             <--   Security
//   The proof (dashed)
//                            |___ every part writes here ___|
//   Records: one slim row across the bottom
//
// Temporal is a slim strip along the bottom edge of the heal loop: the words "runs on", its
// name and its two cards in one line. The proof is not part of a run: it has no line. The
// records are joined by one connector (system-lines.js draws it).
//
// An arrow is a real connection: a part of one block talks to a part of another in
// data/harness/system.json (`talks_to`). `parts` names those connections, and they also say
// when the arrow is in use: while both of its parts work at the same moment of the recording.
//   word      the words beside the line, one string per row. `wordOf` gives them from the
//             recording instead, where they hold a count: how often the loop ran the agent
//   how       "across": level, between two blocks side by side. "down": upright, between two
//             blocks one above the other. "around": out of the first block's side, up through
//             the gap, and into the side of a block that stands higher (the agent reads the
//             docs site, which is up and to its left)
//   at        where the line runs, as a share of the stretch the two blocks stand side by side
//   waits     the arrow is in use while its second part waits for a person
//   after     the arrow is in use once its first part is done (an answer that has been given)
//   blocks    the arrow shows "blocked" once its first part has blocked something
export const ARROWS = [
  { id: "tests", from: "loop", to: "site", how: "across", at: 0.3, word: ["checks page,", "tests API"], parts: [["heal-detect", "fake-docs-site"], ["heal-repair", "fake-api"]] },
  { id: "reads", from: "agent", to: "site", how: "around", at: 0.78, word: ["reads the", "page"], parts: [["fetch-page", "fake-docs-site"]] },
  { id: "runs", from: "loop", to: "agent", how: "down", word: ["runs it"], wordOf: ({ runs }) => [runs ? `ran it ${countOf(runs, "time")}` : "runs it"], parts: [["heal-diagnose", "agent"], ["heal-repair", "agent"]] },
  { id: "asks", from: "loop", to: "people", how: "across", at: 0.2, word: ["asks the", "reviewer"], waits: true, parts: [["heal-decide", "heal-review"]] },
  { id: "alerts", from: "loop", to: "people", how: "across", at: 0.55, word: ["sends the", "alert card"], parts: [["heal-loop", "discord-cards"]] },
  { id: "answers", from: "people", to: "loop", how: "across", at: 0.9, word: ["answers"], after: true, parts: [["heal-review", "versions-rollback"], ["heal-review", "lessons"], ["heal-review", "temporal-server"]] },
  { id: "fetches", from: "security", to: "agent", how: "across", at: 0.3, word: ["checks every", "page fetch"], blocks: true, parts: [["website-allowlist", "browser"]] },
  { id: "specs", from: "security", to: "agent", how: "across", at: 0.8, word: ["checks every", "spec"], blocks: true, parts: [["output-rules", "submit-spec"]] },
];
// The one connector to the records: every part writes there, so it is one line, not thirty.
// It is in use once the recording has written to any of these parts. `under` names the
// blocks its bracket lies under: the system and the people. (The docs site is the outside
// world, and the proof is not part of a run.)
export const WRITES = { to: "records", under: ["loop", "agent", "people", "security"], word: "every part writes here", parts: ["run-log", "langsmith", "otel-collector", "grafana"] };

// One icon per part. They are the icons the page "How it is built" uses for the same parts.
export const PART_ICONS = {
  "fake-docs-site": "file-text", "fake-api": "plug", "break-switches": "zap",
  agent: "bot", model: "brain", "fetch-page": "file-search", "validate-spec": "list-checks", "submit-spec": "upload", browser: "app-window",
  "heal-loop": "repeat", "heal-detect": "scan-search", "heal-diagnose": "git-compare", "heal-repair": "wrench", "heal-decide": "scale", "versions-rollback": "file-check", lessons: "book-open", escalation: "arrow-up-right", "notes-tips": "file-pen-line",
  "temporal-server": "workflow", "temporal-worker": "cpu",
  "website-allowlist": "globe-lock", "output-rules": "shield-check", "outside-server": "server",
  "run-log": "scroll-text", "otel-collector": "inbox", grafana: "chart-gantt", langsmith: "list-tree",
  dashboard: "gauge", "heal-review": "user-check", "discord-cards": "send", "alert-catcher": "bell",
  "catch-table": "table", "model-comparison": "columns-2", "fake-models": "scroll",
};

// A part's name without its first words, from its name in the data: "Tool: fetch_page" is
// "fetch_page", "Heal step 1: detect" is "detect", "The browser (Playwright)" is "browser".
export const shortName = (name) => name.replace(/^(The |Tool: |Heal step \d+: )/, "").replace(/ \(.+\)$/, "");
// The short forms (task 013): a name that is too long for one line of a card. This is the
// one list of them. The full name is in the part's pop-up, and the card says it when pointed at.
export const SHORT_NAMES = {
  "break-switches": "switches",
  "fake-docs-site": "docs site",
  "validate-spec": "validate",
  "submit-spec": "submit",
  "heal-repair": "repair, test",
  "heal-review": "review",
  "versions-rollback": "versions",
  "notes-tips": "notes",
  "temporal-server": "server",
  "temporal-worker": "worker",
  "website-allowlist": "allowlist",
  "outside-server": "outside",
  "otel-collector": "OTel collector",
  "discord-cards": "Discord",
  "alert-catcher": "catcher",
  "model-comparison": "comparison",
};
// The name on a part's card.
export const cardName = (part) => SHORT_NAMES[part.id] ?? shortName(part.name);
// The number of a step of the heal loop, from its name in the data: "Heal step 3: ..." is "3".
const stepNumber = (name) => name.match(/^Heal step (\d+): /)?.[1] ?? null;

// Where a block runs, in the data's own words: how each of its pieces runs, each said once.
function runsAs(block, system) {
  if (block.runsIn) return block.runsIn;
  const pieces = system.where_it_runs?.pieces ?? [];
  const ways = block.runs.map((name) => pieces.find((piece) => piece.name.startsWith(name))?.runs_as).filter(Boolean);
  return [...new Set(ways)].join(", ");
}

const still = matchMedia("(prefers-reduced-motion: reduce)");

// What a part says where the recording on the page never uses it.
const NOT_USED = "not used in this recording";
// The first sentence of a part's text in the data: the one line about it in a block's sheet.
const firstSentence = (text) => text.split(/(?<=\.)\s+(?=[A-Z])/)[0];
// Where the words of a block's sheet come from: the line at its foot.
const SOURCE = "data/harness/system.json";

// The state of a block, from the states of its cards: it works while any of them works.
const ORDER = ["working", "waiting", "failed", "blocked", "done"];

export function drawSystem(system, { onPress, still: stands = false }) {
  const cards = {};
  const partOf = (id) => system.parts.find((part) => part.id === id);
  // One card, on one line: the icon, the name, the state's mark. A step's number sits on its
  // top left corner. A screen reader gets the part's full name.
  const drawCard = (part, whole = false) => {
    const state = el("span", { class: "sr-only" });
    const mark = el("span", { class: "sys-card-mark", "aria-hidden": "true" });
    const number = stepNumber(part.name);
    const short = cardName(part);
    const button = el(
      "button",
      { type: "button", class: whole ? "sys-card sys-card-whole" : "sys-card", "data-part": part.id, "data-state": "none", "data-used": String(stands), "aria-haspopup": stands ? null : "dialog", "aria-pressed": stands ? "false" : null, "data-tip": short === shortName(part.name) ? null : part.name },
      icon(PART_ICONS[part.id] ?? "circle-dashed"),
      el("span", { class: "sys-card-name", "aria-hidden": "true", text: short }),
      el("span", { class: "sr-only", text: part.name }),
      number ? el("span", { class: "sys-card-step", "aria-hidden": "true", text: number }) : null,
      mark,
      state,
    );
    button.addEventListener("click", () => onPress(part.id, button));
    cards[part.id] = { button, state, mark, shown: null, marks: 0 };
    return button;
  };

  // What is said about a group: what it is, how it runs, how many parts it has.
  const isOf = (block) => (typeof block.is === "function" ? block.is(system) : block.is);
  const runsLine = (block) => `Runs as ${runsAs(block, system)}.`;
  const countLine = (block) => `${countOf(block.parts.length, "part")} in this group.`;
  // The small box behind a group's name says those three things. One box for the whole
  // picture. It lies over the blocks, so nothing moves when it opens.
  const about = el("div", { class: "sys-about", id: "sys-about", role: "note", hidden: true });
  let aboutOf = null; // the name that opened the box
  const showAbout = (button, block) => {
    if (aboutOf) aboutOf.setAttribute("aria-expanded", "false");
    aboutOf = button === aboutOf ? null : button;
    about.hidden = !aboutOf;
    if (!aboutOf) return;
    aboutOf.setAttribute("aria-expanded", "true");
    about.replaceChildren(el("strong", { text: block.name }), el("p", { text: isOf(block) }), el("p", { class: "sys-about-runs", text: runsLine(block) }), el("p", { class: "sys-about-runs", text: countLine(block) }));
    // Under the name, and never outside the picture.
    const [at, frame] = [button.getBoundingClientRect(), root.getBoundingClientRect()];
    about.style.top = `${at.bottom - frame.top + 6}px`;
    about.style.left = `${Math.max(0, Math.min(at.left - frame.left, frame.width - about.offsetWidth))}px`;
  };
  const names = {}; // each block's name, by the block's id: its sheet grows out of it
  const drawName = (block) => {
    const button = el("button", { type: "button", class: "sys-block-name", "aria-expanded": "false", "aria-controls": "sys-about" }, el("span", { text: block.name }), icon("info"));
    button.addEventListener("click", () => showAbout(button, block));
    names[block.id] = button;
    return el("h3", { "data-tip": shapeTip(block.belongs ?? "system") }, button);
  };

  const made = {};
  for (const block of BLOCKS) {
    const columns = block.columns.map((column) => ({ ...column, parts: column.parts.map(partOf).filter(Boolean) })).filter((column) => column.parts.length);
    const cols = el("div", { class: "sys-cols" }, columns.map((column) => el("div", { class: "sys-col" }, column.name ? el("p", { class: "sys-col-name", text: column.name }) : null, el("ul", { class: "sys-cards", "aria-label": column.name ?? block.name }, column.parts.map((part) => el("li", {}, drawCard(part)))))));
    const whole = block.whole && partOf(block.whole) ? drawCard(partOf(block.whole), true) : null;
    // A strip (Temporal) is one line inside another block: a few words, its name, its cards.
    const root = block.inside
      ? el("div", { class: "sys-strip", "data-block": block.id, "data-state": "none", role: "group", "aria-label": block.name }, el("span", { class: "sys-strip-lead", text: block.lead }), drawName(block), cols)
      : el("section", { class: "sys-block", "data-block": block.id, "data-belongs": block.belongs ?? "system", "data-flat": block.flat ? "true" : null, "data-state": "none", "aria-label": block.name }, el("header", { class: "sys-block-head" }, drawName(block), whole), cols);
    root.style.setProperty("--cols-full", String(columns.length));
    made[block.id] = { ...block, root };
  }
  for (const block of Object.values(made)) if (block.inside) made[block.inside].root.append(block.root);
  const blocks = Object.values(made);
  const blockOf = (id) => made[id]?.root ?? null;
  // The stylesheet puts each block in its place (harness.css, "The picture").
  const picture = el("div", { class: "sys-picture" }, blocks.filter((block) => !block.inside).map((block) => block.root));
  const root = el("div", { class: "sys-blocks" }, picture, about);
  const lines = drawSystemLines({ root: picture, blockOf, arrows: ARROWS, writes: WRITES });
  picture.append(lines.layer);

  // ---- On a phone: a block opens as a sheet (task 014d).
  // Is the picture drawn with tiles? The stylesheet decides it (system-blocks.css, "A narrow
  // picture") and says so in the custom property --tiles.
  const tiles = () => getComputedStyle(picture).getPropertyValue("--tiles").trim() === "1";
  // While a block's sheet is open: { part id: a function that brings its row up to date }.
  let listed = null;
  // The sheet of one block: what the group is, how it runs, and its parts by their full names,
  // under the headings of the block's columns. A row is a button. Pressing it is pressing the
  // part's card. `focusPart` puts the keyboard on that part's row.
  const openBlock = (block, focusPart = null) => {
    const rows = {};
    let sheet = null;
    const drawRow = (part) => {
      const card = cards[part.id].button;
      const state = stands ? null : el("span", { class: "sys-row-state" });
      const row = el(
        "button",
        { type: "button", class: "sys-row", "data-part": part.id, "aria-haspopup": stands ? null : "dialog" },
        el("span", { class: "sys-row-icon", "aria-hidden": "true" }, icon(PART_ICONS[part.id] ?? "circle-dashed")),
        el("span", { class: "sys-row-words" }, el("strong", { class: "sys-row-name", text: part.name }), state, el("span", { class: "sys-row-what", text: firstSentence(part.what_it_does) })),
        icon("chevron-right"),
      );
      // The row shows what the card shows: its state while a recording plays. Where nothing
      // plays (the page "How it is built" marks these on the card and on the picture): whether
      // the part is the chosen one, and whether a search did not find it.
      const paint = () => {
        if (stands) {
          if (card.getAttribute("aria-pressed") === "true") row.setAttribute("aria-current", "true");
          row.dataset.quiet = String(picture.dataset.finding === "true" && card.dataset.quiet === "true");
          return;
        }
        row.dataset.state = card.dataset.state;
        state.replaceChildren(card.dataset.used === "true" ? stateMark(card.dataset.state) : NOT_USED);
      };
      paint();
      row.addEventListener("click", () => {
        if (!stands) return onPress(part.id, row, true);
        // Where nothing plays, the part's facts are on the page, not in a pop-up: the sheet
        // closes first, and the part is chosen once it has closed.
        sheet.dialog.addEventListener("close", () => onPress(part.id, card, true), { once: true });
        sheet.close(true);
      });
      rows[part.id] = { row, paint };
      return el("li", {}, row);
    };
    const drawGroup = (name, ids) => {
      const parts = ids.map(partOf).filter(Boolean);
      return parts.length ? el("section", { class: "sys-sheet-col" }, name ? el("h3", { text: name }) : null, el("ul", { class: "sys-rows", "aria-label": name ?? block.name }, parts.map(drawRow))) : null;
    };
    const body = el("div", { class: "sys-sheet", "data-block": block.id }, el("p", { class: "sys-sheet-runs", text: `${runsLine(block)} ${countLine(block)}` }), drawGroup(null, [block.whole]), block.columns.map((column) => drawGroup(column.name, column.parts)));
    // `openUnder` (sheet.js) is a sheet that stays open while a part's pop-up lies over it, so
    // closing the pop-up leads back to this list. The small words over the block's name are
    // short, so they fit beside Close on a narrow phone: "One of 8 groups".
    sheet = openUnder({ icon: block.icon, name: `One of ${countOf(blocks.length, "group")}`, zone: block.belongs ?? "system", question: block.name, line: isOf(block), body, source: SOURCE, opener: names[block.id], wide: false });
    listed = rows;
    sheet.dialog.addEventListener("close", () => listed === rows && (listed = null), { once: true });
    rows[focusPart]?.row.focus();
  };
  // A press anywhere on a block opens its sheet while the picture is drawn with tiles. It is
  // heard on its way down, so the card or the name under the finger does not get it. (A card
  // reached with the keyboard is "pressed" with Enter: the sheet then opens on that part's row.)
  picture.addEventListener(
    "click",
    (event) => {
      const pressed = event.target.closest?.(".sys-strip, .sys-block");
      if (!pressed || !tiles()) return;
      event.stopPropagation();
      openBlock(made[pressed.dataset.block], event.target.closest(".sys-card")?.dataset.part);
    },
    true,
  );

  // A press anywhere else closes the small box. So does Escape, and the keyboard stays on the name.
  document.addEventListener("pointerdown", (event) => aboutOf && !about.contains(event.target) && !event.target.closest?.(".sys-block-name") && showAbout(aboutOf));
  root.addEventListener("keydown", (event) => event.key === "Escape" && aboutOf && showAbout(aboutOf));
  // Standing still: every line is a plain solid line, as after a recording that used every part.
  if (stands) lines.show(Object.fromEntries(Object.keys(cards).map((id) => [id, { state: "done" }])));

  return {
    root,
    // How many parts are drawn, and in how many blocks: the section's title counts them.
    count: { parts: Object.keys(cards).length, blocks: blocks.length },
    card: (id) => cards[id]?.button ?? null,
    tiles,
    // Show every part's state at this moment. `used` is the ids of the parts the recording uses
    // at all. With `pulse`, a card that got a new mark since the last call pulses once: a record
    // that is written to, a card that arrives, a check that blocks.
    // `facts` are counts of the recording so far, for an arrow whose words hold one: { runs }.
    show(states, used = null, pulse = false, facts = {}) {
      for (const [id, card] of Object.entries(cards)) {
        const state = states[id]?.state ?? "none";
        const marks = states[id]?.marks ?? 0;
        if (pulse && marks > card.marks && state !== "working" && !still.matches) card.button.animate([{ boxShadow: "0 0 0 0 var(--pulse)" }, { boxShadow: "0 0 0 0.5rem transparent" }], { duration: 520, easing: "ease-out" });
        card.marks = marks;
        const isUsed = used ? used.has(id) : state !== "none";
        const key = `${state}|${isUsed}`;
        if (card.shown === key) continue;
        card.shown = key;
        card.button.dataset.state = state;
        card.button.dataset.used = String(isUsed);
        card.mark.replaceChildren(state === "none" ? "" : icon(STATES[state].mark));
        if (state === "none") delete card.mark.dataset.tip;
        else card.mark.dataset.tip = stateTip(state);
        card.state.textContent = `, ${isUsed ? STATES[state].words : NOT_USED}`;
        // The same part in the list of an open sheet follows.
        listed?.[id]?.paint();
      }
      for (const block of blocks) {
        const own = block.parts.map((id) => states[id]?.state).filter(Boolean);
        block.root.dataset.state = ORDER.find((state) => own.includes(state)) ?? "none";
      }
      lines.show(states, facts);
    },
  };
}
