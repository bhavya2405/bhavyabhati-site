// The sheets of the spec-rl page (task 010): what opens over the page from an opened box.
//
// The chain page (spec-rl-chain.js) shows a box's result and evidence in place. The longer
// pieces that the old four-step page had in its panels open from there in a sheet (sheet.js):
//
//   openTips     all the tips, as the hosted model wrote them
//   openFields   the mistake, field by field: what the draft said, what the answer key says,
//                and the field's own lines in the spec, before and after
//   openPage     the docs page: its vendor, its endpoint, my edit, the vendor's live page
//   openRuns     every recorded run of this page, each with the way into its trace
//   openMemory   the memory: what it means here, what it holds now, and the tips in it
//   openAbout    what spec-rl is, in short
//
// Every number, name and quote comes from data/spec-rl/. Nothing is typed in here but words.
// The looks are the ones these pieces had before: the classes of spec-rl-first.css, inside a
// wrapper with the class "spec-rl-first".

import { STATES } from "./chain.js";
import { count, dollars, el } from "./dom.js";
import { icon } from "./icons.js";
import { openSheet } from "./sheet.js";
import { traceFile } from "./spec-rl-runs.js";
import { dataWords } from "./spec-rl-screens.js";
import { term, withTerms } from "./terms.js";
import { openTrace } from "./trace-dialog.js";

const PAGES = "data/spec-rl/notes_pages.json";

// ---- Reading the records ----

// The spec a run handed in: the YAML of its last submit_spec call.
function specOf(trace) {
  const calls = trace.messages.flatMap((message) => message.tool_calls ?? []).filter((call) => call.name === "submit_spec");
  return calls.at(-1)?.arguments?.yaml ?? "";
}

// The lines of one field in a spec: the line with its name, and the deeper lines under it.
// `where` is how the data names the place: "request body > time_to_live_in_seconds".
function fieldLines(yaml, where) {
  const lines = yaml.split("\n");
  const name = where.split(" > ").at(-1);
  const depth = (line) => line.search(/\S/); // how far a line is indented
  // A request field is looked for under "requestBody:", so a response field of the same name is not taken.
  const from = where.startsWith("request body") ? Math.max(lines.findIndex((line) => line.trim() === "requestBody:"), 0) : 0;
  const at = lines.findIndex((line, index) => index >= from && line.trim() === `${name}:`);
  if (at < 0) return [];
  const own = [lines[at]];
  for (const line of lines.slice(at + 1)) {
    if (!line.trim() || depth(line) <= depth(lines[at])) break;
    own.push(line);
  }
  return own.map((line) => line.slice(depth(lines[at])));
}

// The tips are plain text: a line that ends in a colon starts a part ("Findings:", "Tips:"),
// a line that starts with "- " is one item of it.
export function readNote(text) {
  const parts = [];
  for (const raw of String(text).split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.endsWith(":") && !line.startsWith("- ")) {
      parts.push({ head: line.slice(0, -1), items: [] });
      continue;
    }
    if (!parts.length) parts.push({ head: "", items: [] }); // an item before any part
    parts.at(-1).items.push(line.replace(/^- /, ""));
  }
  return parts;
}

// The one edit of a page, as I say it on this site: the data's "We changed the type of ..." is
// "I changed the type of ...". Only that first word is mine, the rest is the data's.
export const editWords = (edit) => edit.text.replace(/^We /, "I ");

// A model's name without the role the data adds to it: "Qwen3.6-35B-A3B (the student)" is "Qwen3.6-35B-A3B".
export const bareModel = (name) => String(name).replace(/ \([^)]*\)$/, "");

// The name of a page in a few words: "Deepgram, create key".
export const pageName = (page) => `${page.vendor}, ${page.endpoint.name}`;

// A short list of facts: a name and its value on each row.
const facts = (rows) => el("dl", { class: "kv" }, rows.filter(Boolean).map(([name, value]) => [el("dt", { text: name }), el("dd", {}, value)]));
const label = (text) => el("p", { class: "step-panel-label", text });
const vendorsPage = (page) => el("a", { class: "first-out", href: page.docs_url, target: "_blank", rel: "noopener noreferrer" }, "The vendor's live page", icon("external-link"));
// The sheet's body: the old page's looks apply inside this wrapper.
const body = (...children) => el("div", { class: "spec-rl-first spec-rl-first-sheet spec-rl-sheet" }, children);

// ---- All the tips ----

export function openTips(opener, { page, writer }) {
  const note = readNote(page.tips);
  const text = note.map((part) => [part.head ? el("p", { class: "first-note-head", text: part.head }) : null, el("ul", {}, part.items.map((item) => el("li", { text: item })))]);
  openSheet({
    icon: "file-pen-line",
    name: pageName(page),
    question: "All the tips",
    line: `As ${writer.run.model} wrote them. The local model was given all of this on its next try.`,
    opener,
    source: `${PAGES}, ${page.task}`,
    body: body(el("div", { class: "first-note" }, text), el("p", { class: "note-line", text: "The tips are a result. They were given to the model at run time only and are never training data." })),
  });
}

// ---- The mistake, field by field ----

// One field of a spec, as the model wrote it. With `before`, the lines that are new are marked.
function fieldBox(title, lines, before = null) {
  if (!lines.length) return null;
  const old = new Set((before ?? lines).map((line) => line.trim()));
  return el("figure", { class: "first-lines" }, el("figcaption", { class: "step-panel-label" }, title), el("pre", { class: "step-panel-well" }, lines.map((line) => el("span", { class: old.has(line.trim()) ? null : "new", text: line }))));
}

// `draft` and `again` are the two runs' traces. With `again`, each field is shown twice: as the
// draft wrote it, and as the run with tips wrote it, with its new lines marked.
export function openFields(opener, { page, draft, again = null, repeat = null }) {
  const mistakes = page.draft_mistakes;
  const draftSpec = specOf(draft);
  const againSpec = again ? specOf(again) : "";
  const value = (text) => (text === null || text === undefined ? el("span", { class: "first-nothing", text: "nothing" }) : el("code", { text: String(text) }));
  const list = el(
    "ul",
    { class: "first-mistakes" },
    mistakes.map((mistake) =>
      el(
        "li",
        {},
        // "format" is a word of the API spec. It can be pressed for its one line.
        el("span", { class: "first-where" }, el("span", {}, el("small", { text: "the field" }), el("code", { text: mistake.where })), el("span", {}, el("small", { text: "what differs" }), el("code", {}, mistake.kind === "format" ? term("spec-format", mistake.kind) : mistake.kind))),
        el("span", { class: "first-said" }, el("small", { text: "the draft said" }), value(mistake.draft)),
        icon("arrow-right"),
        el("span", { class: "first-approved" }, el("small", { text: "the answer key says" }), value(mistake.approved)),
      ),
    ),
  );
  const boxes = mistakes.map((mistake) => {
    const before = fieldLines(draftSpec, mistake.where);
    if (!again) return fieldBox(`${mistake.where}, as the draft wrote it`, before);
    return el("div", { class: "first-pair" }, fieldBox(`${mistake.where}: the draft`, before), fieldBox("The run with tips, its new lines marked", fieldLines(againSpec, mistake.where), before));
  });
  const uncounted = mistakes.filter((mistake) => !mistake.counted).length;
  const passed = (field) => `${count(page.repeats.filter((one) => one[field]).length)} of ${count(page.repeats.length)}`;
  openSheet({
    icon: "list-checks",
    name: pageName(page),
    question: again ? "The draft's mistakes, before and after" : "The draft's mistakes, field by field",
    line: `Run ${draft.id}, the draft, against the approved spec. ${count(mistakes.length)} ${mistakes.length === 1 ? "field differs" : "fields differ"}.`,
    opener,
    source: `${PAGES}, "draft_mistakes" of ${page.page}, ${page.task}. The lines are from the runs' traces.`,
    body: body(
      list,
      boxes,
      uncounted ? el("p", { class: "first-small", text: `${count(uncounted)} of these ${uncounted === 1 ? "is" : "are"} at the field I edited, so the repeat-mistake counts leave ${uncounted === 1 ? "it" : "them"} out.` }) : null,
      again && repeat ? el("p", { class: "first-small" }, `Run ${again.id} is repeat ${count(repeat.repeat)} of ${count(page.repeats.length)} with tips. On this page ${passed("passed_without_notes")} runs passed without tips, ${passed("passed_with_tips")} with them.`) : null,
      vendorsPage(page),
    ),
  });
}

// ---- The docs page ----

// `draft` is the trace of the draft run, the first change. `run` is the trace of the run on
// the chain where that is another one, or null.
export function openPage(opener, { page, draft, run = null }) {
  // One idea per row: a page's id is a row, in the mono face, and its version is the next row.
  const read = (who, trace) => [
    [`${who} read`, el("code", { text: trace.run.page.id })],
    ["its version", count(trace.run.page.version)],
  ];
  openSheet({
    icon: "file-text",
    name: "Docs page",
    zone: "world",
    question: pageName(page),
    line: "A real vendor's public docs page. The model read my saved copy of it, never the live page.",
    opener,
    source: `${PAGES}, ${page.task}`,
    body: body(
      facts([
        ["the vendor", page.vendor],
        ["the endpoint", el("span", { class: "first-endpoint" }, el("strong", { text: page.endpoint.method }), ` ${page.endpoint.path}`)],
        ["my edit", `To stand in for a docs page that changes, ${editWords(page.edit)}`],
        ...read("the first change, the draft run,", draft),
        ...(run ? read(`run ${run.id}${run.run.notes ? ", with tips," : ", without tips,"}`, run) : []),
        ["its group", dataWords(page.group, ["practice-pages", "exam-pages"])],
        ["its id in spec-rl", el("code", { text: page.page })],
      ]),
      el("p", { class: "first-small", text: "No text of the vendor's page is on this site. In a trace, the fetched page is one line with its length and the vendor's address." }),
      vendorsPage(page),
    ),
  });
}

// ---- Every recorded run of this page ----

// `play` is the loaded play (spec-rl-runs.js). Every run of the page is listed from the
// page's own entry, and the ones on the chain now say so.
export function openRuns(opener, { page, play, note }) {
  const onChain = new Set([play.run.id, ...play.calls.map((call) => call.id)]);
  const row = (id, words, state = null) => {
    // The mark is the chain's own mark for that state: a check, a cross, or the sign for "blocked".
    const button = el("button", { type: "button", class: "step-open quiet spec-rl-run", "aria-haspopup": "dialog" }, icon("list-tree"), el("span", {}, el("strong", { text: /^\d/.test(id) ? `Run ${id}` : `Call ${id}` }), " ", el("span", { class: "about-value", text: `${words}${onChain.has(id) ? ". On the chain now" : ""}` })), state ? el("span", { class: "pass-mark", "data-state": state }, icon(STATES[state].mark)) : null);
    button.addEventListener("click", () => openTrace(traceFile(id), { opener, title: `${pageName(page)}: ${words}` }));
    return el("li", {}, button);
  };
  const graded = (passed) => (passed ? "passed" : "did not pass");
  const draft = play.draft.run;
  const draftPassed = Boolean(draft.grades?.at(-1)?.passed);
  const rows = [
    row(play.draft.id, `the first change: the draft the tips were written about. ${bareModel(draft.model)}, no tips, ${draft.started_at.slice(0, 10)}, ${draft.task}: ${graded(draftPassed)}`, draftPassed ? "done" : "failed"),
    // An answer that code refused is not a failure: code stopped it on purpose.
    ...play.writers.map((call) => row(call.id, `the notes writer, ${call.trace.run.model}, ${call.trace.run.started_at.slice(0, 10)}, ${call.trace.run.task}: ${call.trace.run.outcome.status}`, call.saved ? "done" : call.steps.some((step) => step.state === "failed") ? "failed" : "blocked")),
    ...page.repeats.flatMap((one) => [
      row(one.trace_with_tips, `the next change, repeat ${count(one.repeat)}, with tips: ${graded(one.passed_with_tips)}`, one.passed_with_tips ? "done" : "failed"),
      row(one.trace_without_notes, `the same change with no memory, repeat ${count(one.repeat)}: ${graded(one.passed_without_notes)}`, one.passed_without_notes ? "done" : "failed"),
    ]),
  ];
  const playing = [`run ${play.run.id}`, ...play.calls.map((call) => `call ${call.id}`)];
  return openSheet({
    icon: "circle-play",
    name: "Recording",
    question: "Which runs are these?",
    line: `Every recorded run of ${pageName(page)}. Nothing runs live while you watch.`,
    opener,
    source: `${PAGES}, ${page.task}. Each run is a file in data/spec-rl/traces/.`,
    body: body(
      el("p", {}, withTerms(`The chain plays ${count(playing.length)} ${playing.length === 1 ? "[[recording]]" : "[[recording|recordings]]"} of [[real-model|real models]] now: ${playing.join(", then ")}. ${playing.length > 1 ? "They were made at different times, so the time chart shortens the gap between them." : "The first change of this page has its own."}`)),
      el("ul", { class: "spec-rl-runs" }, rows),
      el("p", { class: "first-small", text: note }),
    ),
  });
}

// ---- The memory ----

// `memory` is what the panel shows now (spec-rl-runs.js, memoryAt). `writer` is the trace of
// the call whose answer was saved, or null. The tips are shown only while the memory holds them.
export function openMemory(opener, { page, play, memory, writer }) {
  const note = readNote(page.tips);
  const text = note.map((part) => [part.head ? el("p", { class: "first-note-head", text: part.head }) : null, el("ul", {}, part.items.map((item) => el("li", { text: item })))]);
  const given = page.repeats.map((one) => `run ${one.trace_with_tips}`).join(" and ");
  openSheet({
    icon: "database",
    name: "The memory",
    question: memory.holds ? "What is in the memory?" : "What is the memory?",
    // The one place that says what "memory" means on this page.
    line: "Memory here means this site's saved tips, kept page by page, and nothing more.",
    opener,
    source: `${memory.from}. The tips: ${PAGES}, ${page.task}`,
    body: body(
      facts([
        ["now, in this change", `${memory.words}. ${memory.said}`],
        ["what it can hold", "the text the stronger model wrote about this page's last draft: findings and tips"],
        memory.holds && writer ? ["written by", `${writer.run.model}, call ${writer.id}, ${writer.run.started_at.slice(0, 10)}`] : null,
        memory.holds ? ["given to", `${given}: each record says its prompt held tips`] : null,
        ["the page", pageName(page)],
      ]),
      memory.holds ? el("div", { class: "first-note" }, text) : el("p", { class: "first-small", text: play.change === "alone" ? "This run was given no tips, so the memory is not shown here. The next change plays a run that was given them." : "It is empty at this point of the recording. It fills when Tips saved lights." }),
      el("p", { class: "note-line", text: "The tips are a result. They were given to the model at run time only and are never training data." }),
    ),
  });
}

// ---- What spec-rl is ----

// The data's own two sentences, the answer, the models and the cost. The way to all of it is
// the data page's first part.
export function openAbout(opener, { project, fresh }) {
  const { headline: result, paid_spend: spend } = project;
  openSheet({
    icon: "info",
    name: project.name,
    question: `What ${project.name} is`,
    line: null,
    opener,
    source: "data/spec-rl/project.json, fresh_runs.json",
    body: el(
      "div",
      { class: "spec-rl-first spec-rl-first-sheet spec-rl-sheet first-about" },
      project.summary.map((sentence) => el("p", {}, dataWords(sentence, ["training-round", "model-rules", "notes", "local-model", "spec"]))),
      facts([
        ["the answer", [`${count(result.a_passed)} of ${count(result.a_runs)} runs passed alone, ${count(result.c_passed)} of ${count(result.c_runs)} with `, term("tips"), `, on ${count(result.pages)} real docs pages.`]],
        ["the models", project.models.map((model) => `${model.name}, on ${model.runs_on}`).join(". ") + "."],
        ["it cost", `${dollars(spend.total_usd)} for the hosted models, and ${dollars(fresh.paid_usd)} for later runs of them.`],
      ]),
      el("p", {}, el("a", { href: new URL("../../projects/spec-rl/data/#question", import.meta.url).href, text: "The question and the set-up, in full" })),
    ),
  });
}
