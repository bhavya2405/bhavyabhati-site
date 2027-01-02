// The page "How it is built": every part of the harness, what it talks to, where it all runs,
// and the known limits. Nothing plays here.
//
// Task 014 rebuilt it on the picture the rest of the site uses. Until then this page had a map
// of its own, with its own three worlds and its own names for the parts ("Page reader",
// "Allowed websites", "Repair routine"). A visitor met two pictures of one system. Now:
//   - the picture is "The whole system" of the page "Watch it run", drawn by the same code
//     (system-blocks.js): the same eight groups, the same cards, the same icons, the same lines
//   - a part has the name the data gives it (data/harness/system.json), as everywhere else
//   - when the page opens nothing is chosen, nothing is dimmed and nothing is open, unless the
//     address names a part ("#part-agent")
//
// What only this page has, and keeps:
//   - press a card and it is chosen: its own lines are drawn, solid to each part it talks to
//     and dashed from each part that talks to it, and every other card goes quiet. Pressing it
//     again, pressing empty space in the picture, or the Escape key clears the choice
//   - the chosen part's facts, under the picture: what it does, what it would need in
//     production, what it talks to, how it is started, its address, where it keeps data
//   - a search field: it dims every card that does not hold the words
//   - "Where it all runs": the laptop with what runs on it and the few things outside it, how
//     each piece is started, the keys' names, and the known limits
//
// On a phone held upright the picture keeps its arrangement and a card is a small tile (task
// 014d, system-blocks.js). A tile is too small to press, so a press on a group opens a sheet
// with the group's parts by name, and a press on a part in that list chooses it: the sheet
// closes, the picture shows the part's lines, and its facts open under the picture as on a laptop.
//
// Every word about a part comes from the data. This file adds only what the data does not
// have: which parts are ready-made software, and which part says more about a known limit.
//
// Places with an address of their own: #map, #where-it-runs, #in-production, #known-limits
// (also #limits), #keys-and-settings, and a part: #part-agent (or the part's id alone).
//
// Front-end ideas used here, in plain words:
// - SVG is the browser's drawing language. The chosen part's lines are <line> and <polygon>
//   elements in one <svg> that lies over the picture. They are drawn again whenever a part is
//   chosen or the picture changes its size.
// - `getBoundingClientRect()` gives the place and size of an element on the screen. A line is
//   worked out from the places of two cards.
// - A ResizeObserver calls a function when an element changes its size.
// - `aria-pressed` on a card tells a screen reader, and the stylesheet, which part is chosen.
// - The part of an address after "#" is its hash (`location.hash`). This page is drawn by a
//   script, so the script goes to that place itself once the page is there.
// - A regular expression (`new RegExp(...)`) finds words in a text, like Python's `re` module.

import { SHAPES } from "./chain.js";
import { count, dataUrl, el, getJson, markReady, showProblem, whenResized } from "./dom.js";
import { icon } from "./icons.js";
import { disclosure, searchBox, source, tag } from "./page.js";
import { openPicture } from "./sheet.js";
import { BLOCKS, PART_ICONS, drawSystem, shortName } from "./system-blocks.js";
import { TERMS, term } from "./terms.js";

const FILE = "harness/system.json";
// Two more files, each for one fact: the pictures of the dashboard, and the models that were compared.
const PICTURES_FILE = "harness/pictures.json";
const MODELS_FILE = "harness/models.json";
// The history that Temporal kept of one recorded loop: it names every step the worker ran.
const HISTORY_FILE = "harness/scenes/breaking-change/approved/temporal/loop-314.json";
const root = document.querySelector(".system-page");

// The parts that are ready-made software, not built for this project. The data does not say it in one
// field, so it is listed here from what each part's text says it is.
const READY_MADE = new Set(["model", "browser", "otel-collector", "grafana", "langsmith", "temporal-server"]);

// Words in the data's own sentences that a new reader may not know, each with its id in terms.js.
// The first time one of them comes up in a part's facts it can be pressed for its one line.
const KNOWN_WORDS = [
  ["LangGraph graph", "langgraph"],
  ["LangGraph", "langgraph"],
  ["tool calls", "tool"],
  ["Ollama", "ollama"],
  ["job runner", "job-runner"],
  ["secrets manager", "secrets-manager"],
  ["Discord webhook", "webhook"],
  ["Temporal", "temporal"],
  ["heal loop", "repair-routine"],
  ["allowlist", "allowlist"],
  ["catch table", "catch-table"],
  ["content rules", "content-rules"],
  ["output rules", "output-rules"],
  ["security event", "security-event"],
  ["fingerprint", "fingerprint"],
  ["fake models", "scripted-model"],
  ["Escalation", "stronger-model"],
  ["tips", "tips"],
  ["127.0.0.1", "this-laptop"],
  ["data/harness.db", "run-log"],
];
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const WORD_FINDER = new RegExp(KNOWN_WORDS.map(([word]) => `(?<!\\w)${escaped(word)}(?![\\w/])`).join("|"), "g");
// A sentence of the data as pieces: its text, with each known word as a button the first time it
// comes up. `seen` holds the ids already made, so one part's facts show each word once. A word
// that terms.js does not have yet stays plain text.
function withWords(text, seen = new Set()) {
  const pieces = [];
  let last = 0;
  for (const match of String(text).matchAll(WORD_FINDER)) {
    const id = KNOWN_WORDS.find(([word]) => word === match[0])[1];
    if (seen.has(id) || !TERMS[id]) continue;
    seen.add(id);
    pieces.push(text.slice(last, match.index), term(id, match[0]));
    last = match.index + match[0].length;
  }
  pieces.push(text.slice(last));
  return pieces;
}

// Which part says more about a known limit. A limit is one sentence of the data. The part's own
// facts hold the rest, so each limit leads to its part.
const LIMIT_PARTS = [
  [/DNS lookups/, "website-allowlist"],
  [/still be fooled/, "output-rules"],
  [/by one model call/, "agent"],
  [/ignores unknown fields/, "fake-api"],
  [/waiting for review/, "heal-review"],
  [/no login/, "dashboard"],
  [/local development server/, "temporal-server"],
  [/memory for one website/, "notes-tips"],
  [/^Escalation/, "escalation"],
];

// The kinds of piece in "Where it all runs", as the data names them, with an icon for each.
const HOSTED = "hosted service";
// Each kind in plain words. "Docker container" stays in it, and can be pressed for its one line.
const KIND_NAMES = { "Docker container": ["Ready-made, in a ", "Docker container"], "local Python process": ["Built here, as a Python process"], "file": ["Files"], [HOSTED]: ["Other companies' services"] };
// The part of the picture that a piece stands for, found by the piece's name.
const PIECE_PARTS = [
  [/^Grafana/, "grafana"],
  [/^Temporal development server/, "temporal-server"],
  [/^Fake docs site/, "fake-docs-site"],
  [/^Dashboard/, "dashboard"],
  [/^Temporal worker/, "temporal-worker"],
  [/^Alert catcher/, "alert-catcher"],
  [/heal loop in a terminal/, "heal-loop"],
  [/^Run log/, "run-log"],
  [/^Approved specs/, "versions-rollback"],
  [/^Break mode/, "break-switches"],
  [/^Model provider/, "model"],
  [/^LangSmith/, "langsmith"],
  [/^Discord/, "discord-cards"],
];
const KIND_ICONS = { "Docker container": "package", "local Python process": "square-terminal", "file": "database", [HOSTED]: "globe" };

// When a card is chosen, at least this much of the facts under the picture comes into the window, in pixels.
const FACTS_PEEK = 170;
// The room the header takes at the top of the window, with a little air, in pixels.
const HEADER_ROOM = 72;

// With "reduce motion" on, the page does not glide to a place: it jumps.
const still = window.matchMedia("(prefers-reduced-motion: reduce)");
const glide = () => (still.matches ? "instant" : "smooth");

// "1 part", "8 parts", "no other part".
const partsWord = (n) => (n === 0 ? "no other part" : `${count(n)} ${n === 1 ? "part" : "parts"}`);
// "7 parts talk to it", "1 part talks to it", "No other part talks to it".
const talkToIt = (n) => (n === 0 ? "No other part talks to it" : `${partsWord(n)} ${n === 1 ? "talks" : "talk"} to it`);

async function draw() {
  const [system, pictures, models, history] = await Promise.all([getJson(FILE), getJson(PICTURES_FILE), getJson(MODELS_FILE), getJson(HISTORY_FILE)]);
  const parts = system.parts;
  const byId = new Map(parts.map((part) => [part.id, part]));
  // Who talks to a part: the data only says whom a part talks to, so the other direction is worked out here.
  const usedBy = new Map(parts.map((part) => [part.id, parts.filter((other) => other.talks_to.includes(part.id)).map((other) => other.id)]));
  // The group a part stands in, in the picture: one of the eight of system-blocks.js.
  const groupOf = (id) => BLOCKS.find((block) => block.parts.includes(id));

  // What the visitor chose: a part or nothing, and maybe some words to find parts by.
  const state = { chosen: null, words: "" };

  // ---- The picture: the same one as on "Watch it run", standing still. ----
  // A press on a card chooses its part, and a second press clears the choice. A press on a part
  // in the list of a group's sheet (`listed`, on a phone) only ever chooses: the keyboard then
  // goes to the facts, because the list it was on has closed.
  const blocks = drawSystem(system, { onPress: (id, button, listed) => (listed ? choose(id, { focus: true }) : choose(state.chosen === id ? null : id)), still: true });
  const picture = blocks.root.querySelector(".sys-picture");
  blocks.root.id = "map";
  const wires = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  wires.setAttribute("class", "sys-wires");
  wires.setAttribute("aria-hidden", "true");
  picture.append(wires);
  // A press on empty space in the picture clears the choice.
  blocks.root.addEventListener("click", (event) => state.chosen && !event.target.closest("button") && choose(null));
  // So does Escape, unless it is closing something that lies over the page.
  document.addEventListener("keydown", (event) => event.key === "Escape" && state.chosen && !document.querySelector("dialog[open], .sys-about:not([hidden])") && choose(null));

  // ---- The finder: a search field over the picture. ----
  const search = searchBox({ label: "Find a part", placeholder: "a name, a word, a port", onInput: (text) => find(text.trim().toLowerCase()) });
  const searchInput = search.querySelector("input");
  // The words a search looks through: everything the data says about the part.
  const haystack = new Map(parts.map((part) => [part.id, [part.name, part.id, groupOf(part.id)?.name, part.what_it_does, part.started_by, part.address, part.keeps_data_in].join(" ").toLowerCase()]));
  const matches = (part) => haystack.get(part.id).includes(state.words);
  // Enter in the search field chooses the first part found. A part whose name has the words comes
  // before a part that only mentions them.
  searchInput.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || !state.words) return;
    const found = parts.find((part) => part.name.toLowerCase().includes(state.words)) ?? parts.find(matches);
    if (found) choose(found.id);
  });
  function find(words) {
    state.words = words;
    paint();
  }

  // ---- One line over the picture says what it shows now, and what the two kinds of line mean. ----
  const status = el("p", { class: "map-status", role: "status" });
  const key = el(
    "p",
    { class: "map-key" },
    el("span", { class: "key-item" }, el("span", { class: "key-line out", "aria-hidden": "true" }), "a part it talks to"),
    el("span", { class: "key-item" }, el("span", { class: "key-line in", "aria-hidden": "true" }), "a part that talks to it"),
  );

  // ---- The facts of one part. ----
  // A link to another part: its icon and its name. Pressing it chooses that part.
  const partLink = (id) => {
    const other = byId.get(id);
    const link = el("button", { type: "button", class: "part-link" }, icon(PART_ICONS[id] ?? "circle-dashed"), shortName(other.name));
    link.addEventListener("click", () => choose(id, { focus: true }));
    return link;
  };
  // One fact: a small name and its value. A known word in the value can be pressed (`seen`: see withWords).
  const fact = (name, value, seen, mono = false) => el("div", { class: "fact" }, el("h4", { text: name }), el("p", { class: mono ? "mono" : null }, withWords(value, seen)));
  const linksFact = (name, ids) => el("div", { class: "fact" }, el("h4", { text: name }), ids.length ? el("div", { class: "part-links" }, ids.map(partLink)) : null);
  const marks = (part) => {
    const group = groupOf(part.id);
    return el("p", { class: "fact-marks" }, group ? tag(`group: ${group.name}`) : null, group ? tag(`belongs to ${SHAPES[group.belongs ?? "system"]}`) : null, tag(READY_MADE.has(part.id) ? "ready-made software" : "built for this project"));
  };

  // Some parts have one more fact, each from its own data file.
  // The dashboard: the pictures of it. Each opens large, in place.
  function dashboardPictures() {
    const open = (one) => {
      const button = el("button", { type: "button", class: "picture-link", "aria-haspopup": "dialog" }, icon("scan-search"), one.caption);
      button.addEventListener("click", () => openPicture({ src: dataUrl(`harness/${one.file}`), caption: one.caption, opener: button }));
      return el("li", {}, button);
    };
    return [
      el("div", { class: "fact" }, el("h4", { text: `${count(pictures.pictures.length)} pictures of it` }), el("ul", { class: "picture-links" }, pictures.pictures.map(open))),
      source({ file: PICTURES_FILE, note: pictures.about }),
    ];
  }
  // The model, and the model comparison: which models were compared, and what the local ones ran on.
  function comparedModels() {
    return [
      el("div", { class: "fact" }, el("h4", { text: `The ${count(models.models.length)} models I compared` }), el("p", { class: "mono", text: models.models.join(", ") })),
      el("div", { class: "fact" }, el("h4", { text: "The local models ran on" }), el("p", { class: "mono", text: models.local_models_ran_on })),
      source({ file: MODELS_FILE, date: models.date, note: models.about }),
    ];
  }
  // Temporal's server and its worker: the steps of one recorded loop, as Temporal's own history names them.
  // Temporal calls one such step an activity. Two of the steps hold a run of the agent: the parts
  // "diagnose" and "repair and API test" say so in the data.
  const WITH_AN_AGENT_RUN = { diagnose: "one agent run", repair: "a second agent run" };
  function recordedSteps() {
    const steps = history.events.filter((event) => event.kind === "activity_task_scheduled").map((event) => event.activity);
    return [
      el("div", { class: "fact" }, el("h4", { text: `The ${count(steps.length)} steps of one recorded loop, each one Temporal activity` }), el("p", { class: "mono", text: steps.map((step) => (WITH_AN_AGENT_RUN[step] ? `${step} (${WITH_AN_AGENT_RUN[step]})` : step)).join(", ") })),
      source({ file: HISTORY_FILE, note: history.about }),
    ];
  }
  const MORE_FACTS = { "dashboard": dashboardPictures, "model": comparedModels, "model-comparison": comparedModels, "temporal-server": recordedSteps, "temporal-worker": recordedSteps };

  // The commands, the address and the files of a part are one press away. Once the visitor has
  // opened them for one part they stay open for the next, until the visitor closes them.
  let rawOpen = false;
  function facts(part, seen) {
    const talksTo = part.talks_to.filter((id) => byId.has(id));
    const raw = disclosure("How it is started, its address, its files", [
      fact("What starts it: a command I type, or another part", part.started_by, seen, true),
      fact("Its address, if it has one", part.address, seen, true),
      fact("Where it keeps data", part.keeps_data_in, seen, true),
    ]);
    raw.open = rawOpen;
    raw.addEventListener("toggle", () => (rawOpen = raw.open));
    return [
      fact("What it would need in production", part.in_production, seen),
      linksFact(`It talks to ${partsWord(talksTo.length)}`, talksTo),
      linksFact(talkToIt(usedBy.get(part.id).length), usedBy.get(part.id)),
      MORE_FACTS[part.id]?.() ?? null,
      raw,
      // The project's own doc is named as plain text: its repo is private, so there is no link to it.
      source({ file: FILE, note: `The part "${part.id}". I wrote it from the project's own ${part.source.file}, under "${part.source.heading}".` }),
    ];
  }

  // Under the picture: the chosen part's facts. The panel is there only while a part is chosen.
  const side = el("section", { class: "facts", "aria-label": "The chosen part", hidden: true });
  function showFacts(part) {
    side.hidden = !part;
    if (!part) return side.replaceChildren();
    const seen = new Set(); // the known words already made pressable in this part's facts
    const close = el("button", { type: "button", class: "quiet-button facts-close" }, icon("x"), el("span", { text: "Clear the choice" }));
    close.addEventListener("click", () => {
      const card = blocks.card(part.id);
      choose(null);
      card?.focus({ preventScroll: true });
    });
    side.dataset.belongs = groupOf(part.id)?.belongs ?? "system";
    side.replaceChildren(
      el("header", { class: "facts-head" }, el("span", { class: "facts-badge", "aria-hidden": "true" }, icon(PART_ICONS[part.id] ?? "circle-dashed")), el("h3", { class: "facts-name", tabindex: "-1", text: part.name }), close),
      el("div", { class: "facts-body" }, el("div", { class: "facts-first" }, marks(part), el("p", { class: "facts-what" }, withWords(part.what_it_does, seen))), facts(part, seen)),
    );
  }

  // ---- Choosing a part, or nothing (null). `focus` puts the keyboard on the facts' name: for a
  //      press on a link to a part, which is not that part's own card.
  function choose(id, { focus = false, scroll = true } = {}) {
    state.chosen = id;
    // A chosen part ends a search: the picture shows its lines again.
    if (id && state.words) {
      state.words = "";
      searchInput.value = "";
    }
    paint();
    showFacts(id ? byId.get(id) : null);
    if (!id) return;
    if (focus) side.querySelector(".facts-name").focus({ preventScroll: true });
    if (!scroll) return;
    // A link further down the page brings the picture back. A press on a card keeps the picture
    // where it is, so the card's lines stay in view: the page only moves far enough to show the
    // top of the facts, and never so far that the picture's own top leaves the window.
    const [box, facts] = [blocks.root.getBoundingClientRect(), side.getBoundingClientRect()];
    if (focus && box.bottom < FACTS_PEEK) return blocks.root.scrollIntoView({ block: "start", behavior: glide() });
    const move = Math.min(facts.top - (innerHeight - FACTS_PEEK), box.top - HEADER_ROOM);
    if (move > 0) window.scrollBy({ top: move, behavior: glide() });
  }

  // ---- Paint the picture: which cards are lit, the chosen part's lines, and the status line. ----
  function paint() {
    const chosen = state.chosen ? byId.get(state.chosen) : null;
    const finding = Boolean(state.words);
    const out = chosen ? chosen.talks_to.filter((id) => byId.has(id)) : [];
    const into = chosen ? usedBy.get(chosen.id) : [];
    let found = 0;
    for (const part of parts) {
      const card = blocks.card(part.id);
      if (!card) continue;
      const lit = finding ? matches(part) : !chosen || part.id === chosen.id || out.includes(part.id) || into.includes(part.id);
      if (finding && lit) found += 1;
      card.setAttribute("aria-pressed", String(part.id === chosen?.id));
      card.dataset.quiet = String(!lit);
      // What the card is to the chosen part: it is talked to, it talks to it, or both.
      const link = !chosen || finding || part.id === chosen.id ? null : out.includes(part.id) && into.includes(part.id) ? "both" : out.includes(part.id) ? "to" : into.includes(part.id) ? "from" : null;
      if (link) card.dataset.link = link;
      else delete card.dataset.link;
    }
    // The picture is "chosen" while a part's own lines are drawn: its lines between the groups step back.
    picture.dataset.chosen = String(Boolean(chosen) && !finding);
    picture.dataset.finding = String(finding);
    drawWires();
    // On a phone a part is a small tile, and its group is the thing to press.
    const byGroup = blocks.tiles() ? "Press a group to see its parts by name." : null;
    if (finding) status.textContent = found ? `${partsWord(found)} for "${state.words}". ${byGroup ?? "Press one to see what it talks to."}` : `No part for "${state.words}".`;
    else if (chosen) status.textContent = `${shortName(chosen.name)} talks to ${partsWord(out.length)}. ${talkToIt(into.length)}. Its facts are under the picture.`;
    else status.textContent = `${count(parts.length)} parts in ${count(blocks.count.blocks)} groups. ${byGroup ?? "Press a part to see what it does and what it talks to."}`;
  }

  // ---- The lines of the chosen part. A solid line goes to a part it talks to. A dashed line
  //      comes from a part that talks to it. Each line runs from the edge of one card to the edge
  //      of the other. ----
  function drawWires() {
    wires.replaceChildren();
    const chosen = state.chosen ? byId.get(state.chosen) : null;
    const frame = picture.getBoundingClientRect();
    if (!chosen || state.words || !frame.width) return;
    wires.setAttribute("viewBox", `0 0 ${frame.width} ${frame.height}`);
    // A card's place inside the picture: its middle, its width and its height.
    const boxOf = (id) => {
      const box = blocks.card(id).getBoundingClientRect();
      return { x: box.left - frame.left + box.width / 2, y: box.top - frame.top + box.height / 2, w: box.width, h: box.height };
    };
    const from = boxOf(chosen.id);
    const out = chosen.talks_to.filter((id) => byId.has(id) && blocks.card(id) && id !== chosen.id);
    const into = usedBy.get(chosen.id).filter((id) => blocks.card(id) && id !== chosen.id);
    // The lines that come in are drawn first, so the lines that go out lie on top.
    for (const id of into.filter((one) => !out.includes(one))) wire(wires, boxOf(id), from, "in", false);
    for (const id of out) wire(wires, from, boxOf(id), "out", into.includes(id));
  }

  // ---- Put the page together. ----
  const hosted = system.where_it_runs.pieces.filter((piece) => piece.runs_as === HOSTED);
  const limits = system.where_it_runs.known_limits;
  // One count in the head: the number, and what it counts as a link to that place on this page.
  // A press always goes there, also when the address already ends with that place.
  const headStat = (value, words, to, after = "") => {
    const link = el("a", { href: to, text: words });
    link.addEventListener("click", () => setTimeout(goToHash));
    return el("div", { class: "stat" }, el("strong", { text: count(value) }), el("span", {}, link, after));
  };
  root.replaceChildren(
    el(
      "header",
      { class: "page-head" },
      el("p", { class: "eyebrow", text: "agent-ops-harness" }),
      el("h1", { text: "How it is built." }),
      el("p", { class: "lead", text: "Every part of the system around the AI agent: what it does, how it starts and where it runs." }),
      el(
        "div",
        { class: "head-side" },
        el(
          "div",
          { class: "stat-row" },
          headStat(parts.length, "parts in the picture", "#map", `: ${count(parts.filter((part) => !READY_MADE.has(part.id)).length)} built for this project, ${count(parts.filter((part) => READY_MADE.has(part.id)).length)} ready-made`),
          headStat(hosted.length, "services outside the laptop", "#where-it-runs", ". All the rest runs on it."),
          headStat(limits.length, "known limits", "#known-limits"),
        ),
        // One source line for the three figures. It stands under them, where it has room to open.
        source({
          file: FILE,
          note: `${count(parts.length)} is the number of entries in "parts". The ready-made ones are ${parts.filter((part) => READY_MADE.has(part.id)).map((part) => shortName(part.name)).join(", ")}: I marked them from what each part's text says. ${count(hosted.length)} is the number of pieces in "where_it_runs" that run as "${HOSTED}". ${count(limits.length)} is the number of entries in its "known_limits".`,
        }),
        el("p", { class: "note-line" }, el("span", {}, "Nothing plays on this page. ", el("a", { href: "../run/", text: "The base run and the five scenarios show this system at work." }))),
      ),
    ),
    el(
      "section",
      { class: "section map-section" },
      el(
        "div",
        { class: "explore" },
        el("header", { class: "section-head" }, el("span", { class: "plate", text: "01" }), el("h2", { text: "The whole system" }), el("p", { text: "The same picture as on Watch it run. Press a part to see what it does and what it talks to." })),
        search,
        el("div", { class: "map-bar" }, status, key),
        blocks.root,
        side,
      ),
    ),
    whereItRuns(system.where_it_runs, parts, partLink, (id) => choose(id, { focus: true })),
  );

  paint();
  // The lines depend on where the cards are, so they are drawn again when the picture changes its
  // size, and once more when the fonts have loaded and the words have their final widths.
  whenResized(picture, drawWires);
  document.fonts?.ready.then(drawWires);

  // ---- An address that names a place on this page (see "the hash" at the top of this file).
  //      "#known-limits" and "#in-production" open that list. "#part-agent" chooses that part.
  //      Other pages also write "#limits" for the list of limits, and a part's id alone
  //      ("#heal-detect"), so both of those work too. ----
  function goToHash() {
    const asked = decodeURIComponent(location.hash.slice(1));
    const name = asked === "limits" ? "known-limits" : asked;
    const id = name.startsWith("part-") ? name.slice(5) : name;
    if (byId.has(id) && !document.getElementById(name)) {
      choose(id, { scroll: false });
      return blocks.root.scrollIntoView({ behavior: "instant" });
    }
    const place = name ? document.getElementById(name) : null;
    if (!place) return;
    if (place.tagName === "DETAILS") place.open = true;
    place.scrollIntoView({ behavior: "instant" });
  }
  addEventListener("hashchange", goToHash);
  goToHash();
}

// One line from card `a` to card `b`, with an arrow head at `b` (and one at `a` when both talk to
// each other). A box is its middle (x, y), its width and its height.
function wire(layer, a, b, kind, bothWays) {
  // Two cards in one column or one row get a straight upright or level line. Any other two
  // get a slanted line between the two edges, aimed from middle to middle.
  const inLine = Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 20 || Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 8;
  const start = inLine ? nearestPoint(a, b) : edgePoint(a, b);
  const end = inLine ? nearestPoint(b, start) : edgePoint(b, a);
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  if (length < 4) return; // the two cards touch
  const unit = { x: (end.x - start.x) / length, y: (end.y - start.y) / length };
  const head = Math.min(8, length / 2); // the arrow head's length
  const draw = (tag, attributes) => {
    const shape = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
    layer.append(shape);
  };
  // The arrow head: a small triangle with its tip on the card's edge.
  const arrow = (tip, dir) => {
    const back = { x: tip.x - dir.x * head, y: tip.y - dir.y * head };
    const points = [tip, { x: back.x - dir.y * 4, y: back.y + dir.x * 4 }, { x: back.x + dir.y * 4, y: back.y - dir.x * 4 }];
    draw("polygon", { class: `wire-head ${kind}`, points: points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ") });
  };
  // The line stops where an arrow head begins, so it does not show through the tip.
  const lineStart = bothWays ? { x: start.x + unit.x * head, y: start.y + unit.y * head } : start;
  const lineEnd = { x: end.x - unit.x * head, y: end.y - unit.y * head };
  draw("line", { class: `wire ${kind}`, x1: lineStart.x.toFixed(1), y1: lineStart.y.toFixed(1), x2: lineEnd.x.toFixed(1), y2: lineEnd.y.toFixed(1) });
  arrow(end, unit);
  if (bothWays) arrow(start, { x: -unit.x, y: -unit.y });
}

// Two ways to find where a line meets a card.
//
// nearestPoint: the point of box `a` that is nearest to the point `p`. When `p` is right under
// a wide card, the answer is the spot on the card's lower edge straight above `p`, so the line
// to it is upright. The point keeps clear of the corners.
function nearestPoint(a, p) {
  const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
  const halfWidth = Math.max(a.w / 2 - 10, 0);
  return { x: clamp(p.x, a.x - halfWidth, a.x + halfWidth), y: clamp(p.y, a.y - a.h / 2, a.y + a.h / 2) };
}
// edgePoint: the point on the edge of box `a` where the straight way from its middle to the
// middle of box `b` leaves it. Lines to cards in different directions leave at different spots.
function edgePoint(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (!dx && !dy) return { x: a.x, y: a.y };
  // How far along the way to `b` the edge is: the nearer of the side edge and the top or bottom edge.
  const share = Math.min(dx ? a.w / 2 / Math.abs(dx) : Infinity, dy ? a.h / 2 / Math.abs(dy) : Infinity, 1);
  return { x: a.x + dx * share, y: a.y + dy * share };
}

// ---- "Where it all runs": the laptop with what runs on it, and the few things outside it. ----
// `parts` are the parts of the data. `partLink(id)` makes the small button that chooses a part.
// `choosePart(id)` chooses it and brings the picture back into view.
function whereItRuns(where, parts, partLink, choosePart) {
  // The data's summary is three sentences. The first one is shown, the whole of it is one click away.
  // The address in it, 127.0.0.1, is said in words here. The whole summary keeps it.
  const [before, after] = where.summary.split(/(?<=\.)\s+(?=[A-Z])/)[0].split("127.0.0.1");
  const firstSentence = after === undefined ? before : [before, term("this-laptop", "its own address"), after];
  const kinds = [...new Set(where.pieces.map((piece) => piece.runs_as))];
  const piecesOf = (kind) => where.pieces.filter((piece) => piece.runs_as === kind);

  // A piece's name in the data may end with a second name in brackets: "Temporal development
  // server (container agent-ops-temporal)". The first is shown as the name, the second small under it.
  const pieceName = (name) => {
    const [, plain, inBrackets] = name.match(/^(.*?) \((.*)\)$/) ?? [null, name, null];
    return [el("strong", { text: plain }), inBrackets ? el("span", { class: "piece-also", text: inBrackets }) : null];
  };
  // A piece whose part is in the picture is a button that chooses that part: its facts say what the piece does.
  function pieceButton(piece) {
    const id = PIECE_PARTS.find(([words]) => words.test(piece.name))?.[1];
    if (!parts.some((part) => part.id === id)) return el("div", { class: "piece" }, pieceName(piece.name));
    const button = el("button", { type: "button", class: "piece" }, pieceName(piece.name));
    button.addEventListener("click", () => choosePart(id));
    return button;
  }
  // One kind of piece: its name, how many there are, and the pieces.
  // "Docker container" can be pressed for its one line, once terms.js has the word.
  const kindWord = (kind) => (KIND_NAMES[kind] ?? [kind]).map((words) => (words === "Docker container" && TERMS.container ? term("container", words) : words));
  const kindBlock = (kind) =>
    el(
      "div",
      { class: "runs-kind" },
      el("h4", { class: "runs-kind-name" }, icon(KIND_ICONS[kind] ?? "server"), el("span", {}, kindWord(kind)), el("span", { class: "runs-count", text: count(piecesOf(kind).length) })),
      el("ul", { class: "runs-pieces" }, piecesOf(kind).map((piece) => el("li", {}, pieceButton(piece)))),
    );
  const picture = el(
    "div",
    { class: "runs" },
    el("div", { class: "runs-laptop" }, el("h3", { class: "plate", text: "On the laptop" }), el("div", { class: "runs-kinds" }, kinds.filter((kind) => kind !== HOSTED).map(kindBlock))),
    kinds.includes(HOSTED) ? el("div", { class: "runs-outside" }, el("h3", { class: "plate", text: "Outside the laptop" }), kindBlock(HOSTED)) : null,
  );

  // The limit, in the data's own words: the known limit that says "one laptop".
  const limit = where.known_limits.find((one) => /one laptop/i.test(one));

  const table = el(
    "table",
    { class: "table stack" },
    el("thead", {}, el("tr", {}, ["Piece", "Runs as", "Started by", "Address"].map((name) => el("th", { scope: "col", text: name })))),
    el(
      "tbody",
      {},
      where.pieces.map((piece) =>
        el("tr", {}, el("th", { scope: "row", text: piece.name }), el("td", { "data-label": "Runs as", text: piece.runs_as }), el("td", { "data-label": "Started by", text: piece.started_by }), el("td", { "data-label": "Address", text: piece.address })),
      ),
    ),
  );
  const docs = [...new Set(where.sources.map((one) => one.file))].join(", ");

  // What every part would need in production, in one table. The same sentence is in each part's facts.
  const production = el(
    "table",
    { class: "table stack" },
    el("thead", {}, el("tr", {}, ["Part", "What it would need in production"].map((name) => el("th", { scope: "col", text: name })))),
    el("tbody", {}, parts.map((part) => el("tr", {}, el("th", { scope: "row" }, partLink(part.id)), el("td", { class: "plain", "data-label": "In production", text: part.in_production })))),
  );
  const productionList = disclosure(`What each of the ${count(parts.length)} parts would need in production`, el("div", { class: "scroll-x" }, production));
  productionList.id = "in-production";

  // The known limits. Each one leads to the part whose facts say more about it.
  const limitRow = (one) => {
    const to = LIMIT_PARTS.find(([words]) => words.test(one))?.[1];
    return el("li", {}, el("span", {}, withWords(one)), to && parts.some((part) => part.id === to) ? el("span", { class: "limit-part" }, "More in ", partLink(to)) : null);
  };
  const limitList = disclosure(`All ${count(where.known_limits.length)} known limits`, el("ul", { class: "limits" }, where.known_limits.map(limitRow)));
  limitList.id = "known-limits";
  const keysList = disclosure("Keys and settings: their names in the code, no values", el("p", { text: where.keys_and_settings }));
  keysList.id = "keys-and-settings";
  // A list that opens near the foot of the window shows its first lines only. The page then moves
  // just far enough to show the whole of it, or its top where it is longer than the window.
  for (const list of [productionList, limitList, keysList]) list.addEventListener("toggle", () => list.open && list.scrollIntoView({ block: list.offsetHeight > innerHeight ? "start" : "nearest", behavior: "instant" }));

  return el(
    "section",
    { class: "section", id: "where-it-runs" },
    el("header", { class: "section-head" }, el("span", { class: "plate", text: "02" }), el("h2", { text: "Where it all runs" }), el("p", {}, firstSentence)),
    picture,
    limit ? el("p", { class: "limit" }, el("strong", { text: "Limit" }), limit) : null,
    disclosure("How each piece is started, and its address", [el("p", { text: where.summary }), el("div", { class: "scroll-x" }, table)]),
    keysList,
    productionList,
    limitList,
    source({ file: FILE, note: `where_it_runs. I wrote it from the project's own docs: ${docs}.` }),
  );
}

draw().then(markReady, showProblem);
