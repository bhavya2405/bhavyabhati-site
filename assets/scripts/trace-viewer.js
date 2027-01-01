// One trace viewer for everything: what did the model see and answer?
//
// A trace is the record of one run of a model: every step, what went into it and what came out.
// The site has three kinds of trace file, and this file reads all three:
//   1. a harness recording's trace     data/harness/scenes/<scene>/<recording>/traces/run-<id>.json
//   2. a spec-rl trace from the laptop  data/spec-rl/traces/<id>.json
//   3. a fresh spec-rl trace            data/spec-rl/fresh_traces/<id>.json, read back from LangSmith
//
// It works in two halves:
//   reading   one function per kind turns the file into the same small model: a run (for the
//             head) and a list of steps. A step knows its kind, its time and its tokens, and has
//             two functions, input() and output(), that give its content only when asked.
//   drawing   one set of functions draws that model, whatever kind it came from:
//             on top   the head of the run, the answer first (the grade, or the counts)
//             left     the tree or the list of steps, each with its time as a bar and its tokens
//             right    the chosen step: what went in ("Input") and what came out ("Output").
//                      A list of messages reads as a conversation. A spec shows as YAML.
//
// A trace from LangSmith repeats the whole conversation in every step, so a file can be over a
// megabyte. Nothing is drawn before it is needed: only the chosen step is on the page, and a
// long text starts as its first lines, with a button that builds the rest.
//
// Where a real vendor's page text was masked in the export, the file has a one-line note in its
// place. That line is shown as it is, as a quiet note.
//
// Front-end ideas used here, in plain words:
// - <details> is the browser's own "click to open" block. On a phone the list of steps sits in
//   one, closed, and its summary line names the chosen step. On a wide screen the script keeps it
//   open and the stylesheet hides the summary line, so the list is simply always there.
// - `matchMedia` asks the browser "is the window at least this wide?" and can tell the script
//   when the answer changes (a phone turned on its side, a window resized).
// - `scrollIntoView({ block: "nearest" })` scrolls only if the element is out of view, and then
//   only as far as needed.
// - A "closure" is a function that remembers the values around it. A step's input() remembers
//   its place in the file, so the content is read from the file only when the step is chosen.
//
// Words a reader may not know ("accepted", "F1", "rule set") are buttons that show one line
// (terms.js). A row of the tree is itself a button, so such a word is never inside a row: it
// is in the head of the run, or in the head of the chosen step.

import { count, dataUrl, dollars, el, getJson, seconds } from "./dom.js";
import { icon } from "./icons.js";
import { term } from "./terms.js";
import { chooser, named, share, toolName, yamlBlock } from "./views/shared.js";

// Is the window wide enough for two columns? The same width is in views/traces.css.
const wide = window.matchMedia("(min-width: 60rem)");
wide.addEventListener("change", () => {
  for (const box of document.querySelectorAll(".v-traces .tree-box")) box.open = wide.matches;
});

// ---------------------------------------------------------------------------------------------
// Words: the kinds of step, the states, the names.
// ---------------------------------------------------------------------------------------------

// The kinds of step: the mark, the plain word, and what "Input" and "Output" mean for it.
const KINDS = {
  run: { icon: "workflow", word: "the run itself", io: ["what the run started with", "what the run ended with"] },
  model: { icon: "sparkles", word: "model call", io: ["what the model was sent", "what the model answered"] },
  tool: { icon: "wrench", word: "tool call", io: ["what the tool was given", "what the tool gave back"] },
  graph: { icon: "waypoints", word: "a step of the agent's graph", io: ["the agent's state going in", "what the step gave back"] },
  route: { icon: null, word: "a choice made by code, not by the model", io: ["", "what the code chose"] },
  check: { icon: "list-checks", word: "a rule of mine", io: ["", "what the rule sent back to the model"] },
  security: { icon: "shield", word: "security event", io: ["", "what the run log kept"] },
  reminder: { icon: "bell", word: "reminder", io: ["", "what the run log kept"] },
};

const mark = (kind) => el("span", { class: `mark mark-${kind}`, "aria-hidden": "true" }, KINDS[kind].icon ? icon(KINDS[kind].icon) : null);

// A state, as a shape and a word. The word is the record's own, unless `says` gives another.
const LOOKS = { ok: "circle-check", failed: "circle-x", stopped: "circle-pause", working: "loader", other: "circle" };
const LOOK_OF = {
  success: "ok", ok: "ok", accepted: "ok", saved: "ok", done: "ok",
  error: "failed", crash: "failed", rejected: "failed", refused: "failed",
  limit: "stopped", fetch_limit: "stopped", gave_up: "stopped", incomplete: "stopped",
};
function state(word, says = word) {
  const look = LOOK_OF[word] ?? "other";
  return el("span", { class: `state state-${look}` }, icon(LOOKS[look]), says);
}

// Plain names for the steps of the agent's graph. Each says who acts. The code name is in the head of the chosen step.
const GRAPH_NAMES = {
  agent: "ask the model", tools: "run the tool", finish: "finish", remind: "remind the model", LangGraph: "the agent, start to finish",
  route_after_agent: "code chooses, after the model", route_after_tools: "code chooses, after the tool",
};
const graphName = (name) => GRAPH_NAMES[name] ?? name.replaceAll("_", " ");

// A model's id in plain words: "anthropic:claude-haiku-5-5" reads "Claude Haiku 5.5".
// A scripted model ("fake:needs_notes") is a stand-in that plays a fixed script, and is always named as one.
export function modelWords(id, scripted = false) {
  const name = id.split(":").slice(1).join(":") || id;
  if (scripted) return { plain: "a scripted model", code: id, scripted: true };
  if (!id.startsWith("anthropic:")) return { plain: name, code: id, scripted: false };
  const words = name.split("-");
  const letters = words.filter((word) => !/^\d+$/.test(word)).map((word) => word[0].toUpperCase() + word.slice(1));
  const numbers = words.filter((word) => /^\d+$/.test(word)).join(".");
  return { plain: [...letters, numbers].join(" ").trim(), code: id, scripted: false };
}

// A model's name without the words the data adds in brackets: "Qwen3.6-35B-A3B (the student)" reads
// "Qwen3.6-35B-A3B", the name the other spec-rl pages show.
export const bareName = (name) => String(name).replace(/ \([^)]*\)$/, "");

// The masking rules of the spec-rl export, in my own short words. The export counts the places by rule.
const MASKS = {
  page_text: "the text of a real vendor's docs page is not shown, because it is the vendor's text. One line says how long it was and links to the page",
  page_lines: "a line that repeats the words of a vendor's page is not shown",
  keys: "anything shaped like a key or a token is hidden. The rule goes by shape alone",
  signatures: "the long code the model's maker attaches to the model's thinking is left out. Nobody can read it",
  paths: "a path on my computer is hidden",
  emails: "an email address is hidden",
  langsmith_links: "a LangSmith link is left out",
  langsmith_ids: "an id of LangSmith's own is left out: the run's, and one on every message",
  key_lists: "a list of the whole approved spec is not shown, because the answer key is not published",
  enum_lists: "a list of allowed values in the grade is given as a count",
  cut_phrases: "a phrase that was cut from the tips is cut here too",
  missing_grouped: "the facts a spec left out are given as a count, because this page's key may not be published",
};

// The same rules in two or three words each, for the button that opens the list. A rule with no
// short name here counts as "a few more".
const MASKS_SHORT = {
  page_text: "the vendor's page text", page_lines: "the vendor's page text", keys: "anything like a key", signatures: "the model maker's codes",
  paths: "paths on my computer", emails: "email addresses", langsmith_links: "LangSmith's links", langsmith_ids: "LangSmith's ids", key_lists: "answer key lists",
};
// What is masked, the most common first: "LangSmith's ids, the vendor's page text, anything like a key".
function maskedKinds(masked) {
  const rules = Object.entries(masked).sort((a, b) => b[1] - a[1]).map(([rule]) => MASKS_SHORT[rule] ?? "a few more");
  const kinds = [...new Set(rules)];
  return kinds.length > 3 ? `${kinds.slice(0, 3).join(", ")} and more` : kinds.join(", ");
}

// The code that carries a model call to its model has a name of the LangChain library's. This is where each one goes.
const SENT_THROUGH = { ChatOllama: ["ollama", "Ollama"], ChatAnthropic: ["hosted-model", "Anthropic's API"] };

// What I changed on my copy of a real page, in a few words. The page's entry in notes_pages.json holds the edit.
const EDITS = {
  change_type: (edit) => `${edit.field} is now ${edit.new_type}`,
  rename: (edit) => `${edit.field} is now called ${edit.new_name}`,
  remove: (edit) => `${edit.field} is gone`,
  make_required: (edit) => `${edit.field} is now required`,
  add_required: (edit) => `${edit.new_name} is new, and required`,
  add_optional: (edit) => `${edit.new_name} is new, and optional`,
};

// The edit of the page a trace is about, as words, or null. The trace itself says only how many
// fields were changed. If the second file cannot be read, the trace still shows, without the words.
export async function pageEdit(trace) {
  const page = trace.run?.page;
  if (!page || page.kind !== "real" || page.version < 2) return null;
  try {
    const { pages } = await getJson("spec-rl/notes_pages.json");
    const edit = pages.find((one) => one.page === page.id)?.edit;
    return edit ? (EDITS[edit.kind]?.(edit) ?? edit.text) : null;
  } catch (error) {
    console.warn(error.message);
    return null;
  }
}

// A trace has an address: "spec-rl/fresh_traces/1978" or "harness/scenes/crash/resumed/traces/run-372".
// Only letters, digits, "-", "_" and "/" may be in it, and it must start in one of the two data
// folders. So no dot, no "..", no "http:" can get in. It gives the path back, or null.
export function cleanTracePath(text) {
  const path = String(text ?? "").replace(/\.json$/, "");
  return /^(harness|spec-rl)(\/[A-Za-z0-9_-]+)+$/.test(path) ? path : null;
}

// ---------------------------------------------------------------------------------------------
// Reading: three kinds of file, one model.
//
// The model:
//   project   "harness" or "spec-rl"
//   source    "langsmith", "local" or "none"
//   tree      true when the steps sit inside each other (LangSmith's tree), false for a flat list
//   run       what the head shows: title, model, page, rules, notes, ended, grades, sizes
//   note      one sentence from the file about this trace (why it is a local copy, how it was rebuilt)
//   noTrace   why there is no conversation, when there is none
//   from      my own small lines about where the trace came from, for "Where this comes from"
//   example   true where the run is an example and not a measured run. One line in sight says so
//   edit      what I changed on the docs page the run read, in words, or null
//   masked    how many places each masking rule changed
//   steps     each: id, parent (an id or null), kind, plain, code, seconds, tokensIn, tokensOut,
//             status, error, input(), output(). The run itself may have `wait`: the seconds
//             that passed before its first step inside started.
//   shown     the steps that may be chosen (the tour shows only what had happened by now)
//   best      the step the viewer opens on
//
// input() and output() give a list of items. An item is one of:
//   { talk: [message], whole, reply }   a conversation
//   { args: { ... } }                   what a tool was passed
//   { fields: { ... } }                 the agent's state, or any record
//   { chose: "name" }                   what a routing step chose
//   { list: ["..."] }                   what a check sent back
//   { beside: value }                   what a tool kept beside its answer
//   { note: "..." }                     one quiet sentence
// A message is { role (system, user, model, tool), text, thinking, calls: [{ name, args }], tool, status }.
// ---------------------------------------------------------------------------------------------

// `file` is the trace's path under data/, for the source line. `shown` is a set of step ids, when
// only some steps may show yet. `page` is the address of the trace's own page, where a link to it is wanted.
// `edit` is what I changed on the docs page, in words (pageEdit gives it).
export function readTrace(trace, { file = null, shown = null, page = null, edit = null } = {}) {
  const read = typeof trace.run !== "object" ? readHarness : trace.source === "langsmith" ? readFresh : readLaptop;
  const model = { file, page, edit, masked: trace.masked ?? {}, noTrace: trace.no_trace ?? null, note: null, example: null, ...read(trace) };
  model.shown = shown ? model.steps.filter((step) => shown.has(step.id)) : model.steps;
  // The most interesting step: the model call that wrote the most, because that one wrote the spec.
  // A run with no conversation opens on the step that failed. Where there is neither, the last step.
  const failed = model.shown.find((step) => step.error);
  const wroteMost = model.shown.filter((step) => step.kind === "model" && step.tokensOut).sort((a, b) => b.tokensOut - a.tokensOut)[0];
  model.best = (model.noTrace ? failed : null) ?? wroteMost ?? failed ?? model.shown.at(-1) ?? null;
  return model;
}

// --- The three shapes of a message, each turned into the model's message. ---

// The harness has already tidied its messages: role, text, tool_calls (name, args), tool, status.
const fromHarness = (message) => ({ role: message.role, text: message.text ?? "", thinking: "", calls: message.tool_calls ?? [], tool: message.tool, status: message.status });

// spec-rl's saved conversation: role, content, thinking, tool_calls (id, name, arguments), name, tool_call_id, status.
const fromLaptop = (message) => ({
  role: message.role === "assistant" ? "model" : message.role,
  text: message.content ?? "",
  thinking: message.thinking ?? "",
  calls: (message.tool_calls ?? []).map((call) => ({ id: call.id, name: call.name, args: call.arguments ?? {} })),
  tool: message.name,
  status: message.status,
  answers: message.tool_call_id,
});

// LangSmith keeps a message the way the LangChain library holds it. It comes either bare, or
// wrapped ("kwargs" holds it). Its content is a text, or a list of blocks: text, thinking, tool_use.
// A local model's thinking sits beside the content, as "reasoning_content".
function fromLangChain(wrapped) {
  const message = wrapped.kwargs ?? wrapped;
  const blocks = Array.isArray(message.content) ? message.content : [{ type: "text", text: message.content ?? "" }];
  const texts = (type) => blocks.filter((block) => block.type === type).map((block) => block[type]);
  return {
    role: { system: "system", human: "user", ai: "model", tool: "tool" }[message.type] ?? message.type,
    text: texts("text").filter(Boolean).join("\n"),
    thinking: [message.additional_kwargs?.reasoning_content, ...texts("thinking")].filter(Boolean).join("\n"),
    calls: (message.tool_calls ?? []).map((call) => ({ id: call.id, name: call.name, args: call.args ?? {} })),
    tool: message.name,
    status: message.status,
    answers: message.tool_call_id,
    beside: message.artifact ?? null,
  };
}

// The call a tool result answers: found in the model's message just before it, by its id, or
// where there are no ids by its place (the second result answers the second call).
function callFor(messages, at) {
  let from = at - 1;
  while (from >= 0 && messages[from].role !== "model") from -= 1;
  const calls = messages[from]?.calls ?? [];
  return calls.find((call) => call.id && call.id === messages[at].answers) ?? calls[at - from - 1] ?? null;
}

// What a tool was passed, as an item.
const argsItem = (args) => (args && Object.keys(args).length ? { args } : { note: "No arguments." });

// --- Kind 1: a harness recording's trace. ---
// From LangSmith it is a tree: `steps`, each with `step` (its number), `parent` (a step number),
// `kind` (chain, llm, tool), `seconds`, `status`, `inputs`, `outputs`.
// The local copy, used when LangSmith does not have the run, is only `messages`, with no tree and no times.
function readHarness(trace) {
  const run = { title: `Run ${trace.run}`, number: trace.run, model: modelWords(trace.model, trace.model_is_scripted), grades: [] };
  const base = { project: "harness", source: trace.source, run };
  if (trace.steps) {
    const steps = trace.steps.map((step) => treeStep(step, { id: step.step, parent: step.parent, seconds: step.seconds, status: step.status, message: fromHarness }));
    return { ...base, tree: true, steps, from: ["A copy of what LangSmith, a tracing service, kept of this run, its step times too. Its ids and links are left out."] };
  }
  // The local copy: every reply of the model is a step, and so is every tool result.
  const messages = trace.messages.map(fromHarness);
  const steps = [];
  messages.forEach((message, at) => {
    const raw = trace.messages[at];
    const common = { id: raw.n ?? at, parent: null, seconds: null, status: message.status ?? null, error: null };
    if (message.role === "model")
      steps.push({ ...common, kind: "model", plain: "model call", code: null, tokensIn: raw.input_tokens ?? null, tokensOut: raw.output_tokens ?? null, input: () => [{ talk: messages.slice(0, at) }], output: () => [{ talk: [message], whole: true, reply: true }] });
    if (message.role === "tool") {
      const call = callFor(messages, at);
      const name = message.tool ?? call?.name ?? "tool";
      steps.push({ ...common, kind: "tool", plain: toolName(name), code: name, tokensIn: null, tokensOut: null, input: () => [argsItem(call?.args)], output: () => [{ talk: [message], whole: true }] });
    }
  });
  return { ...base, tree: false, steps, note: trace.about, from: [] };
}

// One step of LangSmith's tree, for the harness and for the fresh runs. They differ in how a
// step is numbered and timed, and in the shape of a message: the caller passes those in.
function treeStep(raw, { id, parent, seconds: time, status, message }) {
  const kind = raw.kind === "llm" ? "model" : raw.kind === "tool" ? "tool" : parent === null ? "run" : raw.name.startsWith("route_") ? "route" : "graph";
  const ins = raw.inputs ?? {};
  const outs = raw.outputs ?? {};
  // The agent's state holds the conversation as a list of messages (or, in the harness, as its length).
  const stateItem = (value) => ({ fields: Array.isArray(value.messages) ? { ...value, messages: value.messages.map(message) } : value });
  const nothing = { note: "Nothing. This step gives nothing back." };
  return {
    id, parent, kind,
    plain: kind === "run" ? "the whole run" : kind === "model" ? "model call" : kind === "tool" ? toolName(raw.name) : graphName(raw.name),
    // The harness names every agent run after the repair routine that started it: "spec-agent: heal loop run".
    byRoutine: kind === "run" && raw.name.includes("heal loop"),
    code: raw.name,
    seconds: time,
    // LangSmith adds the tokens of the model calls inside a step up to that step. Only a model call's own are shown.
    tokensIn: kind === "model" ? raw.input_tokens : null,
    tokensOut: kind === "model" ? raw.output_tokens : null,
    status: status ?? (raw.error ? "error" : null),
    error: raw.error ?? null,
    input() {
      if (kind === "model") return [{ talk: (ins.messages?.[0] ?? []).map(message) }];
      if (kind === "tool") return [argsItem(ins)];
      return kind === "route" ? [] : [stateItem(ins)];
    },
    output() {
      if (kind === "model") {
        const reply = outs.generations?.[0]?.[0]?.message;
        return reply ? [{ talk: [message(reply)], whole: true, reply: true }] : [nothing];
      }
      if (kind === "tool" && outs.output && typeof outs.output === "object") {
        const result = message(outs.output);
        return [{ talk: [result], whole: true }, result.beside ? { beside: result.beside } : null];
      }
      if (kind === "route" && typeof outs.output === "string") return [{ chose: outs.output }];
      return Object.keys(outs).length ? [stateItem(outs)] : [nothing];
    },
  };
}

// What the head shows for a spec-rl run. The same for a trace from the laptop and a fresh one.
function specRun(trace) {
  const run = trace.run;
  const writer = run.kind === "notes writer call";
  return {
    title: writer ? `The notes writer's call ${trace.id}` : `Run ${trace.id}`,
    writer,
    model: { plain: bareName(run.model), code: run.model_id, scripted: false },
    page: run.page ?? null,
    rules: run.rules ?? null,
    notes: run.notes ?? null,
    ended: run.outcome ?? null,
    grades: run.grades ?? [],
    seconds: run.seconds, calls: run.steps, tokensIn: run.input_tokens, tokensOut: run.output_tokens, cost: run.cost_usd,
    task: run.task ?? null, batch: run.batch ?? null, usedBy: trace.used_by ?? [],
    date: run.date ?? run.started_at?.slice(0, 10) ?? null, repeat: run.repeat ?? null,
  };
}

// --- Kind 2: a spec-rl trace from the laptop. ---
// `messages` is the conversation the run ended with. `steps` is what the run log timed, a flat
// list: model calls, tool calls, our own rule checks, security events, reminders. A step's
// `message` is the place in the conversation of its reply or result.
// With source "none" the run crashed before it gave a conversation: only the steps are left.
function readLaptop(trace) {
  const messages = (trace.messages ?? []).map(fromLaptop);
  const steps = trace.steps.map((raw) => {
    const kind = { llm_call: "model", tool_call: "tool", extra_check: "check", security: "security", reminder: "reminder" }[raw.kind] ?? "graph";
    const at = raw.message ?? null;
    const reply = at === null ? null : messages[at];
    return {
      id: raw.seq, parent: null, kind,
      plain: kind === "model" ? "model call" : kind === "tool" ? toolName(raw.name) : KINDS[kind].word,
      code: raw.name,
      seconds: raw.ms / 1000,
      tokensIn: raw.input_tokens, tokensOut: raw.output_tokens,
      status: raw.outcome, error: raw.error ?? null,
      input() {
        if (kind !== "model" && kind !== "tool") return [];
        if (!reply) return [{ note: "Not kept. The run log has only this step's time and how it ended." }];
        return kind === "model" ? [{ talk: messages.slice(0, at) }] : [argsItem(callFor(messages, at)?.args)];
      },
      output() {
        if (reply) return [{ talk: [reply], whole: true, reply: kind === "model" }];
        if (raw.problems?.length) return [{ list: raw.problems }];
        return [{ note: raw.error ? "Nothing came back. The step failed." : "Nothing more was kept for this step." }];
      },
    };
  });
  const rebuilt = trace.run.rebuilt ?? null;
  const from = trace.source === "none" ? ["Only the run log's rows are left of this run."] : rebuilt ? ["Rebuilt from the saved draft."] : ["The whole conversation, as my laptop saved it when the run ended. The step times are the run log's."];
  return { project: "spec-rl", source: trace.source, tree: false, run: specRun(trace), steps, note: rebuilt, from };
}

// --- Kind 3: a fresh spec-rl run, read back from LangSmith. ---
// `steps` is LangSmith's tree, top down. A step's `parent` is the place of its parent in the list,
// its time is `ms`, and its `inputs` and `outputs` are as LangSmith holds them.
function readFresh(trace) {
  const steps = trace.steps.map((step, at) => treeStep(step, { id: at, parent: step.parent ?? null, seconds: step.ms / 1000, status: null, message: fromLangChain }));
  // LangSmith's clock for the run starts before the agent does. How long before is worked out
  // from the two start times, so the run's time and the agent's time can be told apart.
  const inside = trace.steps.findIndex((step) => step.parent === 0);
  if (steps[0]?.kind === "run" && inside > 0) steps[0].wait = (new Date(trace.steps[inside].started_at) - new Date(trace.steps[0].started_at)) / 1000;
  const from = ["A copy of what LangSmith, a tracing service, kept of this run, its step times too."];
  const example = Boolean(trace.run.fresh);
  return { project: "spec-rl", source: trace.source, tree: true, run: specRun(trace), steps, from, example };
}

// ---------------------------------------------------------------------------------------------
// Drawing: the head, the steps, the chosen step.
// ---------------------------------------------------------------------------------------------

// The viewer for one trace file, as one element. See readTrace for `file` and `shown`.
// `foot: false` leaves out the small lines about the source, for a place that says them itself.
export function drawTrace(trace, options = {}) {
  return drawModel(readTrace(trace, options), options);
}

export function drawModel(model, { foot = true } = {}) {
  return el("div", { class: "v-traces trace-viewer", "data-source": model.source, "data-project": model.project }, drawHead(model, foot), drawSteps(model));
}

// Where the measured runs are listed, page by page. Worked out from this file's own address, so it is right from every page.
const SCORED_RUNS = new URL("../../projects/spec-rl/data/#pages", import.meta.url).href;

// A button that opens a block under it. The block is built when it is first opened.
function reveal(label, build) {
  const block = el("div", { class: "revealed", hidden: true });
  const button = el("button", { type: "button", class: "more", "aria-expanded": "false" });
  const set = (open) => {
    if (open && !block.hasChildNodes()) block.append(...[build()].flat());
    block.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    button.replaceChildren(label, icon(open ? "chevron-up" : "chevron-down"));
  };
  button.addEventListener("click", () => set(block.hidden));
  set(false);
  return [button, block];
}

// --- The head of the run: the answer first, then the facts, then where it all came from. ---
// The head stays short. What only some readers want sits behind a button each: the mistakes,
// the masked places, and the file with the task and the batch ("Where this comes from").
function drawHead(model, foot) {
  const run = model.run;
  const answer = run.grades.length
    ? run.grades.map((grade, index) => drawGrade(grade, index, run.grades.length > 1))
    : run.writer
      ? el("p", { class: "grade-line" }, el("span", { class: "verdict" }, state(run.ended.end_kind, run.ended.end_kind === "saved" ? "Saved" : "Refused")), el("span", { class: "quiet", text: run.ended.end_kind === "saved" ? "The tips were saved." : "The tips were not saved." }))
      : el("div", { class: "tallies" }, tally(model, "model"), tally(model, "tool"));

  const total = Object.values(model.masked).reduce((sum, places) => sum + places, 0);
  const [maskedButton, maskedBlock] = total ? reveal(`${count(total)} ${total === 1 ? "place" : "places"} masked: ${maskedKinds(model.masked)}`, () => drawMasked(model)) : [null, null];
  const [fromButton, fromBlock] = foot ? reveal("Where this comes from", () => drawSource(model)) : [null, null];

  return el(
    "header",
    { class: "run-head" },
    el("div", { class: "run-answer" }, answer),
    el("dl", { class: "run-facts" }, runFacts(model).map(([name, value]) => el("div", { class: "fact" }, el("dt", {}, name), el("dd", {}, value)))),
    model.note ? el("p", { class: "run-note" }, icon("info"), el("span", { text: model.note })) : null,
    foot || maskedButton
      ? el(
          "div",
          { class: "run-from" },
          foot && model.example ? el("p", {}, "An example run. It is not one of ", el("a", { href: SCORED_RUNS, text: "the runs behind the score" }), ".") : null,
          maskedButton,
          fromButton,
          foot && model.page ? el("a", { href: model.page, text: "Open this trace on its own page" }) : null,
        )
      : null,
    maskedBlock,
    fromBlock,
  );
}

// How many model calls, or tool calls, the run has made so far.
function tally(model, kind) {
  const made = model.shown.filter((step) => step.kind === kind).length;
  return el("p", { class: "tally" }, mark(kind), el("span", { class: "answer-figure", text: count(made) }), el("span", { class: "answer-words", text: made === 1 ? KINDS[kind].word : `${KINDS[kind].word}s` }));
}

// LangSmith's tree also counts the run itself and the steps of the agent's graph that sit around
// the calls. So its count of steps is larger than the run's own: this says how the two fit.
function treeCount(model) {
  const calls = model.shown.filter((step) => step.kind === "model" || step.kind === "tool").length;
  const others = model.shown.length - calls;
  return `${count(model.shown.length)}: the ${count(calls)} ${calls === 1 ? "call" : "calls"}, and ${count(others)} ${others === 1 ? "step" : "steps"} of the agent's graph around them`;
}

// One grade: passed or not, the rule it was judged by, the mistakes behind a click, and how near
// the spec was (F1). Precision and recall, the two halves of F1, are with the mistakes: a spec
// that passed has 1 for both. A run can have a second grade, where the same spec was graded
// again with a corrected key.
// `showKey` is true where a run has two grades: the name of the key tells them apart. With one
// grade the key's name is in "Where this comes from".
function drawGrade(grade, index, showKey) {
  const mistakes = grade.mistakes ?? [];
  const [button, block] = mistakes.length ? reveal(`${count(mistakes.length)} ${mistakes.length === 1 ? "mistake" : "mistakes"}`, () => drawMistakes(grade)) : [null, null];
  return el(
    "div",
    { class: index ? "grade again" : "grade" },
    el(
      "p",
      { class: "grade-line" },
      index ? el("span", { class: "grade-again" }, "Graded again, against the answer key ", el("code", { class: "code-name", text: grade.key }), ":") : null,
      el("span", { class: "verdict" }, state(grade.passed ? "ok" : "error", grade.passed ? "Passed" : "Did not pass")),
      // What was passed or not: the answer key, and all of it. "Accepted", further down, is another thing: code's own checks.
      index ? null : el("span", { class: "grade-against" }, grade.passed ? "every fact matches the " : "every fact must match the ", term("answer-key", "answer key"), showKey ? [" ", el("code", { class: "code-name", text: grade.key })] : null),
      grade.f1 === null
        ? el("span", { class: "quiet", text: "The run gave no spec to grade." })
        : el("span", { class: "f1" }, el("span", { class: "grade-name" }, "how near: ", index ? "F1" : term("f1", "F1")), el("span", { class: "f1-figure", text: grade.f1.toFixed(3) })),
      grade.contract_tests ? el("span", { class: "grade-part" }, `${count(grade.contract_passed)} of ${count(grade.contract_tests)}`, el("span", { class: "grade-name after", text: "contract tests passed" })) : null,
      button,
    ),
    block,
  );
}

// The mistakes of a grade: the fact, what the key says, what the spec says. Then the two halves of F1.
function drawMistakes({ mistakes, precision, recall }) {
  const say = (value) => (value === null || value === undefined ? el("span", { class: "quiet", text: "nothing" }) : Array.isArray(value) ? value.join(", ") : String(value));
  const signs = { missing: "minus", extra: "plus", wrong: "x" };
  return [
    el(
      "div",
      { class: "mistakes", tabindex: "0" },
      el(
        "table",
        {},
        el("thead", {}, el("tr", {}, ["kind", "fact", "the answer key says", "the spec says"].map((word) => el("th", { scope: "col", text: word })))),
        el("tbody", {}, mistakes.map((one) => el("tr", {}, el("td", { class: "mistake-kind" }, icon(signs[one.kind] ?? "circle"), one.kind), el("td", { text: one.fact }), el("td", {}, say(one.key)), el("td", {}, say(one.spec))))),
      ),
    ),
    el("p", { class: "quiet mistakes-words", text: "Missing: the key has it and the spec does not. Extra: the spec has it and the key does not. Wrong: both have it, with different values." }),
    precision === null || precision === undefined ? null : el("p", { class: "quiet mistakes-words" }, term("precision-recall", "Precision"), ` ${precision.toFixed(3)}: how much of what the spec says is right. Recall ${recall.toFixed(3)}: how much of the key it found.`),
  ];
}

// Did code accept the spec, and was it then graded against an answer key as well?
const isGradedToo = (run) => run.ended?.end_kind === "accepted" && (run.grades ?? []).some((grade) => grade.f1 !== null);

// The facts of the run, as pairs of a name and a value.
function runFacts(model) {
  const run = model.run;
  const rows = [["model", run.model.scripted ? [term("scripted-model", run.model.plain), named("", run.model.code)] : named(run.model.plain, run.model.code)]];
  if (model.project === "harness") return [...rows, ["run", String(run.number)], model.tree ? ["steps in LangSmith's tree", treeCount(model)] : null].filter(Boolean);

  const page = run.page;
  if (page) {
    // A real page is read from a copy on my laptop, so the task's address is a local one.
    const fields = { 2: "one field", 3: "two fields" }[page.version];
    const copy = page.kind !== "real" ? null : `my saved copy, on my laptop${fields ? `, with ${fields} changed by me${model.edit ? `${page.version > 2 ? ", the last one" : ""}: ${model.edit}` : ""}` : ""}`;
    rows.push([
      "page",
      [
        // The page's code name is in "Where this comes from".
        page.kind === "real" ? page.vendor : term("generated-pages", "a generated page"),
        copy ? el("span", { class: "quiet", text: copy }) : null,
        // The vendor's own public page. A link to another website opens in a new tab.
        /^https:\/\//.test(page.docs_url ?? "") ? el("a", { class: "out-link", href: page.docs_url, target: "_blank", rel: "noopener" }, "the vendor's page", icon("external-link")) : null,
      ],
    ]);
  }
  if (run.rules) rows.push([term("rule-set", "rule set"), named("my rules", run.rules)]);
  if (!run.writer) {
    const notes = run.notes;
    const plain = !notes ? "none" : notes.startsWith("tips_and_values") ? "tips and values" : notes.startsWith("tips") ? "tips" : notes === "full" ? "the field list" : notes;
    rows.push([[term("notes"), " in the prompt"], plain === "tips" ? [term("tips"), named("", notes)] : named(plain, notes)]);
    if (run.ended) {
      // "Accepted" is code's own checks on the spec that was handed in. It is not the grade above.
      const how = run.ended.end_kind === "accepted" ? el("span", { class: "state state-ok" }, icon(LOOKS.ok), term("accepted")) : state(run.ended.end_kind);
      // Beside a grade, the words say how the two checks differ. The run log's own words are then in "Where this comes from".
      const words = isGradedToo(run) ? "well formed, then graded as above" : run.ended.end_reason;
      rows.push(["how the run ended", [how, words ? el("span", { class: "quiet", text: words }) : null]]);
    }
  }
  rows.push([run.writer ? "time" : "the agent's time", seconds(run.seconds)], ["model calls", count(run.calls)]);
  rows.push(["tokens in, out", [count(run.tokensIn), el("span", { class: "sr-only", text: " in, " }), icon("arrow-right"), count(run.tokensOut), el("span", { class: "sr-only", text: " out" })]]);
  rows.push(["cost of this run", run.cost === 0 ? ["$0", el("span", { class: "quiet" }, term("local-model", "a local model"))] : dollars(run.cost)]);
  return rows;
}

// The masked places, by rule, in plain words.
function drawMasked(model) {
  const rows = Object.entries(model.masked).sort((a, b) => b[1] - a[1]);
  return el(
    "div",
    { class: "masked-list" },
    el("ul", {}, rows.map(([rule, places]) => el("li", {}, el("span", { class: "masked-count", text: count(places) }), el("span", {}, named(MASKS[rule] ?? rule.replaceAll("_", " "), rule))))),
    model.source === "langsmith" ? el("p", { class: "quiet", text: "LangSmith repeats the conversation in every step, so one page counts as many masked places." }) : null,
  );
}

// Where this comes from: the file, the task that ran it and its date, the batch, the answer
// key, and the results on this site that count this run. The raw names live here.
function drawSource(model) {
  const run = model.run;
  const used = (run.usedBy ?? []).map((one) => `${one.file} (${[one.part, one.as].filter(Boolean).join(", ")})`);
  const keys = [...new Set((run.grades ?? []).map((grade) => grade.key))];
  const rows = [
    model.file ? ["file", el("a", { href: dataUrl(model.file), text: `data/${model.file}` })] : null,
    run.page ? ["page", el("code", { text: run.page.id })] : null,
    isGradedToo(run) && run.ended.end_reason ? ["run log", `${run.ended.end_kind}: ${run.ended.end_reason}`] : null,
    run.task ? ["task", run.task] : null,
    run.date ? ["date", run.date] : null,
    run.batch ? [term("batch"), el("code", { text: run.batch })] : null,
    keys.length ? ["answer key", keys.map((key) => el("code", { text: key }))] : null,
    used.length ? ["counted by", used.join(" and ")] : null,
  ];
  return el("div", { class: "run-source" }, model.from.length ? el("p", { text: model.from.join(" ") }) : null, el("dl", {}, rows.filter(Boolean).map(([name, value]) => el("div", {}, el("dt", {}, name), el("dd", {}, value)))));
}

// --- The steps: the tree or the list on the left, the chosen step on the right. ---
function drawSteps(model) {
  const { shown, masked } = model;
  // The small words that stand in for a masked thing inside a text, for this trace.
  const words = [model.project === "harness" ? "\\[REDACTED\\]" : null, masked.keys ? "\\(hidden\\)" : null, masked.paths ? "\\(path\\)" : null, masked.emails ? "\\(email\\)" : null].filter(Boolean);
  const mask = words.length ? new RegExp(`(${words.join("|")})`) : null;

  // No conversation: say why. The run log's steps still show.
  const empty = model.noTrace
    ? el("div", { class: "no-talk" }, el("span", { class: "no-talk-mark", "aria-hidden": "true" }, icon("message-square")), el("p", { class: "no-talk-title", text: "No conversation was kept" }), el("p", { class: "no-talk-words", text: model.noTrace }))
    : null;
  if (!shown.length) return el("div", { class: "trace" }, empty ?? el("p", { class: "quiet", text: "This trace has no steps." }));

  const byId = new Map(model.steps.map((step) => [step.id, step]));
  const ended = new Set(shown.map((step) => step.id));
  // A step that has not ended, but holds one that has, is still running. It gets a quiet row.
  const running = new Set();
  for (const step of shown) {
    for (let up = step.parent; up !== null; up = byId.get(up).parent) if (!ended.has(up)) running.add(up);
  }
  const rows = model.steps.filter((step) => ended.has(step.id) || running.has(step.id));
  const placeOf = new Map(rows.map((step, at) => [step.id, at]));

  // The thin lines of the tree, for one row: one piece for each step it sits inside.
  // "tee" and "elbow" join the row to the line of its parent. "pipe" passes a line down to a later row.
  const lines = (step) => {
    const pieces = [];
    for (let one = step; one.parent !== null; one = byId.get(one.parent)) {
      const isLast = !rows.some((other) => other.parent === one.parent && placeOf.get(other.id) > placeOf.get(one.id));
      pieces.unshift(one === step ? (isLast ? "elbow" : "tee") : isLast ? "blank" : "pipe");
    }
    return pieces.map((piece) => el("span", { class: `limb ${piece}`, "aria-hidden": "true" }));
  };

  // Every bar is drawn on one scale: the longest finished step is the full width.
  const longest = Math.max(...shown.map((step) => step.seconds ?? 0));
  const buttons = [];
  const rowOf = (step) => {
    // Only a tool shows its code name in a row. The others ("ChatAnthropic", "route_after_agent") say nothing there, so theirs is in the step's head.
    const name = el("span", { class: "row-name" }, lines(step), mark(step.kind), el("span", { class: "row-words" }, step.kind === "tool" ? named(step.plain, step.code) : step.plain));
    if (running.has(step.id)) return el("div", { class: `row kind-${step.kind} is-running` }, name, el("span", { class: "state state-working" }, icon("loader"), "still running"));
    const button = el(
      "button",
      { type: "button", class: `row kind-${step.kind}${step.error ? " has-error" : ""}` },
      name,
      el(
        "span",
        { class: "row-size" },
        step.seconds === null ? null : el("span", { class: "row-time" }, timeBar(step, longest), seconds(step.seconds)),
        step.tokensIn === null || step.tokensIn === undefined
          ? null
          : el("span", { class: "row-tokens" }, count(step.tokensIn), el("span", { class: "sr-only", text: " tokens in, " }), icon("arrow-right"), count(step.tokensOut), el("span", { class: "sr-only", text: " tokens out" })),
        step.error ? el("span", { class: "row-failed" }, icon("circle-x"), "failed") : null,
      ),
    );
    buttons.push(button);
    return button;
  };
  const tree = el("div", { class: "tree", role: "group", "aria-label": "The steps of this run" }, rows.map(rowOf));

  const chosenName = el("span", { class: "tree-chosen" });
  const summary = el("summary", {}, icon("list-tree"), chosenName, icon("chevron-down", "chevron"));
  const treeHead = el("p", { class: "tree-head", "aria-hidden": "true" }, el("span", { text: "step" }), el("span", {}, longest ? "time" : null, el("small", { text: "tokens in, out" })));
  const treeBox = el("details", { class: "tree-box", open: wide.matches }, summary, treeHead, tree);
  const stepPlace = el("div", { class: "step-place" });

  let byHand = false; // the first choice is made by the script, the later ones by the visitor
  chooser(buttons, Math.max(shown.indexOf(model.best), 0), (index) => {
    const step = shown[index];
    chosenName.replaceChildren(el("span", { class: "quiet", text: `step ${index + 1} of ${shown.length}: ` }), step.plain);
    // The Tab key stops at the chosen row only. The arrow keys move between the rows.
    buttons.forEach((button, i) => button.setAttribute("tabindex", i === index ? "0" : "-1"));
    const walk = (by, label, sign) => {
      const button = el("button", { type: "button", class: "walk", disabled: !buttons[index + by] }, icon(sign), label);
      button.addEventListener("click", () => buttons[index + by].click());
      return button;
    };
    // Only the chosen step is drawn. Under it, on a phone: previous and next, so the run can be read step by step.
    stepPlace.replaceChildren(drawStep(model, step, longest, mask), el("nav", { class: "step-walk", "aria-label": "Move through the steps" }, walk(-1, "Previous step", "arrow-up"), walk(1, "Next step", "arrow-down")));
    if (!byHand) return;
    if (wide.matches) buttons[index].scrollIntoView({ block: "nearest" });
    else {
      // On a phone the list closes, and the chosen step shows under its summary line.
      treeBox.open = false;
      summary.focus();
      summary.scrollIntoView({ block: "nearest" });
    }
    stepPlace.firstChild.firstChild.scrollIntoView({ block: "nearest" });
  });
  byHand = true;

  return el("div", { class: model.tree ? "trace" : "trace is-flat" }, treeBox, el("div", { class: "step-side" }, empty, stepPlace));
}

// A step's time as a bar, on the scale of the longest step.
const timeBar = (step, longest) => el("span", { class: "bar" }, el("span", { class: "bar-fill", style: `width: ${share(step.seconds, longest)}` }));

// The kinds of step whose code name is the trace's own name for it, not a name of mine.
const OWN_NAME = new Set(["run", "model"]);

// What a step is, in a few words. A word a reader may not know can be pressed.
function stepIs(model, step) {
  const run = model.run;
  if (step.kind === "model") return run.model.scripted ? ["model call to ", term("scripted-model", run.model.plain), ": a script answers, not an AI"] : ["model call to ", named(run.model.plain, run.model.code)];
  if (step.kind === "run" && step.byRoutine) return ["one run of the agent, started by the ", term("repair-routine")];
  if (step.kind === "run" && run.repeat) return ["one run of the agent: ", term("repeat"), ` ${count(run.repeat)} of this page`];
  if (step.code === "LangGraph") return ["the agent's graph, built with ", term("langgraph")];
  if (step.kind === "check") return ["a rule of my ", term("rule-set", "rule set"), ": code steps in and sends the model a note"];
  return KINDS[step.kind].word;
}

// The chosen step: its name and its sizes, then what went in and what came out.
function drawStep(model, step, longest, mask) {
  const hasTokens = step.tokensIn !== null && step.tokensIn !== undefined;
  const tokens = hasTokens ? step.tokensIn + step.tokensOut : 0;
  const ownName = OWN_NAME.has(step.kind) && step.code && step.code !== model.run.model.code;
  const facts = [
    el("li", {}, stepIs(model, step)),
    // A model call says where it was sent. LangChain's own name for that is small beside it.
    ownName ? el("li", {}, SENT_THROUGH[step.code] ? ["sent through ", term(...SENT_THROUGH[step.code])] : "in the trace as", " ", el("code", { class: "code-name", text: step.code })) : null,
    step.wait ? el("li", { text: `the agent starts ${seconds(step.wait)} in` }) : null,
    step.seconds === null ? null : el("li", { class: "fact-size" }, timeBar(step, longest), seconds(step.seconds)),
    hasTokens
      ? el(
          "li",
          { class: "fact-size" },
          `${count(step.tokensIn)} tokens in`,
          el("span", { class: "bar two" }, el("span", { class: "bar-in", style: `width: ${share(step.tokensIn, tokens)}` }), el("span", { class: "bar-out", style: `width: ${share(step.tokensOut, tokens)}` })),
          `${count(step.tokensOut)} out`,
        )
      : null,
  ];
  const [plainIn, outWords] = KINDS[step.kind].io;
  const input = step.input().filter(Boolean);
  // From its second call on, a model is sent the whole conversation once more. LangSmith's copy shows whether its thinking went along.
  const before = step.kind === "model" ? (input[0]?.talk ?? []).filter((message) => message.role === "model") : [];
  const thought = model.source === "langsmith" && before.some((message) => message.thinking);
  const inWords = before.length ? `the whole conversation so far, sent again${thought ? ", its thinking too" : ""}` : plainIn;
  const output = step.output().filter(Boolean);
  const part = (title, about, items) => el("section", { class: `io io-${title.toLowerCase()}` }, el("h4", {}, title, el("span", { class: "io-words", text: about })), items.map((item) => drawItem(item, mask, model.run)));

  return el(
    "article",
    { class: `trace-step kind-${step.kind}` },
    el("header", { class: "step-head" }, el("h3", {}, mark(step.kind), el("span", {}, OWN_NAME.has(step.kind) ? step.plain : named(step.plain, step.code)), step.status ? state(step.status) : null), el("ul", { class: "facts" }, facts)),
    step.error ? el("p", { class: "step-error" }, icon("circle-x"), el("span", { text: step.error })) : null,
    input.length ? part("Input", inWords, input) : null,
    part("Output", outWords, output),
  );
}

// One item of a step's content. The kinds of item are listed above readTrace.
// `run` is the head's run: the conversation names a scripted model as one, and says where the lines of the rule set are.
function drawItem(item, mask, run = null) {
  if (item.talk) return conversation(item.talk, { whole: item.whole, reply: item.reply, mask, run });
  if (item.args) return [el("p", { class: "field-name", text: Object.keys(item.args).join(", ") }), argsBox(item.args)];
  if (item.fields) return fields(item.fields, mask, run);
  if (item.chose) return el("p", { class: "chose" }, icon("corner-down-right"), el("strong", {}, named(graphName(item.chose), item.chose)));
  if (item.list) return el("ul", { class: "sent-back" }, item.list.map((one) => el("li", {}, masked(one, mask))));
  if (item.beside) {
    const [box, more] = clip(JSON.stringify(item.beside, null, 2), (text) => jsonBox(text, mask));
    return el("div", { class: "long-field" }, el("p", { class: "field-name" }, "kept beside the result", more), box);
  }
  return el("p", { class: "quiet", text: item.note });
}

// ---------------------------------------------------------------------------------------------
// Texts: masked notes, boxes, and long texts that start short.
// ---------------------------------------------------------------------------------------------

// A whole line the export wrote in place of something: a masked page text, a line of a page, an
// answer key, a conversation given as its length, an answer that was not kept.
const MASKED_LINE = /^\((?:page text not shown|a line that repeats the page's words is not shown|not shown|the conversation so far|the answer was not kept): .*\)$/;

// A text as it is, with every masked place wrapped so the stylesheet can show it as a quiet note.
// `mask` finds the small words that stand in for a masked thing in this trace: "(hidden)", "(email)".
function masked(text, mask) {
  if (!text.includes("(") && !text.includes("[")) return [text];
  const parts = [];
  const lines = text.split("\n");
  lines.forEach((line, at) => {
    const end = at < lines.length - 1 ? "\n" : "";
    if (MASKED_LINE.test(line.trim())) parts.push(el("span", { class: "masked" }, linked(line)), end);
    else if (mask?.test(line)) parts.push(...line.split(mask).map((piece, i) => (i % 2 ? el("span", { class: "masked-word", text: piece }) : piece)), end);
    else parts.push(line + end);
  });
  return parts;
}

// A masked line names the vendor's own public page. That address becomes a link, so the page
// the model read can be looked at where it lives. A link to another website opens in a new tab.
function linked(line) {
  const [before, address, after] = line.split(/(https:\/\/[^\s)]+)/);
  return address ? [before, el("a", { href: address, target: "_blank", rel: "noopener", text: address }), after] : line;
}

// "127.0.0.1" is the address a computer uses for itself. The first one in a text can be pressed for that line.
function withLocal(pieces) {
  const at = pieces.findIndex((piece) => typeof piece === "string" && piece.includes("127.0.0.1"));
  if (at < 0) return pieces;
  const [before, ...rest] = pieces[at].split("127.0.0.1");
  return [...pieces.slice(0, at), before, term("this-computer", "127.0.0.1"), rest.join("127.0.0.1"), ...pieces.slice(at + 1)];
}

// A text in a box that scrolls, and the same for formatted JSON.
const textBox = (text, mask) => el("pre", { class: "code text", tabindex: "0" }, masked(text, mask));
const jsonBox = (text, mask) => el("pre", { class: "code json", tabindex: "0" }, masked(text, mask));

// A long text starts as its first lines, and comes with a button that shows all of it.
// `make(text)` builds the box. The whole box is built only when the button is pressed.
// It gives back [the place of the box, the button]. The button goes on the line above the box.
function clip(text, make, whole = false) {
  const lines = text.trimEnd().split("\n");
  if (whole || (lines.length <= 4 && text.length <= 240)) return [make(text), null];
  const place = el("div", { class: "clip" });
  const button = el("button", { type: "button", class: "more", "aria-expanded": "false" });
  const set = (open) => {
    const box = make(open ? text : lines.slice(0, 6).join("\n").slice(0, 700));
    box.classList.toggle("clipped", !open);
    place.replaceChildren(box);
    button.setAttribute("aria-expanded", String(open));
    button.replaceChildren(open ? "Show less" : lines.length > 1 ? `Show all ${count(lines.length)} lines` : "Show all of it", icon(open ? "chevron-up" : "chevron-down"));
  };
  button.addEventListener("click", () => set(button.getAttribute("aria-expanded") !== "true"));
  set(false);
  return [place, button];
}

// What a tool was passed, as formatted data. A spec shows as YAML.
const isSpec = (args) => Object.keys(args).join() === "yaml" && typeof args.yaml === "string";
const argsBox = (args) => (isSpec(args) ? yamlBlock(args.yaml) : jsonBox(JSON.stringify(args, null, 2)));
const argsClip = (args, whole) => (isSpec(args) ? clip(args.yaml, (text) => yamlBlock(text), whole) : clip(JSON.stringify(args, null, 2), (text) => jsonBox(text), whole));

// ---------------------------------------------------------------------------------------------
// A conversation, and the agent's state.
// ---------------------------------------------------------------------------------------------

// A list of messages, as a conversation. The model speaks from the right, filled. Everything it
// was sent sits on the left, outlined. A tool result sits right under the call it answers.
// A role has a plain name and its sign. The names the model's own API has for them ("system",
// "user") are in the line of the first label (terms.js: "message").
const ROLES = { system: ["My instructions", "scroll-text"], user: ["The task", "message-square"], model: ["The model", "sparkles"], tool: ["Tool result", "wrench"] };
// What this tool gives back is the text of the vendor's docs page: a thing of the outside world. Its message carries that world's hue.
const READS_THE_OUTSIDE = new Set(["fetch_page"]);

function conversation(messages, { whole = false, reply = false, mask = null, run = null } = {}) {
  const rules = run?.rules ?? null;
  const draw = (message, at) => {
    const [name, sign] = ROLES[message.role] ?? [message.role, "message-square"];
    // Where a script answered in place of a model, the speaker is named as that.
    const who = message.role === "model" && run?.model.scripted ? "The scripted model" : name;
    // The first label of a conversation can be pressed: its line says what the four kinds of message are.
    const speaker = [icon(sign), el("span", { class: "speaker-name" }, at === 0 && !reply ? term("message", who) : who)];
    const calls = message.calls ?? [];
    const said = message.text ?? "";
    const short = said.length <= 200 && said.split("\n").length <= 4;
    // The task names the page by its address on my own laptop.
    const [text, more] = !said ? [null, null] : short ? [el("p", { class: "words" }, message.role === "user" ? withLocal(masked(said, mask)) : masked(said, mask)), null] : clip(said, (part) => textBox(part, mask), whole);
    // The lines a rule set adds to my instructions sit under "Extra instructions:".
    const extra = message.role === "system" && rules && said.includes("Extra instructions:") ? el("span", { class: "speaker-tool" }, 'its "Extra instructions" are lines of ', term("rule-set", "rule set"), " ", el("code", { class: "code-name", text: rules })) : null;
    // What the model thought before it answered, where it gave that. It can be very long, so it always starts short.
    const [thought, moreThought] = message.thinking ? clip(message.thinking, (part) => textBox(part, mask)) : [null, null];
    const answersCall = message.role === "tool" && at > 0 && messages[at - 1].role !== "system" && messages[at - 1].role !== "user";
    const classes = ["message", `from-${message.role}`, READS_THE_OUTSIDE.has(message.tool) ? "from-outside" : "", answersCall ? "answers-call" : "", reply ? "reply" : ""];
    return el(
      "div",
      { class: classes.filter(Boolean).join(" ") },
      // A model's message with no text is only its calls. Then the first call's line starts with "Model": "Model calls check the spec".
      said || thought || !calls.length
        ? el("p", { class: "speaker" }, speaker, message.tool ? el("span", { class: "speaker-tool" }, named(`of ${toolName(message.tool)}`, message.tool)) : null, extra, message.status ? state(message.status) : null, thought ? null : more)
        : null,
      thought ? el("div", { class: "thinking" }, el("p", { class: "thinking-name" }, icon("brain"), "Thinking", moreThought), thought) : null,
      thought && more ? el("p", { class: "said-name" }, "Answer", more) : null,
      text,
      calls.map((call, index) => drawCall(call, calls.slice(0, index), whole, said || thought ? null : speaker)),
      !said && !thought && !calls.length ? el("p", { class: "quiet", text: "No text." }) : null,
    );
  };
  return el("div", { class: "talk" }, messages.map(draw));
}

// A tool call inside a model's message: "calls check the spec", then what it passed.
// `speaker` is who calls, where this line is the first of the message.
function drawCall(call, earlier, whole, speaker) {
  const names = Object.keys(call.args ?? {});
  const line = [earlier.length || !speaker ? [icon("corner-down-right", "and"), earlier.length ? "and calls " : "calls "] : [speaker, "calls "], el("strong", {}, named(toolName(call.name), call.name))];
  const quiet = (...said) => el("span", { class: "quiet" }, said);
  if (!names.length) return el("div", { class: "tool-call" }, el("p", { class: "tool-call-name" }, line, quiet("with no arguments")));
  // Two calls in one message often pass the very same spec. It is shown once.
  const same = earlier.find((other) => JSON.stringify(other.args) === JSON.stringify(call.args));
  if (same) return el("div", { class: "tool-call" }, el("p", { class: "tool-call-name" }, line, quiet(`with the same ${names.join(", ")} as its call to `, named(toolName(same.name), same.name))));
  const [box, more] = argsClip(call.args, whole);
  return el("div", { class: "tool-call" }, el("p", { class: "tool-call-name" }, line, quiet(`with ${names.join(", ")}`), more), box);
}

// The agent's state, or any record: a tidy list of its fields. The conversation comes first,
// short values sit in a ledger, long ones get a box each, and the fields with nothing in them
// are named in one line.
function fields(record, mask, run = null) {
  const short = [];
  const long = [];
  const empty = [];
  let talk = null;
  for (const [name, value] of Object.entries(record)) {
    const json = typeof value === "object" && value !== null ? (Array.isArray(value) && value.every((one) => typeof one === "string") ? value.join(", ") : JSON.stringify(value)) : null;
    if (value === "" || value === null) empty.push(name);
    else if (Array.isArray(value) && value[0]?.role) talk = [el("p", { class: "field-name", text: name }), conversation(value, { mask, run })];
    else if (typeof value === "string" && name.endsWith("yaml")) long.push([name, ...clip(value, (text) => yamlBlock(text))]);
    else if (typeof value === "string" && value.includes("\n")) long.push([name, ...clip(value, (text) => textBox(text, mask))]);
    else if (json !== null && json.length > 120) long.push([name, ...clip(JSON.stringify(value, null, 2), (text) => jsonBox(text, mask))]);
    else short.push([name, json ?? String(value)]);
  }
  return [
    talk,
    short.length ? el("dl", { class: "fields" }, short.map(([name, value]) => el("div", { class: name.length + value.length > 40 ? "field wide" : "field" }, el("dt", { text: name }), el("dd", {}, masked(value, mask))))) : null,
    long.map(([name, box, more]) => el("div", { class: "long-field" }, el("p", { class: "field-name" }, name, more), box)),
    empty.length ? el("p", { class: "empty-fields" }, el("span", { text: `${count(empty.length)} with nothing in them: ` }), empty.join(", ")) : null,
  ];
}
