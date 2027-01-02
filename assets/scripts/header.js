// The frame of the site: the header and the footer, the same on every page (task 010 made
// the header, task 012 the footer). The header took the place of the Menu button and of the
// row of links that each page had. The footer took the place of the large link cards that
// ended most pages.
//
// The header:
//   left     the letters BRB, for Bhavya Raj Bhati (task 013). They lead to the home page, and a
//            screen reader reads "Bhavya Raj Bhati, home"
//   middle   the two project names
//   right    LinkedIn and GitHub. They open in a new tab
//
// It stays at the top while the page scrolls (header.css).
//
// Pointing at a project name, reaching it with the keyboard, or pressing it opens a panel
// under the header: one main column with the project's big pages, and smaller columns to its
// right, grouped by part. Every entry lands on the thing it names: a page, or the project's
// page with that box or part already open. Escape closes the panel. On a phone the header is
// the letters BRB and one "Menu" button, which opens both projects' lists in one sheet.
// That sheet fills the screen under the header (task 014d): the button then says "Close",
// the page behind it does not scroll, and the phone's back button closes the sheet and stays
// on the page.
//
// The footer is the end of every page: a darker band with a line on top, as wide as the
// window. Its content stands in the page's own column (`alignFooter`): short columns of
// links (each project's pages, the site's own pages, LinkedIn and GitHub) and one line about
// where this site is. This script adds it at the end of <body>. Its links are the same
// entries as the header's main columns, so a page is named once.
//
// A page gets both with three lines. The plain links inside are what a visitor sees
// when JavaScript is off. This script puts the full header in their place:
//   in its head      <link rel="stylesheet" href="(up)/assets/styles/header.css">
//   first in body    <header class="site-header" data-header> ...plain links... </header>
//   before </body>   <script type="module" src="(up)/assets/scripts/header.js"></script>
//
// The entries are written once, here, in PROJECTS. To add a page to a panel, add one line.
//
// Front-end ideas used here, in plain words:
// - `import.meta.url` is the address of this very file. Every entry's address is worked out
//   from it, so the links are right whatever folder the page is in.
// - `aria-expanded` on a button tells a screen reader (and the stylesheet) whether its panel
//   is open. `aria-current="page"` marks the entry of the page the visitor is on.
// - "pointerenter" and "pointerleave" tell that a mouse has come onto an element or left it.
//   A finger on a touch screen sends them too, so the script asks which one it was.
// - "focusout" tells that the keyboard has left an element. `relatedTarget` is where it went.
// - `element.style.setProperty("--name", value)` sets a custom property on one element. The
//   stylesheet reads it with var(--name). So the script measures, and the stylesheet lays out.

import { closeOnBack } from "./back.js";
import { el, whenResized } from "./dom.js";
import { icon } from "./icons.js";
import { PATH, addressOf } from "./scenarios.js";

// The top folder of the site. This file is in assets/scripts/, so that is two folders up.
const ROOT = new URL("../../", import.meta.url);
const HARNESS = "projects/agent-ops-harness/";
const SPEC_RL = "projects/spec-rl/";

// The two panels. `to` is an address from the top folder of the site.
//   main    the project's big pages: a name and one line each
//   groups  the smaller columns. An entry names a box of the chain or a part of the system.
//           A part has the name the data gives it, as on its card and in its pop-up (task 014).
//           `icon` is the part's own icon, the same one as on its small card in "The whole
//           system". A box has the icon of the part it stands for. Who did a step is not
//           said here: that symbol is read from a recording, and the header plays none
//   more    a few quiet links under the columns
const PROJECTS = [
  {
    name: "agent-ops-harness",
    home: HARNESS,
    main: [
      { name: "Overview", line: "Six numbers, and their limits.", to: HARNESS },
      { name: "Watch it run", line: "The base run, then five scenarios.", to: `${HARNESS}run/` },
      { name: "How it is built", line: "Every part, and where it runs.", to: `${HARNESS}system/` },
      { name: "What went wrong", line: "The problems I ran into, and what I changed.", to: `${HARNESS}edge-cases/` },
      { name: "Every failure caught", line: "Each break, each attack, each alert.", to: `${HARNESS}failures/` },
    ],
    groups: [
      // The base run and the five scenarios, each its own entry (task 014c). Their names are
      // read from scenarios.js, so a scenario is named once. Each opens "Watch it run" on it.
      { name: "Watch it run", entries: PATH.map((one) => ({ name: one.number ? `${one.number}. ${one.claim}` : one.claim, icon: one.number ? "circle-play" : "play", to: `${HARNESS}run/${addressOf(one)}` })) },
      {
        name: "The agent",
        entries: [
          { name: "The agent", icon: "bot", to: `${HARNESS}run/?part=agent` },
          { name: "Browser", icon: "app-window", to: `${HARNESS}run/?part=browser` },
          { name: "Escalation", icon: "arrow-up-right", to: `${HARNESS}run/?scenario=5&part=escalation` },
          { name: "Notes and tips", icon: "file-pen-line", to: `${HARNESS}run/?scenario=5&part=notes-tips` },
          { name: "Fake docs site", icon: "file-text", to: `${HARNESS}run/?part=fake-docs-site` },
          { name: "Fake API", icon: "plug", to: `${HARNESS}run/?scenario=2&part=fake-api` },
        ],
      },
      {
        name: "The heal loop",
        entries: [
          { name: "Detect", icon: "scan-search", to: `${HARNESS}run/?scenario=2&box=detect` },
          { name: "Agent writes", icon: "bot", to: `${HARNESS}run/?scenario=2&box=agent` },
          { name: "API test", icon: "wrench", to: `${HARNESS}run/?scenario=2&box=api` },
          { name: "Decide", icon: "scale", to: `${HARNESS}run/?scenario=2&box=decide` },
          { name: "Your review", icon: "user-check", to: `${HARNESS}run/?scenario=2&box=review` },
          { name: "Published", icon: "file-check", to: `${HARNESS}run/?scenario=1&box=published` },
          { name: "The heal loop", icon: "repeat", to: `${HARNESS}run/?scenario=2&part=heal-loop` },
        ],
      },
      {
        name: "Tracing",
        entries: [
          { name: "Run log", icon: "scroll-text", to: `${HARNESS}run/?part=run-log` },
          { name: "LangSmith", icon: "list-tree", to: `${HARNESS}run/?part=langsmith` },
          { name: "Grafana", icon: "chart-gantt", to: `${HARNESS}run/?part=grafana` },
          { name: "Temporal server", icon: "workflow", to: `${HARNESS}run/?scenario=3&part=temporal-server` },
          { name: "Alert catcher", icon: "bell", to: `${HARNESS}run/?scenario=2&part=alert-catcher` },
          { name: "All traces", icon: "list-tree", to: "projects/traces/" },
        ],
      },
      {
        name: "Guardrails",
        entries: [
          { name: "Code checks", icon: "upload", to: `${HARNESS}run/?scenario=4&box=checks` },
          { name: "Output rules", icon: "shield-check", to: `${HARNESS}run/?scenario=4&part=output-rules` },
          { name: "Under attack", icon: "shield", to: `${HARNESS}run/?scenario=4` },
          { name: "Attack pages", icon: "shield-check", to: `${HARNESS}failures/#attacks` },
          { name: "A failure, out loud", icon: "bell", to: `${HARNESS}run/?scenario=3` },
          { name: "The limits", icon: "ruler", to: `${HARNESS}#numbers` },
        ],
      },
    ],
    more: [
      { name: "Words used here", to: "projects/words/" },
      { name: "Both projects, side by side", to: "projects/" },
    ],
  },
  {
    name: "spec-rl",
    home: SPEC_RL,
    main: [
      { name: "Overview", line: "The score, what I tried, the limits.", to: SPEC_RL },
      { name: "Watch one page", line: "Pick one of the real docs pages.", to: `${SPEC_RL}run/` },
      { name: "The score", line: "What the notes changed, counted.", to: `${SPEC_RL}#score` },
      { name: "What I tried", line: "What worked, and what did not.", to: `${SPEC_RL}#tried` },
      { name: "The limits", line: "What these numbers do not show.", to: `${SPEC_RL}#limits` },
    ],
    groups: [
      {
        name: "The models",
        entries: [
          { name: "Local model writes", icon: "cpu", to: `${SPEC_RL}run/?box=write` },
          { name: "Sonnet writes tips", icon: "file-pen-line", to: `${SPEC_RL}run/?box=tips` },
          { name: "Every model's score", icon: "scale", to: `${SPEC_RL}data/#models` },
          { name: "Fresh runs", icon: "activity", to: `${SPEC_RL}data/#fresh` },
        ],
      },
      {
        name: "The pages",
        entries: [
          { name: "The pages", icon: "file-text", to: `${SPEC_RL}run/#pages` },
          { name: "The memory", icon: "database", to: `${SPEC_RL}run/?box=saved` },
          { name: "By vendor", icon: "table", to: `${SPEC_RL}data/#pages` },
        ],
      },
      {
        name: "The method",
        entries: [
          { name: "Code grades", icon: "list-checks", to: `${SPEC_RL}run/?box=grade` },
          { name: "The question", icon: "search", to: `${SPEC_RL}data/#question` },
          { name: "The score, measured", icon: "ruler", to: `${SPEC_RL}data/#notes` },
          { name: "What I tried", icon: "list-checks", to: `${SPEC_RL}data/#tried` },
        ],
      },
      {
        name: "The records",
        entries: [
          { name: "Everything I measured", icon: "database", to: `${SPEC_RL}data/` },
          { name: "Every table", icon: "table", to: `${SPEC_RL}data/#tables` },
          { name: "Traces", icon: "list-tree", to: "projects/traces/" },
          { name: "The limits", icon: "ruler", to: `${SPEC_RL}data/#limits` },
        ],
      },
    ],
    more: [
      { name: "Words used here", to: "projects/words/" },
      { name: "Both projects, side by side", to: "projects/" },
    ],
  },
];

const OUT = [
  { name: "LinkedIn", to: "https://www.linkedin.com/in/bhavya-r-5042ca/" },
  { name: "GitHub", to: "https://github.com/bhavya2405" },
];

// The footer's own column: the pages that belong to no project.
const SITE = [
  { name: "Home", to: "" },
  { name: "Both projects, side by side", to: "projects/" },
  { name: "Traces", to: "projects/traces/" },
  { name: "Words used here", to: "projects/words/" },
];
// A project's pages in the footer: its big pages. spec-rl's score, what I tried and limits
// are parts of its overview, so its column ends with the data page instead.
const FOOT = { "agent-ops-harness": (project) => project.main, "spec-rl": (project) => [...project.main.slice(0, 2), { name: "Everything I measured", to: `${SPEC_RL}data/` }] };
// Where this site is: what is done, and what is not reached yet.
const WHERE = [
  ["done", "the domain is live"],
  ["done", "the home page is up"],
  ["done", "two projects, as recordings to play"],
  ["none", "write-ups: not reached"],
];

// A page's address without what does not matter here: "index.html" at the end, and a missing
// last slash. So "/projects", "/projects/" and "/projects/index.html" are the same page.
const pageOf = (address) => address.pathname.replace(/index\.html$/, "").replace(/\/?$/, "/");
const isHere = (to) => {
  const address = new URL(to, ROOT);
  return pageOf(address) === pageOf(location) && !address.search && !address.hash;
};
const isInside = (home) => pageOf(location).startsWith(pageOf(new URL(home, ROOT)));
const link = (to, attributes, ...children) => el("a", { href: new URL(to, ROOT).href, "aria-current": isHere(to) ? "page" : null, ...attributes }, ...children);

// One panel: the main column, then the smaller columns, then the quiet links.
function drawPanel(project, id) {
  return el(
    "div",
    // How many smaller columns the panel has: the stylesheet lays them out (header.css).
    { class: "site-panel", id, "data-name": project.name, hidden: true, style: `--groups: ${project.groups.length}; --rows: ${Math.ceil(project.groups.length / 2)}` },
    el("ul", { class: "site-panel-main", "aria-label": `${project.name}: its pages` }, project.main.map((entry) => el("li", {}, link(entry.to, {}, el("strong", { text: entry.name }), el("span", { text: entry.line }))))),
    project.groups.map((group, index) =>
      el(
        "div",
        { class: "site-panel-group" },
        el("p", { id: `${id}-group-${index}`, text: group.name }),
        el("ul", { "aria-labelledby": `${id}-group-${index}` }, group.entries.map((entry) => el("li", {}, link(entry.to, {}, icon(entry.icon), el("span", { text: entry.name }))))),
      ),
    ),
    el("ul", { class: "site-panel-more" }, project.more.map((entry) => el("li", {}, link(entry.to, { text: entry.name })))),
  );
}

function drawHeader(header) {
  // The first two letters are spaced out and the last one is not, so the link ends where the
  // last B ends (header.css, .site-brand-spaced).
  const brand = link("", { class: "site-brand", "aria-label": "Bhavya Raj Bhati, home" }, el("span", { class: "site-brand-spaced", text: "BR" }), "B");
  const panels = [];

  // The two project names. Each is a button that opens its panel.
  const names = PROJECTS.map((project, index) => {
    const id = `site-panel-${index}`;
    const panel = drawPanel(project, id);
    const button = el("button", { type: "button", class: "site-project", "aria-expanded": "false", "aria-controls": id, "data-here": isInside(project.home) ? "true" : null }, el("span", { text: project.name }), icon("chevron-down"));
    panels.push({ button, panel });
    return button;
  });

  // On a phone: one button, and one sheet with both projects' lists.
  const menuButton = el("button", { type: "button", class: "site-menu-button", "aria-expanded": "false", "aria-controls": "site-menu" }, icon("list"), el("span", { text: "Menu" }));
  const out = el("ul", { class: "site-out" }, OUT.map((entry) => el("li", {}, el("a", { href: entry.to, target: "_blank", rel: "noopener noreferrer" }, entry.name, icon("arrow-up-right")))));
  // The phone's sheet ends with the two links that the wide header has on its right.
  const outAgain = el("ul", { class: "site-out site-out-again" }, OUT.map((entry) => el("li", {}, el("a", { href: entry.to, target: "_blank", rel: "noopener noreferrer" }, entry.name, icon("arrow-up-right")))));
  const shelf = el("div", { class: "site-panels" }, panels.map((one) => one.panel), outAgain);

  header.replaceChildren(brand, el("nav", { class: "site-projects", "aria-label": "Projects" }, names), out, menuButton, shelf);
  header.dataset.drawn = "true";

  // The phone's sheet and the phone's back button. While the sheet is open, the back button
  // closes it and stays on the page (back.js says how). `left` tells back.js that the sheet
  // has closed another way.
  let left = null;
  const menuWords = menuButton.querySelector("span");
  const showMenu = (isOpen, leaving = false) => {
    menuButton.replaceChildren(icon(isOpen ? "x" : "list"), menuWords);
    menuWords.textContent = isOpen ? "Close" : "Menu";
    // The page behind the sheet stands still while the sheet is open.
    document.documentElement.classList.toggle("site-menu-open", isOpen);
    if (isOpen) left = closeOnBack(() => show(null));
    // A press on an entry is on its way to another page: the history is left alone then,
    // because going back now would stop the browser on its way.
    else if (!leaving) left?.();
    if (!isOpen) left = null;
  };

  let open = null; // the panel that is open, or "menu" for the phone's sheet
  let pressed = false; // was the open panel opened, or kept open, by a press?
  let closing = null; // the timer that closes a panel a moment after the mouse has left
  const show = (which, leaving = false) => {
    clearTimeout(closing);
    const wasMenu = open === "menu";
    open = which;
    if (wasMenu !== (which === "menu")) showMenu(which === "menu", leaving);
    for (const one of panels) {
      const on = which === one || which === "menu";
      one.panel.hidden = !on;
      one.button.setAttribute("aria-expanded", String(which === one));
    }
    menuButton.setAttribute("aria-expanded", String(which === "menu"));
    shelf.dataset.open = which === "menu" ? "menu" : which ? "one" : "none";
    header.dataset.open = String(Boolean(which));
  };
  const closeSoon = () => {
    clearTimeout(closing);
    closing = setTimeout(() => show(null), 220);
  };

  for (const one of panels) {
    // A press opens the panel, and a second press closes it. A mouse that points at the name
    // has opened it already: the press that follows then keeps it open (`pressed` is false
    // until a press, so that first press does not close what pointing opened).
    one.button.addEventListener("click", () => {
      const close = open === one && pressed;
      show(close ? null : one);
      pressed = !close;
    });
    // So does a mouse that points at the name, and the keyboard that reaches it.
    one.button.addEventListener("pointerenter", (event) => event.pointerType === "mouse" && open !== one && ((pressed = false), show(one)));
    one.button.addEventListener("focus", () => one.button.matches(":focus-visible") && open !== one && ((pressed = false), show(one)));
    one.button.addEventListener("pointerleave", (event) => event.pointerType === "mouse" && closeSoon());
    one.panel.addEventListener("pointerenter", () => clearTimeout(closing));
    one.panel.addEventListener("pointerleave", (event) => event.pointerType === "mouse" && open !== "menu" && closeSoon());
  }
  // The keyboard goes from a project's name straight into its open panel, and from the
  // panel's last entry on to the next name. (The panels stand after the names in the page, so
  // without this Tab would pass both names before it reached a panel.)
  panels.forEach((one, index) => {
    const entries = () => [...one.panel.querySelectorAll("a")];
    one.button.addEventListener("keydown", (event) => {
      if (event.key !== "Tab" || event.shiftKey || open !== one) return;
      event.preventDefault();
      entries()[0]?.focus();
    });
    one.panel.addEventListener("keydown", (event) => {
      if (event.key !== "Tab" || open !== one) return;
      const all = entries();
      const leavesBack = event.shiftKey && document.activeElement === all[0];
      const leavesOn = !event.shiftKey && document.activeElement === all.at(-1);
      if (!leavesBack && !leavesOn) return;
      event.preventDefault();
      (leavesBack ? one.button : (panels[index + 1]?.button ?? out.querySelector("a"))).focus();
      if (leavesOn && !panels[index + 1]) show(null);
    });
  });
  menuButton.addEventListener("click", () => show(open === "menu" ? null : "menu"));
  // A press on an entry goes to its page. The panel closes first, so it is not still open
  // when the entry leads to a place on this same page.
  shelf.addEventListener("click", (event) => event.target.closest("a") && show(null, true));
  // A press anywhere outside the header closes the panel. So does the keyboard leaving it.
  document.addEventListener("pointerdown", (event) => open && !header.contains(event.target) && show(null));
  header.addEventListener("focusout", (event) => open && event.relatedTarget && !header.contains(event.relatedTarget) && show(null));
  // Escape closes it and puts the keyboard back on the name that opened it.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !open) return;
    const back = open === "menu" ? menuButton : open.button;
    show(null);
    back.focus();
  });
}

// The footer: short columns of links, then the one line about where this site is.
function drawFooter() {
  const column = (name, entries, out = false) =>
    el("nav", { class: "site-foot-column", "aria-label": `Footer: ${name}` }, el("p", { text: name }), el("ul", {}, entries.map((entry) => el("li", {}, out ? el("a", { href: entry.to, target: "_blank", rel: "noopener noreferrer" }, entry.name, icon("arrow-up-right")) : link(entry.to, { text: entry.name })))));
  return el(
    "footer",
    { class: "site-footer" },
    el("div", { class: "site-foot-columns" }, PROJECTS.map((project) => column(project.name, FOOT[project.name](project))), column("This site", SITE), column("Bhavya Raj Bhati", OUT, true)),
    el("p", { class: "site-foot-where" }, el("span", { class: "site-foot-where-name", text: "Where this site is" }), WHERE.map(([state, words]) => el("span", { class: "site-foot-mark", "data-state": state }, icon(state === "done" ? "check" : "circle-dashed"), words))),
  );
}

// The footer's band is as wide as the window. Its content lines up with the page's content:
// the same left edge and the same right edge as the column above it (the owner's fix after
// task 014). Pages have columns of different widths (the home page, a page of the kit, a
// reading page, the two pages that play), so this does not guess: it measures where the page's
// <main> keeps its content, and hands the two distances to the stylesheet as --foot-left and
// --foot-right (header.css uses them as the footer's side paddings). It measures again when
// the window or the page's column changes its width.
function alignFooter(footer) {
  const main = document.querySelector("main");
  if (!main) return;
  const align = () => {
    const [column, band, style] = [main.getBoundingClientRect(), footer.getBoundingClientRect(), getComputedStyle(main)];
    footer.style.setProperty("--foot-left", `${Math.max(0, column.left + parseFloat(style.paddingLeft) - band.left)}px`);
    footer.style.setProperty("--foot-right", `${Math.max(0, band.right - column.right + parseFloat(style.paddingRight))}px`);
  };
  align();
  whenResized(main, align);
  addEventListener("resize", align);
}

const header = document.querySelector("[data-header]");
if (header) {
  drawHeader(header);
  const footer = drawFooter();
  document.body.append(footer);
  alignFooter(footer);
}
