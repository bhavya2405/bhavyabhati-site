// The Traces page: it adds what is read from data/ to the three doors, and one example to open.
//
// The page itself (projects/traces/index.html) is plain HTML: what a trace is for, and the three
// doors with their links, are there without this script. This script adds:
//   under the page's two sentences   one button that opens one real trace (a fresh run)
//   in each door                     how much is behind it, and "Where this comes from"
//   under the doors                  the harness traces, recording by recording, closed until asked for
//
// The spec-rl traces are listed by the pages behind their doors. The harness has no such page:
// its traces were reached only through the tour, so they are listed here.
// Nothing here is typed in by hand except the words. Every number is counted from a file in data/.
// A door whose file cannot be read stays as it is, without a number.
//
// Front-end ideas used here, in plain words:
// - `Promise.all([...])` starts several loads at once and waits for all of them. It is the
//   same idea as `asyncio.gather` in Python.
// - `new Set(list)` keeps each value once, like `set(list)` in Python. `.size` is its length.
// - `document.querySelector('[data-door="fresh"]')` finds the element that carries that
//   attribute in the HTML. It is how the script knows which door is which.

import { count, el, getJson, markReady } from "./dom.js";
import { source } from "./page.js";
import { term } from "./terms.js";
import { bareName, modelWords } from "./trace-viewer.js";

// The harness scenes that have recordings (data/harness/README.md lists every scene). Each has
// a small scene.json that names the trace files of its recordings. A new scene must be added here.
const SCENES = ["watching", "safe-change", "breaking-change", "learning", "attack", "crash", "guardrail", "stronger-model"];

const NOTES_PAGES = "spec-rl/notes_pages.json";
const FRESH = "spec-rl/fresh_runs.json";

// Write a count with its word: plural(1, "trace") is "1 trace", plural(53, "trace") is "53 traces".
const plural = (number, word) => `${count(number)} ${word}${number === 1 ? "" : "s"}`;

// ---- The three doors. Each gives back { words, from }: the line with the numbers, and where
// they come from, as page.js's source() takes it. `more` is anything else to show under the line.

// How many of a recording's runs a scripted model made. Where all its models are of one kind, the
// recording itself says it. Where a scripted agent worked beside a real model, each run's own
// file in runs/ (small, unlike its trace) says which model it had.
async function scriptedRuns(scene, recording) {
  const files = recording.records.traces;
  const kinds = new Set(recording.models.map((one) => one.scripted));
  if (kinds.size === 1) return kinds.has(true) ? files.length : 0;
  const runs = await Promise.all(files.map((file) => getJson(`harness/scenes/${scene.scene}/${file.replace("/traces/", "/runs/")}`)));
  return runs.filter((run) => run.model_is_scripted).length;
}

// The harness recordings: the trace files that the scenes' recordings name.
async function harness() {
  const scenes = await Promise.all(SCENES.map((name) => getJson(`harness/scenes/${name}/scene.json`)));
  // A recording that kept no trace (a scene where no model ran) is not counted.
  const tracesOf = (recording) => recording.records?.traces ?? [];
  const kept = scenes.flatMap((scene) => (scene.recordings ?? []).map((recording) => ({ scene, recording }))).filter(({ recording }) => tracesOf(recording).length > 0);
  const traces = kept.flatMap(({ recording }) => tracesOf(recording));
  const scripted = (await Promise.all(kept.map(({ scene, recording }) => scriptedRuns(scene, recording)))).reduce((sum, runs) => sum + runs, 0);
  const attacks = kept.filter(({ scene }) => scene.scene === "attack").length;
  return {
    words: [`${plural(traces.length, "run")} of the agent: ${count(traces.length - scripted)} by a `, term("real-model", "real model"), `, ${count(scripted)} by a `, term("scripted-model", "scripted one")],
    more: listLink(traces.length),
    list: () => harnessList(scenes, traces.length, `from ${plural(kept.length, "recording")}: ${plural(attacks, "attack page")} and ${count(kept.length - attacks)} others`),
    from: {
      file: `harness/scenes/${SCENES[0]}/scene.json`,
      note: `and the scene.json of the ${count(SCENES.length - 1)} other scenes beside it (${SCENES.slice(1).join(", ")}). Each recording lists its trace files under records.traces. They are added up here. Whether a run was scripted is in the recording's models, or in the run's own file.`,
    },
  };
}

// The measured spec-rl runs: every trace the pages with tips name, each counted once. A page
// names the draft the tips were written about, the notes writer's calls, and two runs per repeat.
async function measured() {
  const { pages } = await getJson(NOTES_PAGES);
  const each = (pick) => new Set(pages.flatMap(pick).filter(Boolean));
  const scored = each((page) => page.repeats.flatMap((repeat) => [repeat.trace_without_notes, repeat.trace_with_tips]));
  const drafts = each((page) => [page.draft_trace]);
  const writers = each((page) => page.tips_traces);
  const ids = new Set([...scored, ...drafts, ...writers]);
  const tasks = [...new Set(pages.map((page) => page.task))].join(", ");
  // The pages are real companies' public docs pages. The door's own page names each one.
  const vendors = new Set(pages.map((page) => page.vendor));
  return {
    words: [`${plural(ids.size, "trace")} on ${plural(pages.length, "public docs page")} of ${count(vendors.size)} real ${vendors.size === 1 ? "company" : "companies"}: ${count(scored.size)} scored runs, ${plural(drafts.size, "draft")}, ${plural(writers.size, "call")} of the `, term("notes-writer", "tips writer")],
    from: { file: NOTES_PAGES, task: tasks, note: "draft_trace, tips_traces and the two traces of each repeat, each counted once." },
  };
}

// The fresh runs: one line per run in fresh_runs.json. `fresh` is that file, already loaded.
// A way to run a page is a model, with or without tips in its prompt. The file's summary has one row for each.
// The data adds words to the local model's name ("(the student)"): the plain name is the one the other pages show.
const setupWords = (row) => `${bareName(row.model)}, ${row.notes ? "with tips" : "without notes"}`;

function freshRuns(fresh) {
  const pages = new Set(fresh.runs.map((run) => run.page));
  return {
    words: `${plural(fresh.runs.length, "run")}: ${plural(pages.size, "page")}, each run once by`,
    more: el("ul", { class: "door-setups" }, fresh.summary.map((row) => el("li", { text: setupWords(row) }))),
    from: { file: FRESH, task: fresh.task, date: fresh.date, note: "runs, one line per run, and summary, one row for each way a page was run. Copied from LangSmith. One run per page, so these are examples, not a measurement." },
  };
}

// ---- The harness traces, listed. One row for each recording: the scene's title, the choice
// the recording plays, its models, and a link to the trace of each run of the agent.

// The link in the door that opens the list and goes to it.
function listLink(traces) {
  const link = el("a", { class: "door-more", href: "#harness-list", text: `List all ${count(traces)}` });
  link.addEventListener("click", () => {
    const list = document.querySelector("#harness-list details");
    if (list) list.open = true;
  });
  return link;
}

function harnessList(scenes, traces, from) {
  const row = (scene, recording) => {
    const models = [...new Set(recording.models.map((one) => modelWords(one.model, one.scripted).plain))];
    const runs = recording.records.traces.map((file) => {
      const path = `harness/scenes/${scene.scene}/${file.replace(/\.json$/, "")}`;
      return el("a", { href: `../trace/?t=${path}`, text: path.split("/").at(-1).replace("-", " ") });
    });
    return el(
      "li",
      {},
      el("span", { class: "list-scene" }, el("strong", { text: scene.title }), recording.choice ? el("span", { text: recording.choice }) : null),
      el("span", { class: "list-models", text: models.join(", ") }),
      el("span", { class: "list-runs" }, runs),
    );
  };
  const rows = scenes.flatMap((scene) => (scene.recordings ?? []).filter((recording) => (recording.records?.traces ?? []).length).map((recording) => row(scene, recording)));
  return el("details", { class: "trace-list" }, el("summary", { text: `The ${count(traces)} harness traces, ${from}` }), el("ul", {}, rows));
}

// ---- Drawing.

// Put a door's numbers into it, under its one line. The list of a door goes under the doors.
function fill(door, { words, more = null, list = null, from }) {
  document.querySelector(`[data-door="${door}"]`).append(el("p", { class: "door-count" }, words), ...[more].filter(Boolean), source(from));
  if (list) document.getElementById(`${door}-list`).replaceChildren(list());
}

// The one example: the first page of the fresh runs, as run the first way of the file's
// summary (the local model, without notes). It opens on the page that shows one trace (../trace/),
// and that page offers the same page as run the other ways.
function showExample(fresh) {
  const setup = fresh.summary[0];
  const run = fresh.runs.find((one) => one.page === fresh.runs[0]?.page && one.batch === setup?.batch) ?? fresh.runs[0];
  if (!run) return;
  const place = document.getElementById("example");
  const path = `spec-rl/${run.trace.replace(/\.json$/, "")}`;
  place.append(
    el("a", { class: "button", href: `../trace/?t=${path}`, text: "Open one trace" }),
    el("span", {}, `The first on the list: ${run.vendor}'s public `, term("docs-page", "docs page"), `, run by ${setup ? setupWords(setup) : bareName(run.model)}`),
  );
  place.hidden = false;
}

// Each door is filled on its own. A file that cannot be read is said in the console, and that
// door keeps its link and its line.
const quietly = (work) => work.catch((error) => console.warn(error.message));

Promise.all([
  quietly(harness().then((fact) => fill("harness", fact))),
  quietly(measured().then((fact) => fill("measured", fact))),
  quietly(
    getJson(FRESH).then((fresh) => {
      showExample(fresh);
      fill("fresh", freshRuns(fresh));
    }),
  ),
]).then(markReady);
