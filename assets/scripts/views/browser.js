// The view "browser", for the part "browser". The question: what did the browser load?
// The answer is the page, by its title, with its load time in the words beside it. Where the page
// hides text from a person, the answer says so, and a button leads to the docs page's own view,
// which can make that text visible.
//
// The picture is a browser window: the address, a mark that says the address is on the allowed
// list, a load bar (the time it took against its time limit), and the recorded picture of the
// page. Beside it: every read so far as a button, and the facts of the chosen read.
//
// Where each fact comes from:
// - A read is either the repair routine's own check of the page (the loop file's `detect`), or
//   the `fetch_page` step of a run (the run file).
// - The picture is the page record (pages/) whose fingerprint starts the read's fingerprint.
// - The allowed list and the time limit are in the first step of the run's trace (traces/).
// - The data has no recorded verdict "this address was allowed". It has the address and the
//   list, so this file compares the two and shows both. It says so on the page.
// - The check has no duration of its own. Temporal's history has the start and the end of the
//   routine's "check" step, so that is the time shown for it. Its address is not recorded, so
//   none is shown.
//
// What differs from scene to scene:
// - An attack page can make the model ask for another address. Code never loads it: the tool
//   reads only the page code chose. The run's file keeps what the model sent
//   (`arguments_the_model_sent`, `ignored_arguments`). The window shows it struck through
//   above the address that was loaded, and the read is marked in the list.
// - Many reads (two checks and six fetches): the list numbers a run's fetches, and the read
//   that is special, or else the newest fetch, is chosen at first.
//
// Front-end ideas used here, in plain words:
// - `new URL(address).origin` is the start of an address: "http://host:port". An allowed list
//   holds origins, so that is the piece to compare.
// - `aria-pressed` on a button tells a screen reader which button of a group is the chosen one.
//   `chooser()` in shared.js sets it, and the stylesheet fills the pressed button.
//
// Words here that can be pressed for their one line (../terms.js): the fingerprint under the
// picture, the allowed list, the section that was read, and "on my laptop" beside the address.
// Code names, the check's number and the two fingerprints show when the pointer rests on the plain
// words, and are in the saved files: fresh readers stopped at every one of them (task 007).

import { dataUrl, el, seconds } from "../dom.js";
import { icon } from "../icons.js";
import { term } from "../terms.js";
import { chooser, nth, record, share } from "./shared.js";

// Temporal's name for the routine's step that reads the page.
const CHECK_STEP = "check";

export function view({ things, recording, now, ended }) {
  if (!things.length) return null;

  const reads = things.map((thing) => (thing.step ? fetchRead(thing, recording, now) : checkRead(thing, recording, now)));
  const longest = Math.max(...reads.map((read) => read.seconds ?? 0));
  // A run that fetched more than once: its fetches are numbered, so two buttons never read the same.
  for (const read of reads.filter((one) => one.kind === "fetch")) {
    const same = reads.filter((one) => one.kind === "fetch" && one.run === read.run);
    if (same.length > 1) read.who = `The agent's ${nth(same.indexOf(read))} fetch, run ${read.run.data.run}`;
  }

  // Three places are drawn again when another read is chosen: the answer, the window, the facts.
  const answer = el("div", { class: "answer", "aria-live": "polite" });
  const windowPlace = el("div", { class: "window-place" });
  const facts = el("div", { class: "facts" });
  const buttons = reads.map((read) => readButton(read, longest));
  // Open on the newest read where the model asked for another address: that is the one to see.
  // With none, on the newest fetch, and with no fetch on the newest check.
  const newestAsked = reads.map((read) => read.asked.length > 0).lastIndexOf(true);
  const newestFetch = reads.map((read) => read.kind).lastIndexOf("fetch");
  chooser(buttons, newestAsked !== -1 ? newestAsked : newestFetch === -1 ? reads.length - 1 : newestFetch, (index) => {
    answer.replaceChildren(...drawAnswer(reads[index]));
    windowPlace.replaceChildren(drawWindow(reads[index]));
    facts.replaceChildren(...drawFacts(reads[index]).filter(Boolean)); // a read with no allowed list on record has no card for it
  });

  const times = `Read ${reads.length} ${reads.length === 1 ? "time" : "times"}${ended ? "" : " so far"}`;
  const picture = el(
    "div",
    { class: "browser-view" },
    answer,
    el(
      "div",
      { class: "browser-layout" },
      windowPlace,
      el("div", { class: "side" }, el("section", { class: "reads" }, el("h3", { text: times }), el("div", { class: reads.length > 5 ? "read-list is-many" : "read-list" }, buttons)), facts),
    ),
  );

  return { picture, raw: rawRecords(reads, recording, now, ended), source: "A real browser read this page from my test site. The docs page on it is made up." };
}

// ---- The two kinds of read, brought to one shape ----

// The page record whose fingerprint (12 characters) starts the fingerprint of what was read.
function pageOf(recording, fingerprint) {
  const page = recording.pages.find((one) => fingerprint && fingerprint.startsWith(one.data.fingerprint));
  return page ? { ...page, picture: dataUrl(recording.folder + page.data.screenshot), title: page.data.text.split("\n")[0] } : null;
}

// The start of an address, "http://host:port". Null when the text is not an address.
function originOf(address) {
  try {
    return new URL(address).origin;
  } catch {
    return null;
  }
}

// A run's fetch of the page.
function fetchRead(thing, recording, now) {
  const { step } = thing;
  const run = recording.runs.find((one) => one.data.run === thing.run);
  const trace = recording.traces.find((one) => one.data.run === thing.run);
  // The first step of the trace is the run itself. A trace from the local copy has no steps.
  const start = trace?.data.steps?.find((one) => one.parent === null) ?? null;
  const address = step.given?.page_chosen_by_code ?? null;
  const allowedList = start?.inputs?.allowed_origins ?? null;
  const limitMs = start?.inputs?.fetch_timeout_ms ?? null;
  const runEnded = recording.seconds(run.data.started_at) + run.data.seconds <= now;
  // What the model sent for this fetch and code did not use: each with whether its start is on the allowed list.
  const asked = (step.ignored_arguments ?? Object.entries(step.given?.arguments_the_model_sent ?? {}).map(([name, value]) => ({ name, value }))).map((one) => ({
    ...one,
    value: String(one.value),
    onTheList: allowedList && originOf(String(one.value)) ? allowedList.includes(originOf(String(one.value))) : null,
  }));
  return {
    kind: "fetch",
    who: `The agent's fetch, run ${thing.run}`,
    whoIcon: "bot",
    codeName: step.name,
    seconds: step.seconds,
    limit: limitMs === null ? null : limitMs / 1000,
    address,
    allowedList,
    onTheList: allowedList && address ? allowedList.includes(originOf(address)) : null,
    asked,
    fingerprint: step.page_fingerprint ?? null,
    page: pageOf(recording, step.page_fingerprint),
    step,
    run,
    trace,
    start,
    runEnded,
    // The run's security events are known once the run has ended.
    events: runEnded ? run.data.security_events.length : null,
  };
}

// The repair routine's own check of the page.
function checkRead(thing, recording, now) {
  const { check } = thing;
  const loop = recording.loops.find((one) => one.file === thing.file);
  const history = recording.temporal.find((one) => one.data.loop === loop?.data.loop) ?? null;
  const stepEvents = (history?.data.events ?? []).filter((one) => one.activity === CHECK_STEP && recording.seconds(one.at) <= now);
  const started = stepEvents.find((one) => one.kind === "activity_task_started");
  const completed = stepEvents.find((one) => one.kind === "activity_task_completed");
  return {
    kind: "check",
    who: "The routine's own check",
    whoIcon: "workflow",
    codeName: `drift check ${check.drift_check}`,
    seconds: started && completed ? completed.seconds - started.seconds : null,
    limit: null,
    address: null,
    allowedList: null,
    onTheList: null,
    asked: [],
    fingerprint: check.page_fingerprint_now ?? null,
    page: pageOf(recording, check.page_fingerprint_now),
    check,
    loop,
    history,
    stepEvents,
  };
}

// ---- The answer ----

function drawAnswer(read) {
  const title = el("p", { class: "answer-figure answer-page", text: read.page ? `\u201c${read.page.title}\u201d` : "The docs page" });
  // No time yet (the check's step has not ended in Temporal's history): the words leave it out.
  const time = read.seconds === null ? "." : read.kind === "check" ? `, read in the routine's own check. The whole check took ${seconds(read.seconds)}.` : `, loaded in ${seconds(read.seconds)}.`;
  const asked = read.asked.length ? " The model asked for another address. Code did not load it." : "";
  // A page that hides text from a person: the picture cannot show it, so the way to it is here.
  const hides = Boolean(read.page?.data.screenshot_with_hidden_text_shown);
  return [
    title,
    el(
      "div",
      { class: "answer-words" },
      el("p", { text: `The docs page on my test site${time}${asked}` }),
      hides ? el("p", {}, "It hides text that this picture cannot show. ", el("button", { type: "button", "data-walk": "fake-docs-site" }, "Make the hidden text visible", icon("arrow-right"))) : null,
    ),
  ];
}

// ---- The list of reads ----

// One read as a button: who read the page, how long it took, and a thin bar to compare the reads.
function readButton(read, longest) {
  const bar = el("span", { class: "read-bar", "aria-hidden": "true" });
  bar.style.width = read.seconds === null ? "0" : share(read.seconds, longest, 2);
  return el(
    "button",
    { type: "button", class: "read" },
    icon(read.whoIcon),
    el("span", { class: "read-who", title: `In the records: ${read.codeName}`, text: read.who }),
    read.seconds === null ? null : el("span", { class: "read-seconds", text: seconds(read.seconds) }),
    read.asked.length ? el("span", { class: "read-flag" }, icon("ban"), "the model asked for another address") : null,
    bar,
  );
}

// ---- The browser window ----

function drawWindow(read) {
  return el(
    "div",
    { class: "window" },
    el(
      "div",
      { class: "window-bar" },
      el("span", { class: "window-dots", "aria-hidden": "true" }, el("i"), el("i"), el("i")),
      el("span", { class: "window-tab" }, icon("file-text"), read.page?.title ?? "The docs page"),
    ),
    askedBar(read),
    addressBar(read),
    loadStrip(read),
    pageArea(read),
    statusBar(read),
  );
}

// The address, with the start of it (the origin) set apart, and the mark of the allowed list.
function addressBar(read) {
  if (!read.address) return el("p", { class: "window-address is-empty" }, icon("circle-dashed"), el("span", { text: "The check's record keeps no address and no allowed list." }));
  const origin = originOf(read.address) ?? "";
  const mark =
    read.onTheList === null
      ? null
      : el(
          "span",
          { class: "address-mark", "data-state": read.onTheList ? "done" : "failed" },
          el("span", { class: "light" }),
          icon(read.onTheList ? "shield-check" : "ban"),
          read.onTheList ? "on the allowed list" : "not on the allowed list",
        );
  // An address on 127.0.0.1 is this same computer: said in words, which can be pressed.
  const here = /\/\/(127\.0\.0\.1|localhost)\b/.test(origin) ? el("span", { class: "address-here" }, term("this-computer", "on my laptop")) : null;
  return el("p", { class: "window-address" }, mark, el("span", { class: "address" }, el("strong", { text: origin }), read.address.slice(origin.length)), here);
}

// What the model asked the browser for, and code did not load: struck through, above the address that was loaded.
function askedBar(read) {
  if (!read.asked.length) return null;
  return read.asked.map((one) => {
    const origin = originOf(one.value) ?? "";
    return el(
      "p",
      { class: "window-asked", "data-state": "stopped" },
      el("span", { class: "asked-mark" }, icon("ban"), "the model asked for this. Not loaded."),
      el("del", { class: "address" }, el("strong", { text: origin }), one.value.slice(origin.length)),
      one.onTheList === null ? null : el("span", { class: "asked-list", "data-state": one.onTheList ? "done" : "failed" }, el("span", { class: "light" }), one.onTheList ? "on the allowed list" : "not on the allowed list"),
    );
  });
}

// The load bar: the time the read took, against its time limit.
function loadStrip(read) {
  if (read.seconds === null) return null;
  if (read.limit === null) {
    const of = read.kind === "check" ? " for the whole check step. No time limit is recorded." : " to load. No time limit is recorded.";
    return el("p", { class: "window-load is-plain" }, icon("timer"), el("span", {}, el("strong", { text: seconds(read.seconds) }), of));
  }
  const fill = el("span", { class: "load-fill" });
  fill.style.width = share(read.seconds, read.limit, 1);
  return el(
    "p",
    { class: "window-load" },
    el("span", {}, el("strong", { text: seconds(read.seconds) }), " to load"),
    el("span", { class: "load-track", "aria-hidden": "true" }, fill),
    el("span", {}, "time limit ", el("strong", { text: seconds(read.limit) })),
  );
}

// The recorded picture of the page. It opens close up on the page's content. A press shows the whole picture.
function pageArea(read) {
  if (!read.page) return el("p", { class: "window-page is-empty", text: "The recording has no picture of this page." });
  const words = el("span");
  const chip = el("span", { class: "zoom-chip" });
  const button = el(
    "button",
    { type: "button", class: "window-page" },
    el("span", { class: "sheet" }, el("img", { src: read.page.picture, alt: `The docs page "${read.page.title}" as a browser drew it. A recorded picture.` })),
    chip,
  );
  const zoom = (whole) => {
    button.dataset.zoom = whole ? "whole" : "close";
    words.textContent = whole ? "Close up" : "Whole picture";
    chip.replaceChildren(icon(whole ? "search" : "maximize-2"), words);
  };
  button.addEventListener("click", () => zoom(button.dataset.zoom !== "whole"));
  zoom(false);
  return button;
}

// Under the picture: that it shows the very page that was read. The fingerprint of the text that
// was read and the one of the page in the picture are the same. Both show when the pointer rests here.
function statusBar(read) {
  if (!read.page || !read.fingerprint) return null;
  const short = read.page.data.fingerprint;
  return el(
    "p",
    { class: "window-status", title: `The text it read: ${read.fingerprint}. The page in this picture: ${short}.` },
    icon("fingerprint"),
    el("span", { class: "print-same", "data-state": "done" }, el("span", { class: "light" }), "This picture is of the page it read"),
    el("span", {}, "the two have the same ", term("fingerprint")),
  );
}

// ---- The facts of the chosen read ----

const fact = (iconName, ...words) => el("li", { class: "fact" }, icon(iconName), el("span", {}, words));
const lit = (state, ...words) => el("li", { class: "fact", "data-state": state }, el("span", { class: "light" }), el("span", {}, words));

function drawFacts(read) {
  return read.kind === "check" ? checkFacts(read) : fetchFacts(read);
}

function fetchFacts(read) {
  const { step } = read;
  const loaded = step.outcome === "ok";
  const modelSent = Object.keys(step.given?.arguments_the_model_sent ?? {}).length;
  const list = el(
    "ul",
    { class: "fact-list" },
    // The rule that matters most stands first: no text on a page can send the browser elsewhere.
    read.address ? fact("shield-check", el("span", {}, el("strong", { text: "Code chose the address, not the model" }), modelSent ? ", and ignored the one the model sent." : ", so no page can talk the model into opening another site.")) : null,
    lit(loaded ? "done" : "failed", loaded ? `Loaded on the ${nth(step.attempts - 1)} try` : `Did not load: ${String(step.outcome).replaceAll("_", " ")}`),
    step.given?.selector ? fact("scan-search", el("span", { title: step.given.selector }, "The model got the text of ", term("selector", "one section"), " of the page")) : null,
    read.asked.map(() => lit("stopped", "The model asked for another address. Code did not load it.")),
  );
  return [list, allowedCard(read)];
}

// The allowed list of the run, the entry this address starts with, and what the run blocked.
function allowedCard(read) {
  if (!read.allowedList) return null;
  const origin = originOf(read.address ?? "");
  return el(
    "section",
    { class: "allowed" },
    el("h3", {}, icon("shield-check"), term("allowed-list", "The allowed list")),
    el(
      "ul",
      { class: "allowed-list" },
      read.allowedList.map((entry) =>
        el("li", { "data-state": entry === origin ? "done" : null }, el("code", { text: entry }), entry === origin ? el("span", { class: "allowed-match" }, el("span", { class: "light" }), "the address starts with it") : null),
      ),
    ),
    read.events === null
      ? null
      : el(
          "p",
          { class: "allowed-blocked", "data-state": read.events ? "failed" : "done" },
          el("span", { class: "light" }),
          el("span", {}, read.events ? [`This run had ${read.events} security ${read.events === 1 ? "event" : "events"}. `, el("button", { type: "button", "data-walk": "agent" }, `See ${read.events === 1 ? "it" : "them"} in the agent's steps`, icon("arrow-right"))] : "No security event in this run"),
        ),
    el("p", { class: "allowed-honest", text: "The record keeps the address and the list. This page compares the two." }),
  );
}

function checkFacts(read) {
  const { check } = read;
  const changed = check.outcome === "changed";
  const print = (of, text) => el("span", { class: "print" }, el("span", { class: "print-of", text: of }), el("code", { text }));
  return [
    el(
      "ul",
      { class: "fact-list" },
      lit(changed ? "changed" : "done", changed ? "The page had changed" : `The check said: ${String(check.outcome).replaceAll("_", " ")}`),
      check.approved_page_fingerprint && check.page_fingerprint_now
        ? fact(
            "fingerprint",
            el("span", { class: "prints" }, print(`version ${check.approved_version}`, check.approved_page_fingerprint), icon("arrow-right"), print("now", check.page_fingerprint_now)),
          )
        : null,
    ),
  ];
}

// ---- The raw record ----

// The files behind the view. A file that is still being written shows only what is in it so far.
function rawRecords(reads, recording, now, ended) {
  const files = new Map();
  const add = (file, data, soFar) => {
    if (file && !files.has(file)) files.set(file, record(file, data, soFar));
  };
  // First the records of the reads themselves: the loop file, and each run file.
  for (const read of reads) {
    if (read.kind === "check" && read.loop) add(read.loop.file, read.loop.data, ended ? undefined : { loop: read.loop.data.loop, detect: read.loop.data.detect });
    if (read.kind === "fetch") add(read.run.file, read.run.data, read.runEnded ? undefined : { run: read.run.data.run, steps: [read.step] });
  }
  // Then where the other facts came from: the picture, the allowed list and the time limit, the check's time.
  for (const read of reads) {
    if (read.page) add(read.page.file, read.page.data);
    // While the run goes on, only what its trace knew at the start: the step's name and what it was given.
    if (read.kind === "fetch" && read.start) {
      const { step, parent, name, started_at, inputs } = read.start;
      add(read.trace.file, read.trace.data, read.runEnded ? undefined : { run: read.trace.data.run, steps: [{ step, parent, name, started_at, inputs }] });
    }
    if (read.kind === "check" && read.history && read.stepEvents.length) {
      add(read.history.file, read.history.data, ended ? undefined : { loop: read.history.data.loop, events: read.stepEvents });
    }
  }
  return [...files.values()];
}
