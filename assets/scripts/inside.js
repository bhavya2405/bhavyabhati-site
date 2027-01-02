// The pop-up: open a part of the map and show what is inside it for this scene, up to this moment.
//
// Each part has its own view, built for what the part is for (see assets/scripts/views/).
// A view answers one question, and the answer comes first, as a picture. This file is only the
// frame around a view, a sheet that lies over the map:
//   the head     the part's icon and name in the hue of its world, and the question as the headline.
//                It stays in view while the rest scrolls. The name can be pressed: it shows the
//                one line that says what the part is (terms.js).
//   the walk     previous and next, to go through the parts without closing (also the keys [ and ],
//                or Alt with the left and right arrows), and small marks that show where this part
//                stands among the others. The marks carry no number: fresh readers took "part 4 of
//                11" for pages they had to go through (task 007)
//   one line     what the visitor is looking at. A word in it can be pressed for its one line.
//   the view     or an empty state, or a problem
//   the foot     "Show the saved files" (the record files behind the view, as they are in data/),
//                "How this part works" (the project's own description of the real parts, what
//                each would need in production, and where it all runs), and where the data came
//                from. The two controls stay in view at the bottom of the sheet until one is opened.
//
// A view can lead to the foot. A button inside a view with `data-opens="how"` (or "raw") opens
// that block and scrolls to it. With `data-at="heal-review"` it also marks that part's
// description. So "What if nobody answers?" beside a wait leads to the sentence that says it.
// A button with `data-walk="fake-api"` goes to another part's view, in the same pop-up: that is
// how "See every request" on the reviewer's card leads to the API's own view.
//
// The question and the one line are written per part, for the usual case. A view may give back
// its own `question` and `line` beside `picture`, `raw` and `source`, so the head stays true in
// every scene: the reviewer's part asks "Why was nobody asked?" where nobody was.
//
// There are two empty states, and they do not look alike:
//   "Nothing here yet"                the recording gets to this part later. It says what will show.
//   "Nothing here in this recording"  nothing ever reaches this part in this recording. It says why,
//                                     for example: this stop is one agent run, with no repair routine.
// The frame tells them apart by looking at the whole recording. A view that knows better gives
// back `empty: { title, words, never }` in place of a picture.
//
// Every view is built from the scene's real record files and shows only what had happened by
// `now`, the moment the visitor opened the part.
//
// Front-end ideas used here, in plain words:
// - <dialog> is the browser's own pop-up. `showModal()` opens it over the page, keeps the
//   keyboard inside it, closes it on the Escape key, and on close gives the keyboard back to
//   the button that opened it.
// - `element.animate(frames, options)` moves an element from one look to another over some
//   milliseconds. The sheet grows out of the pressed tile like this: measure where the tile is
//   and where the sheet is, start the sheet squeezed onto the tile, and let it go to its own
//   place. Closing plays the same thing backwards, then closes the dialog.
// - `import("./file.js")` asks the browser for a script file when it is needed, not when the
//   page loads. A view's file is loaded the first time its part is opened.
// - `position: sticky` with `bottom: 0` (in panel.css) keeps the foot's two controls at the
//   bottom edge of the sheet while the view scrolls under them.
// - A "regular expression" such as /\bTemporal\b/ finds a word in a text. It is used to find
//   the words of the project's own description that have a line in terms.js.
// - On a phone the pop-up is the whole screen, and the phone's back button closes it (back.js).

import { closeOnBack } from "./back.js";
import { dataUrl, el } from "./dom.js";
import { icon } from "./icons.js";
import { PARTS, realNameOf } from "./parts.js";
import { TERMS, term, withTerms } from "./terms.js";

// For each part: the file of its view in views/, the question the view answers, one line that
// says what is on screen, and the words of the two empty states:
//   soon   what will show here, while the recording has not reached the part yet
//   never  the sentence for a recording in which nothing ever reaches the part
//   so     for a part that is fed by the repair routine: what does not happen without it
//          ("no card is sent"). The frame puts the reason in front of it.
// And three things for the words of the frame:
//   word      the id in terms.js of the part's own name: the name in the head shows that line
//   realWord  the same for the real name beside it ("Temporal server and Temporal worker")
//   how       the parts of data/harness/system.json that "How this part works" describes. Left
//             out, it is the part itself. The reviewer is a person, so the data has no part
//             for it: the three parts named here are the code around the person.
// A word of `line` in [[double brackets]] can be pressed for its one line (terms.js).
const VIEWS = {
  "fake-docs-site": { file: "docs-page", word: "test-site", question: "What changed on the page?", line: "The docs page on my [[test-site|test site]], as a reader sees it. The changed line is marked.", soon: "The docs page will show here, with the changed line marked.", never: "This recording has no docs page." },
  agent: { file: "agent-run", word: "agent", realWord: "langgraph", how: ["agent", "fetch-page", "validate-spec", "submit-spec", "output-rules"], question: "What did the agent do, in order?", line: "One [[run]] of the AI agent, [[step]] by step. A wider step took longer.", soon: "The agent's steps will show here, run by run.", never: "The agent did not run in this recording.", so: "the agent is not called" },
  browser: { file: "browser", word: "browser", how: ["browser", "website-allowlist"], question: "What did the browser load?", line: "The page a real browser opened for the system, its address, and how long it took.", soon: "The page the browser loaded will show here.", never: "The browser loaded no page in this recording." },
  "run-log": { file: "cost", word: "run-log", question: "What did this cost?", line: "The run log keeps the exact numbers. Here they are as money, [[tokens]] and [[limits]].", soon: "The cost of each run will show here.", never: "Nothing was written to the run log in this recording." },
  langsmith: { file: "traces", word: "langsmith", question: "What did the model see and answer?", line: "Every step of a run, as the tracing tool kept it. Choose a step to read it.", soon: "What the model saw and answered will show here.", never: "This recording has no trace. A trace is made when the agent runs.", so: "there is no agent run to trace" },
  grafana: { file: "telemetry", word: "grafana", realWord: "opentelemetry", question: "Where did the time go?", line: "Every timed piece (a [[span]]) of each [[run]], on one time line. A longer bar took longer.", soon: "The timings of each run will show here.", never: "This recording has no timings. They are made when the agent runs.", so: "there is no agent run to time" },
  "temporal-server": {
    file: "workflow", word: "temporal", realWord: "worker", how: ["heal-loop", "temporal-server", "temporal-worker", "heal-detect", "heal-diagnose", "heal-repair", "heal-decide", "heal-review"],
    question: "What steps ran, and did it wait for a person?", line: "One [[loop]] of the repair routine: one bar per step, from the moment it was started.", soon: "The steps of the repair routine will show here.", never: "The repair routine did not run in this recording.", so: "there are no steps of it to show",
  },
  "fake-api": { file: "api-test", word: "test-site", how: ["fake-api", "heal-repair"], question: "Does the API accept the new spec?", line: "Code sent the API test requests: some built from the new [[spec|API spec]], some from the old one.", soon: "The test requests and the API's answers will show here.", never: "The API was not tested in this recording. It is tested once the agent has written a new spec.", so: "the API is not tested" },
  reviewer: { file: "decision", word: "reviewer", how: ["heal-review", "temporal-server", "heal-decide", "heal-diagnose", "lessons"], question: "Why did it stop and ask a person?", line: "This site drew the evidence. The reviewer got an [[alert-card|alert card]] with a command that shows it.", soon: "The request for a person will show here, with its evidence.", never: "Nobody was asked in this recording.", so: "no request is sent to a person" },
  "alert-catcher": { file: "alert", word: "alert-catcher", how: ["alert-catcher", "discord-cards", "heal-review"], question: "What did the team see?", line: "The cards the system sent to a stand-in for a team's chat channel on my laptop, as they arrived.", soon: "The cards sent to the team will show here.", never: "No card was sent in this recording.", so: "no card is sent to the team" },
  "versions-rollback": { file: "versions", word: "published-spec", how: ["versions-rollback", "heal-diagnose", "notes-tips"], question: "What is published now?", line: "The versions of the [[spec|API spec]], and which one is live.", soon: "The versions of the spec will show here.", never: "No version was published in this recording.", so: "no version is published" },
};

// Words of the project's own descriptions that have a line in terms.js. In "How this part
// works" the first one of each is made a word that can be pressed. The description itself is
// not changed: it stays word for word as data/harness/system.json has it.
const KNOWN_WORDS = [
  [/\bheal loop\b|\bHeal step\b/i, "repair-routine"],
  [/\bTemporal\b/, "temporal"],
  [/\bLangGraph\b/, "langgraph"],
  [/\bGrafana\b/, "grafana"],
  [/\bOpenTelemetry\b/, "opentelemetry"],
  [/\bLangSmith\b/, "langsmith"],
  [/\bcontainer\b/, "container"],
  [/\bworker\b/, "worker"],
  [/\brun log\b/, "run-log"],
  [/\bdrift check\b/, "drift"],
  [/\bdiagnosis\b/, "diagnosis"],
  [/\brepair check\b/, "api-test"],
  [/\blessons?\b/i, "lesson"],
  [/\bchange note\b/, "notes"],
  [/\bunsent card\b/, "unsent-card"],
  [/\bstand-in for Discord\b/, "alert-catcher"],
  [/\bnotes writer\b/, "notes-writer"],
  [/\btips\b/, "tips"],
  [/\breminder\b/, "reminder"],
  [/\bfingerprint\b/, "fingerprint"],
  [/\bsecurity event\b/, "security-event"],
  [/\boutput rules\b/, "output-rules"],
  [/\bRules in code\b/, "rules"],
  [/\bstronger model\b/, "stronger-model"],
  [/\bschedules?\b/, "schedule"],
  [/\btarget\b/, "target"],
  [/\bapproved servers\b/, "approved-servers"],
  [/\bred card\b/, "card-color"],
  [/\b127\.0\.0\.1\b/, "this-computer"],
];

// Plain names for the parts of "How this part works" that the project calls by a code word. The
// project's own name stays small beside each.
const HOW_NAMES = {
  "heal-loop": "The repair routine",
  "heal-detect": "Step 1: did the page change?",
  "heal-diagnose": "Step 2: what changed?",
  "heal-repair": "Step 3: write it again, then test the API",
  "heal-decide": "Step 4: the rules decide",
  "heal-review": "Step 5: a person answers",
  lessons: "What code learns from a person's answer",
};

// Names inside the saved files that have a line in terms.js: [the name in the file, the word's id].
// The ones a file holds stand above it, each a word that can be pressed.
const FILE_WORDS = [
  ["loop", "loop"],
  ["target", "target"],
  ["selector", "selector"],
  ["llm_call", "model-call"],
  ["input_tokens", "tokens"],
  ["reminders", "reminder"],
  ["drift_check", "drift"],
  ["diagnosis", "diagnosis"],
  ["security_events", "security-event"],
  ["allowed_origins", "allowed-list"],
  ["api_origins", "approved-servers"],
];

// A text of the data as pieces: plain text, and a button for the first known word of each
// kind. `used` remembers which words already have a button, so a word is marked once in a block.
function withKnownWords(text, used) {
  let pieces = [String(text)];
  for (const [pattern, id] of KNOWN_WORDS) {
    if (used.has(id) || !TERMS[id]) continue; // a word terms.js does not have yet stays plain text
    pieces = pieces.flatMap((piece) => {
      if (typeof piece !== "string" || used.has(id)) return [piece];
      const found = piece.match(pattern);
      if (!found) return [piece];
      used.add(id);
      return [piece.slice(0, found.index), term(id, found[0]), piece.slice(found.index + found[0].length)];
    });
  }
  return pieces;
}

// The motion, as docs/DESIGN.md sets it. With "reduce motion" on, nothing moves.
const OPEN_MS = 280;
const STEP_MS = 160;
const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";
const still = window.matchMedia("(prefers-reduced-motion: reduce)");

let dialog; // the one <dialog> of the page, made when a part is first opened
let shown = null; // what the pop-up shows now: { partId, options }
let openedAt = null; // the part whose tile opened the pop-up
let flight = null; // the opening or closing motion, while it plays
let turn = 0; // goes up with every part shown, so a view that loads late is not drawn into the wrong part
let left = null; // on a phone: tells back.js that the pop-up has closed

// Open the pop-up for one part. `recording` is the loaded recording, `now` the recording's clock,
// `answered` whether the visitor has chosen an ending yet.
// It gives the dialog back at once. The view is drawn into it as soon as its file has loaded.
export function openInside(partId, { system, recording, now, answered }) {
  return show(partId, { system, recording, now, answered }, 0);
}

// The tile of a part on the map, if the map is on the page.
const tileOf = (partId) => document.querySelector(`.part[data-part="${partId}"]`);

// Draw one part into the pop-up. `by` is -1 or 1 when the visitor walked here with Previous or Next.
function show(partId, options, by) {
  const { system, recording, now, answered } = options;
  const index = PARTS.findIndex((one) => one.id === partId);
  const part = PARTS[index];
  const about = VIEWS[partId];
  const things = (recording.inside[partId] ?? []).filter((thing) => thing.t <= now);
  const ended = now >= recording.info.seconds;
  const mine = ++turn;
  shown = { partId, options };
  if (!dialog) dialog = makeDialog();

  // The head: icon, plain name, real name, the walk, and the question.
  // The question and the line start as the part's usual ones. The view may change them below.
  const realName = realNameOf(part, system);
  const title = el("h2", { id: "inside-title", text: about.question });
  const line = el("p", { class: "inside-line" }, withTerms(about.line));
  const close = el("button", { type: "button", class: "inside-close", "aria-label": "Close" }, el("span", { class: "inside-close-word", "aria-hidden": "true", text: "Close" }), icon("x"));
  close.addEventListener("click", shut);
  const head = el(
    "header",
    { class: "inside-head" },
    el("span", { class: "inside-badge", "aria-hidden": "true" }, icon(part.icon)),
    // The part's name and its real name. Each can be pressed where terms.js has a line for it.
    el(
      "p",
      { class: "inside-part" },
      el("span", { class: "inside-name" }, TERMS[about.word] ? term(about.word, part.label) : part.label),
      realName ? el("span", { class: "inside-real" }, TERMS[about.realWord] ? term(about.realWord, realName) : realName) : null,
    ),
    el("div", { class: "inside-walk", role: "group", "aria-label": "Walk through the parts" }, stepButton(index, -1), placeOf(index), stepButton(index, 1), close),
    title,
  );

  // The body: one line, the view, the foot. A short "loading" line shows only if the view's file is slow.
  const viewPlace = el("div", { class: `view v-${about.file}`, "data-view": partId });
  const wait = el("p", { class: "inside-wait", role: "status", hidden: true }, icon("loader"), "Loading this view.");
  const waiting = setTimeout(() => (wait.hidden = false), 200);
  const foot = el("footer", { class: "inside-foot" });
  const content = el("div", { class: "inside-content" }, head, el("div", { class: "inside-body" }, line, wait, viewPlace, foot));
  // A view can lead to the foot: a button in it with data-opens="how" opens "How this part works".
  viewPlace.addEventListener("click", (event) => {
    const lead = event.target.closest("[data-opens]");
    if (lead) openDrawer(foot, lead.dataset.opens, lead.dataset.at);
    // And to another part's view: a button in it with data-walk="fake-api".
    const other = event.target.closest("[data-walk]");
    if (other) show(other.dataset.walk, options, PARTS.findIndex((one) => one.id === other.dataset.walk) < index ? -1 : 1);
  });

  // Which control had the keyboard, so it can have it again after the content is swapped.
  const stepHeld = dialog.contains(document.activeElement) ? document.activeElement.dataset.step : null;
  dialog.replaceChildren(content);
  dialog.dataset.part = partId;
  dialog.dataset.world = part.zone;
  dialog.dataset.files = "";
  delete dialog.dataset.drawn;
  delete dialog.dataset.closing;

  // The tile of the open part carries a mark while the pop-up is open (tiles.css draws it).
  for (const tile of document.querySelectorAll(".part[data-open]")) tile.removeAttribute("data-open");
  tileOf(partId)?.setAttribute("data-open", "true");

  if (!dialog.open) {
    openedAt = partId;
    dialog.showModal();
    left = closeOnBack(() => dialog.close()); // on a phone the back button closes it, at once
    dialog.focus(); // the keyboard starts on the sheet itself: Tab goes to its first control, the arrows scroll it
    fly(tileOf(partId), true);
  } else {
    // Walking: the sheet stays, the content slides in from the side the visitor is going to.
    flight?.cancel();
    (dialog.querySelector(`[data-step="${stepHeld}"]`) ?? dialog).focus();
    if (!still.matches) content.animate([{ opacity: 0, transform: `translateX(${by * 16}px)` }, { opacity: 1, transform: "none" }], { duration: STEP_MS, easing: EASE });
  }
  dialog.scrollTop = 0;

  // Load the view's file and draw the view. Each view exports one function named `view`.
  import(`./views/${about.file}.js`)
    .then((file) => file.view({ things, recording, now, ended }))
    .then((drawn) => {
      if (mine !== turn) return; // another part was opened in the meantime
      // The view's own question and line, where the usual ones would not be true in this scene.
      if (drawn?.question) title.textContent = drawn.question;
      if (drawn?.line) line.replaceChildren(...withTerms(drawn.line));
      if (drawn?.picture) viewPlace.append(drawn.picture);
      else viewPlace.replaceWith(nothingHere(part, about, recording, drawn?.empty));
      drawFoot(foot, {
        records: drawn?.raw ?? [],
        realParts: (about.how ?? part.realParts ?? [part.id]).map((id) => system.parts.find((one) => one.id === id)).filter(Boolean),
        whereItRuns: system.where_it_runs?.summary,
        // A view's source is a sentence, or a list of pieces where it holds a link.
        source: drawn?.picture ? [drawn.source ? [drawn.source, " "] : "", ...sourceOf(recording)] : null,
        sourceFile: answered ? recording.folder : null,
      });
      dialog.dataset.files = (drawn?.raw ?? []).map((one) => one.file).join(" ");
      dialog.scrollTop = 0; // a view starts at its top, whatever it put the keyboard on while it was drawn
    })
    .catch((error) => {
      console.error(error);
      if (mine !== turn) return;
      viewPlace.replaceWith(
        el("div", { class: "inside-problem", role: "alert" }, icon("triangle-alert"), el("p", {}, el("strong", { text: "This view could not be drawn. " }), error.message)),
      );
    })
    .finally(() => {
      clearTimeout(waiting);
      wait.remove();
      if (mine === turn) dialog.dataset.drawn = "true"; // the tests and the screenshot script wait for this
    });
  return dialog;
}

// Make the dialog, once. Its content is swapped every time a part is shown.
function makeDialog() {
  // tabindex -1 lets the script put the keyboard on the sheet itself.
  const sheet = document.body.appendChild(el("dialog", { class: "inside", "aria-labelledby": "inside-title", tabindex: "-1" }));

  // A press on the dark area around the sheet closes it. That press lands on the dialog itself,
  // and so does a press on the sheet's own scroll bar, so the place of the press is checked too.
  const isOutside = (event) => {
    const box = sheet.getBoundingClientRect();
    return event.target === sheet && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
  };
  let pressedOutside = false;
  sheet.addEventListener("pointerdown", (event) => (pressedOutside = isOutside(event)));
  sheet.addEventListener("click", (event) => {
    if (pressedOutside && isOutside(event)) shut();
  });

  // The wheel over the dark area does not scroll the page behind.
  sheet.addEventListener("wheel", (event) => isOutside(event) && event.preventDefault(), { passive: false });

  // The Escape key asks the dialog to close ("cancel"). It closes the same way as the button.
  sheet.addEventListener("cancel", (event) => {
    event.preventDefault();
    shut();
  });

  // Walk with the keys [ and ], or Alt with an arrow. The plain arrows are left to the views.
  sheet.addEventListener("keydown", (event) => {
    if (event.metaKey || event.target.closest("input, textarea, select")) return;
    const arrows = event.altKey && !event.ctrlKey;
    const by = event.key === "[" || (arrows && event.key === "ArrowLeft") ? -1 : event.key === "]" || (arrows && event.key === "ArrowRight") ? 1 : 0;
    if (!by) return;
    event.preventDefault();
    step(by);
  });

  // When it has closed: end the motion, take the mark off the tile, and if the visitor walked
  // to another part, put the keyboard on that part's tile (the browser puts it on the first one).
  sheet.addEventListener("close", () => {
    left?.();
    left = null;
    flight?.cancel();
    flight = null;
    delete sheet.dataset.closing;
    for (const tile of document.querySelectorAll(".part[data-open]")) tile.removeAttribute("data-open");
    if (shown && shown.partId !== openedAt) tileOf(shown.partId)?.querySelector("button")?.focus();
  });
  return sheet;
}

// Close the pop-up: the sheet goes back into its tile first, where there is a tile and motion is allowed.
function shut() {
  if (dialog.dataset.closing) return;
  const going = fly(tileOf(dialog.dataset.part), false);
  if (!going) return dialog.close();
  dialog.dataset.closing = "true"; // panel.css fades the dark area out while this is set
  going.finished.then(
    () => dialog.close(),
    () => {}, // the motion was stopped because a part was opened again: stay open
  );
}

// The motion between a tile and the sheet. `opening` true grows the sheet out of the tile,
// false sends it back. It gives back the motion, or null when nothing moves.
function fly(tile, opening) {
  flight?.cancel();
  flight = null;
  if (!tile || still.matches) return null;
  const from = tile.getBoundingClientRect();
  const to = dialog.getBoundingClientRect();
  if (!from.width || !to.width) return null; // the tile is hidden
  // The sheet, squeezed onto the tile: moved to the tile's corner and scaled to the tile's size.
  // panel.css sets the sheet's transform-origin to its top left corner, so the sums stay simple.
  const onTile = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
  // The sheet is an empty outlined box while it is small: its content would look squashed
  // then, so the content is clear near the tile and shows as the sheet gets to its place.
  // Going back, the box itself fades at the very end, so the tile shows again.
  const content = dialog.firstElementChild;
  if (opening) {
    content.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: OPEN_MS });
    flight = dialog.animate([{ transform: onTile, opacity: 0.85 }, { transform: "none", opacity: 1 }], { duration: OPEN_MS, easing: EASE });
  } else {
    content.animate([{ opacity: 1 }, { opacity: 0, offset: 0.3 }, { opacity: 0 }], { duration: OPEN_MS, fill: "forwards" });
    // `fill: "forwards"` keeps the last frame until the dialog has closed. An `easing` inside a frame shapes the way to the next frame.
    flight = dialog.animate([{ transform: "none", opacity: 1, easing: EASE }, { transform: onTile, opacity: 1, offset: 0.75 }, { transform: onTile, opacity: 0 }], { duration: OPEN_MS, fill: "forwards" });
  }
  return flight;
}

// Go to the part before or after the one shown, in the order of PARTS, round and round.
function step(by) {
  const index = PARTS.findIndex((one) => one.id === shown.partId);
  show(PARTS[(index + by + PARTS.length) % PARTS.length].id, shown.options, by);
}

// The Previous or the Next button. It says where it goes.
function stepButton(index, by) {
  const to = PARTS[(index + by + PARTS.length) % PARTS.length];
  const word = by < 0 ? "Previous" : "Next";
  const button = el(
    "button",
    { type: "button", class: "inside-step", "data-step": word.toLowerCase(), "aria-label": `${word} part: ${to.label}`, title: `${word}: ${to.label} (key ${by < 0 ? "[" : "]"})` },
    icon(by < 0 ? "chevron-left" : "chevron-right"),
  );
  button.addEventListener("click", () => step(by));
  return button;
}

// Where this part stands: one small mark per part, in the hue of its world, the open one filled.
function placeOf(index) {
  const pips = PARTS.map((one, at) =>
    el("span", { class: "inside-pip", "data-world": one.zone, "data-here": at === index ? "true" : null, "data-first": at > 0 && one.zone !== PARTS[at - 1].zone ? "true" : null }),
  );
  // The words under the marks say what the two arrows go to. On a phone only "parts" is drawn (panel.css).
  return el(
    "p",
    { class: "inside-place", title: `${PARTS[index].label}, one of the ${PARTS.length} tiles of the whole system` },
    el("span", { class: "inside-pips", "aria-hidden": "true" }, pips),
    el("span", { class: "inside-count" }, el("span", { class: "inside-count-word", text: "the other " }), "parts"),
  );
}

// The empty state of a part. There are two, and they are drawn differently (panel.css):
// - "yet": something reaches this part later in the recording. A dashed outline, and what will show.
// - "never": nothing reaches this part in the whole recording. A solid outline, the icon struck
//   through, and the reason.
// `own` is the view's own empty state, where the view knows better than the frame.
function nothingHere(part, about, recording, own) {
  const comes = (recording.inside[part.id] ?? []).length > 0;
  const never = own ? Boolean(own.never) : !comes;
  const title = own?.title ?? (never ? "Nothing here in this recording" : "Nothing here yet");
  const words = own?.words ?? (never ? whyNever(about, recording) : `The recording has not reached this part at this moment. ${about.soon}`);
  return el(
    "div",
    { class: "inside-empty", "data-empty": never ? "never" : "yet" },
    el("span", { class: "inside-empty-mark", "aria-hidden": "true" }, icon(part.icon)),
    el("p", { class: "inside-empty-title", text: title }),
    el("p", { class: "inside-empty-words", text: words }),
  );
}

// Why nothing ever reaches a part in this recording. Three cases can be told from the records:
// 1. The recording has no loop of the repair routine at all: it is one run of the agent. Then
//    no routine step, no API test, no request, no card and no version can come.
// 2. Every loop found the docs page unchanged, so the routine stopped right after its check.
// 3. Anything else: the part's own plain sentence.
function whyNever(about, recording) {
  const loops = recording.loops ?? [];
  if (about.so && !loops.length) {
    // A run cut out of a longer recording (the stop "looking inside") says so, and says what is left out.
    const what = recording.cutFrom
      ? `This stop plays only run ${recording.cutFrom.run} of a longer recording, the one named "${plainScene(recording.cutFrom.scene)}". The rest of that recording, the repair routine around this run, is not part of this stop`
      : "This recording is one run of the agent on its own. The repair routine did not run";
    return about.file === "workflow" ? `${what}.` : `${what}, so ${about.so}.`;
  }
  if (about.so && about.file !== "workflow" && loops.length && loops.every((loop) => loop.data.outcome === "unchanged")) {
    return `The repair routine found the docs page unchanged every time it looked, so ${about.so}.`;
  }
  return about.never;
}

// A recording is named by what it shows, "breaking change", not by its folder: the folder is named
// by the ending ("approved"), and fresh readers took that for a verdict on the data (task 007).
const plainScene = (scene) => String(scene).replaceAll("-", " ");

// Where the data of a view came from, as pieces of one sentence: the recording (a word that can
// be pressed), what it shows, and the day and time it was made. The folder's own name shows when
// the pointer rests on the line, once the visitor has answered: before that it would name the ending.
function sourceOf(recording) {
  const made = new Date(recording.info.recorded_at);
  const day = made.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const when = `made on ${day} at ${made.toISOString().slice(11, 16)} UTC`;
  const from = recording.cutFrom;
  if (from) return [`Read from run ${from.run} of the `, term("recording"), ` "${plainScene(from.scene)}", ${when}.`];
  return ["Read from the ", term("recording"), ` "${plainScene(recording.info.scene)}", ${when}.`];
}

// The foot: two quiet controls side by side, each opening its content under them, then the source line.
function drawFoot(foot, { records, realParts, whereItRuns, source, sourceFile }) {
  if (records.length) foot.append(...drawer(foot, "raw", "braces", "Show the saved files", "for engineers", () => records.flatMap(rawRecord)));
  // The project's own description of the real part or parts: what each does, and what it
  // would need in production. Then one line on where all of it runs.
  if (realParts.length) {
    foot.append(
      ...drawer(foot, "how", "info", "How this part works", "and what is not production", () => {
        const used = new Set();
        return [
          ...realParts.flatMap((real) => [
            el(
              "p",
              { "data-about": real.id },
              el("strong", {}, HOW_NAMES[real.id] ? HOW_NAMES[real.id] : withKnownWords(`${real.name}. `, used)),
              HOW_NAMES[real.id] ? [el("code", { class: "code-name", text: real.name }), " "] : null,
              withKnownWords(real.what_it_does, used),
            ),
            real.in_production ? el("p", { class: "inside-how-more" }, el("span", { class: "inside-how-label", text: "In production " }), withKnownWords(real.in_production, used)) : null,
          ]),
          whereItRuns ? el("p", { class: "inside-how-where" }, el("strong", { text: "Where it runs. " }), withKnownWords(whereItRuns, used)) : null,
        ].filter(Boolean);
      }),
    );
  }
  if (source) foot.append(el("p", { class: "inside-source", title: sourceFile ? `data/${sourceFile}` : null }, source));
}

// One control of the foot and the block it opens. The block is built when it is first opened,
// so a long trace does not slow the pop-up. `hint` is a few quiet words after the label.
// While a block is open the foot carries data-open, and no longer stays at the bottom edge.
function drawer(foot, name, iconName, label, hint, build) {
  const block = el("div", { class: `inside-drawer inside-${name}`, id: `inside-${name}`, hidden: true });
  const button = el(
    "button",
    { type: "button", class: "inside-toggle", "aria-expanded": "false", "aria-controls": block.id },
    icon(iconName),
    // The label and its hint are one piece: on a narrow screen the hint goes under the label.
    el("span", { class: "inside-toggle-words" }, el("span", { text: label }), hint ? el("span", { class: "inside-toggle-hint", text: hint }) : null),
    icon("chevron-down", "inside-chevron"),
  );
  button.addEventListener("click", () => {
    const opens = block.hidden;
    if (opens && !block.hasChildNodes()) block.append(...build());
    block.hidden = !opens;
    button.setAttribute("aria-expanded", String(opens));
    foot.toggleAttribute("data-open", Boolean(foot.querySelector(".inside-drawer:not([hidden])")));
    if (opens) bringIntoView(button, block);
  });
  return [button, block];
}

// Open one block of the foot from inside a view ("how" or "raw"), and put the keyboard on its
// control. `at` names one part of "How this part works": its description is marked and scrolled to.
function openDrawer(foot, name, at) {
  const button = foot.querySelector(`.inside-toggle[aria-controls="inside-${name}"]`);
  if (!button) return;
  if (button.getAttribute("aria-expanded") !== "true") button.click();
  button.focus({ preventScroll: true });
  const block = foot.querySelector(`#inside-${name}`);
  for (const one of block.querySelectorAll("[data-lit]")) one.removeAttribute("data-lit");
  const about = at ? block.querySelector(`[data-about="${at}"]`) : null;
  about?.setAttribute("data-lit", "true");
  (about ?? button).scrollIntoView({ block: about ? "center" : "start", behavior: still.matches ? "auto" : "smooth" });
}

// Scroll the sheet just enough to show a block that opened below the fold, and never so far
// that its control goes under the head.
function bringIntoView(button, block) {
  const sheet = dialog.getBoundingClientRect();
  const head = dialog.querySelector(".inside-head").getBoundingClientRect();
  const hidden = block.getBoundingClientRect().bottom + 16 - sheet.bottom;
  const room = button.getBoundingClientRect().top - head.bottom - 12;
  if (hidden > 0 && room > 0) dialog.scrollBy({ top: Math.min(hidden, room), behavior: still.matches ? "auto" : "smooth" });
}

// The words of a saved file that can be pressed, in one line above it. In a run's list of limits
// the name "steps" counts model calls only, and the line says so.
function fileWords(text) {
  const words = FILE_WORDS.filter(([name]) => text.includes(`"${name}"`)).flatMap(([name, id], index) => [index ? ", " : "", term(id, name)]);
  const steps = text.includes('"limit": "steps"') ? ['. Under "limits", "steps" counts ', term("model-call", "model calls"), " only"] : [];
  return words.length || steps.length ? el("p", { class: "raw-words" }, words.length ? "What a name in it means: " : "", words, steps, ".") : null;
}

// One record file behind the view, as formatted JSON, with a link to the file.
function rawRecord(one) {
  const text = JSON.stringify(one.value, null, 2);
  return [
    el(
      "p",
      { class: "raw-name" },
      el("a", { href: dataUrl(one.file), text: one.file.split("/").slice(-2).join("/") }),
      one.whole ? null : el("span", { class: "quiet", text: " so far. The whole file shows once this has finished." }),
    ),
    fileWords(text),
    el("pre", { class: "code raw", tabindex: "0", "data-file": one.file, "data-whole": String(one.whole), text }),
  ].filter(Boolean);
}
