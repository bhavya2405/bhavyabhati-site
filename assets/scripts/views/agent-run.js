// The view "agent-run", for the part "agent". The question: "What did the agent do, in order?"
//
// The picture is one strip of blocks, left to right: the model asks for the page, code fetches
// it, the model writes the spec, code checks it, code accepts it. The verbs are the ones of the
// tour's step keys. A block is as wide as its step took, and says who did it: the model, or code.
// The code name of a step ("llm_call") is shown once, with the chosen step, and named as one. A block is a button: the chosen one shows, under the strip, what went into that
// step and what came out of it.
//
// What differs from scene to scene:
// - Several runs, by several models: one tab per run, grouped by repair. A tab names the run's
//   model, and says so when the model is scripted. A group says how its API test ended.
// - Something code did to keep the run on its rails: a reminder to submit, a spec refused by
//   code, a tool call refused, an argument code ignored, a security event. Such a step is
//   marked on the strip, and the run log's own sentence for it stands above the strip, right
//   under the answer. A run with a security event says so in its answer.
// - A run that was given notes from an earlier repair says so, and the notes can be read.
//
// Words a reader may not know (a tool, tokens, accepted, a security event and its code name)
// can be pressed for their one line. The lines are in ../terms.js, the same for every page.
//
// Where the data comes from:
// - The steps, their times, tokens and cost: the run's file (runs/run-<id>.json).
// - What a model call was sent and what it answered: the run's trace (traces/run-<id>.json).
//   The model calls of the trace are in the same order as the "llm_call" steps of the run.
//   A trace kept only as a local copy has the messages and no steps: there the n-th reply of
//   the model is the n-th model call, and everything before it is what that call was sent.
// - The sentence for a marked step: the recording's own events (recording.json, `events`), or
//   the step's own fields in the run's file.
// - The approved servers of a run: the first step of its trace (`api_origins`).
//
// Front-end ideas used here, in plain words:
// - A "custom property" is a value given to one element under a name that starts with two
//   dashes: block.style.setProperty("--grow", 80). The stylesheet reads it with var(--grow).
//   So the script only says how long a step took, and the stylesheet decides how to draw it:
//   as the block's width on a desktop, as the length of a bar on a phone.
// - `replaceChildren` empties an element and puts new children in it. Choosing a run, a step
//   or a message draws that part again, from the same records.
// - <details> is the browser's own fold. Its <summary> line opens and closes it.
// - A button with the attribute `data-opens="how"` is a way to the foot of the pop-up: the
//   frame (../inside.js) opens "How this part works" when it is pressed.

import { count, dollars, el, seconds } from "../dom.js";
import { icon } from "../icons.js";
import { term } from "../terms.js";
import { chooser, jsonBlock, modelDid, named, nth, record, textBlock, toolName, yamlBlock } from "./shared.js";

// The page with every kind of alert card, one for each kind of security event among them. This
// file is in assets/scripts/views/, so the site's top is three folders up.
const ALL_CARDS = new URL("../../../projects/agent-ops-harness/failures/#cards", import.meta.url).href;

// The icon of a step. A model call and each tool have their own.
const TOOL_ICONS = { fetch_page: "globe", validate_spec: "list-checks", submit_spec: "send" };
const KIND_ICONS = { llm_call: "brain", tool_call: "wrench", reminder: "bell", security: "shield" };
const stepIcon = (step) => (step.kind === "tool_call" && TOOL_ICONS[step.name]) || KIND_ICONS[step.kind] || "circle-dot";

// A step that is neither a model call nor a tool call, in plain words.
const OTHER_STEPS = { reminder: "reminder", security: "security check" };
const plainName = (step, steps) => OTHER_STEPS[step.kind] ?? (step.kind === "llm_call" ? modelDid(steps, step) : toolName(step.name));

// The same on a block of the strip, after "the model" or "code": "asks for the page", "checks the
// spec". A submit that code took is "accepts the spec", one it sent back is "refuses the spec".
const TOOL_VERBS = { fetch_page: "fetches the page", validate_spec: "checks the spec" };
function blockName(step, steps) {
  if (step.outcome === "denied") return `refuses "${toolName(step.name)}"`;
  if (step.name === "submit_spec" && step.kind === "tool_call") return step.outcome === "rejected" ? "refuses the spec" : "accepts the spec";
  if (step.kind === "llm_call") return plainName(step, steps).replace(/^\w+/, (verb) => (verb === "reply" ? "replies" : `${verb}s`));
  return (step.kind === "tool_call" && TOOL_VERBS[step.name]) || { reminder: "sends a reminder", security: "runs a security check" }[step.kind] || plainName(step, steps);
}

// The code name of a step: the tool's own name, the record's word for a model call, or the name of the security event.
const codeName = (step) => (step.kind === "llm_call" ? step.kind : step.kind === "security" ? (step.security_event ?? step.name) : step.name);

// The word in ../terms.js for each of the agent's tools, and for the other kinds of step.
const TOOL_TERMS = { fetch_page: "fetch-page", validate_spec: "validate-spec", submit_spec: "submit-spec" };
const KIND_TERMS = { llm_call: "model-call", reminder: "reminder" };

// A step's plain name as a word that can be pressed, where ../terms.js has a line for it.
const pressableName = (step, steps) => {
  const id = step.kind === "tool_call" ? TOOL_TERMS[step.name] : KIND_TERMS[step.kind];
  return id ? term(id, plainName(step, steps)) : plainName(step, steps);
};

// What code can do inside a run to keep it on its rails. Each is a kind of event in the
// recording. The words and the states are the ones the map shows on the agent's tile.
// `term` is the word's id in ../terms.js, where it has one.
const MARKS = {
  reminder: { word: "reminded to submit", state: "waiting", icon: "bell", term: "reminder" },
  spec_rejected: { word: "spec refused by code", state: "failed", icon: "octagon-x" },
  tool_denied: { word: "tool call refused", state: "failed", icon: "ban" },
  ignored_by_code: { word: "ignored by code", state: "stopped", icon: "hand" },
  security: { word: "security event", state: "failed", icon: "shield", term: "security-event" },
};

// The marks a step carries, read from the step's own fields, in the order the run log tells them.
function markKindsOf(step) {
  const kinds = [];
  if (step.kind === "reminder") kinds.push("reminder");
  if (step.outcome === "rejected") kinds.push("spec_rejected");
  if (step.outcome === "denied") kinds.push("tool_denied");
  for (let n = 0; n < (step.ignored_arguments ?? []).length; n++) kinds.push("ignored_by_code");
  if (step.security_event) kinds.push("security");
  return kinds;
}

// The sentence for a mark when the recording has no event for it: the step's own fields.
function ownWords(step, kind) {
  if (kind === "ignored_by_code") return (step.ignored_arguments ?? []).map((one) => `${one.name}: ${one.value}`).join(", ");
  return step.error ?? (step.problems ?? []).join(". ") ?? "";
}

// A security event in the run's file is a code name (`security_event`) and a detail. The detail
// is a sentence for some events ("the spec named a server not on the API list ...") and one
// more code word for others ("key_like"). A sentence is shown as one. A code word joins the code name.
function securityWords(step) {
  const detail = step.security_detail ?? "";
  const isSentence = detail.includes(" ");
  return { words: isSentence ? `${capital(detail)}.` : "", code: [step.security_event, isSentence ? null : detail].filter(Boolean).join(": "), codeTerm: SECURITY_TERMS[step.security_event] };
}

// The word in ../terms.js for a security event's code name, where it has one. The code name can then be pressed.
const SECURITY_TERMS = { server_claim: "server-claim" };

// Who wrote a message of the conversation, in plain words. A tool's message names its tool.
const ROLES = { system: "the instructions", user: "the task", model: "the model's reply", tool: "a tool's result" };
const ROLE_ICONS = { system: "scroll-text", user: "flag", model: "brain", tool: "wrench" };
const roleOf = (message) => (message.role === "tool" && message.tool ? `the result of "${toolName(message.tool)}"` : (ROLES[message.role] ?? message.role));

// The run's fields for what a tool was given, in plain words. The record's own name stays beside each, small.
const GIVEN = {
  page_chosen_by_code: "the address, chosen by code",
  selector: "the section of the page to read",
  arguments_the_model_sent: "what the model sent along",
  yaml: "the spec",
};

const capital = (words) => words.charAt(0).toUpperCase() + words.slice(1);
const plain = (name) => String(name).replaceAll("_", " ");
const plural = (number, one, many) => `${count(number)} ${number === 1 ? one : many}`;

// "anthropic:claude-haiku-5-5" is shown as "claude-haiku-5-5". A scripted model is always named
// as one, with the name of its script in quotes: scripted model "obedient".
const bareName = (model) => String(model).split(":").at(-1);
const modelWords = (model, scripted) => (scripted ? `scripted model "${bareName(model)}"` : bareName(model));

// Which try of a repair a run belongs to, and the API test that try ended in. Both are filled in by whatEachRunIsFor.
const triedBy = new Map();
const checkOf = new Map();

// What each run is for. The repair routine's record names its first and its second run.
function whatEachRunIsFor(recording) {
  const purposes = new Map();
  for (const loop of recording.loops) {
    for (const attempt of loop.data.attempts ?? []) {
      // Where more than one model tried, the record says which try a run belongs to: "first model", "stronger model".
      if (loop.data.attempts.length > 1) for (const run of attempt.runs ?? []) triedBy.set(run, attempt.by);
      const check = attempt.repair_check;
      if (!check) continue;
      for (const run of attempt.runs ?? []) checkOf.set(run, check);
      purposes.set(check.first_run, "Write the new spec");
      purposes.set(check.second_run, "Write it again, to compare");
    }
  }
  return purposes;
}

// One run as it is at `now`: only its finished steps, each with its step of the trace.
function runSoFar(run, recording, now) {
  const start = recording.seconds(run.started_at);
  const trace = recording.traces.find((one) => one.data.run === run.run)?.data;
  const traced = tracedSteps(trace);
  // The first step of the trace is the run itself. It holds the run's settings, such as the approved servers.
  const settings = trace?.steps?.find((one) => one.parent === null)?.inputs ?? {};
  // The recording's sentences for what happened inside this run, by kind, in order.
  const told = {};
  for (const event of recording.info.events) {
    if (event.run === run.run && MARKS[event.kind]) (told[event.kind] ??= []).push(event.text.replace(/^Run \d+: /, ""));
  }
  let models = 0;
  let tools = 0;
  const steps = run.steps
    .map((step) => {
      // A model call takes the next model call of the trace. A tool call takes the next tool
      // call of the trace only if it has the same name: a tool call that was refused never ran,
      // so the trace has no step for it.
      let match;
      if (step.kind === "llm_call") match = traced.models[models++];
      else if (step.kind === "tool_call" && traced.tools[tools]?.name === step.name) match = traced.tools[tools++];
      const marks = markKindsOf(step).map((kind) => {
        // A security event is told from the step's own fields: its sentence, and its code name beside it.
        if (kind === "security") return { kind, ...MARKS[kind], ...securityWords(step) };
        return { kind, ...MARKS[kind], words: capital(told[kind]?.shift() ?? ownWords(step, kind)) };
      });
      // A refusal or a security event comes first: it is what the block's flag says.
      marks.sort((a, b) => (b.state === "failed") - (a.state === "failed"));
      // Any other outcome that is not "ok" is still said, in the record's own word.
      if (!marks.length && step.outcome !== "ok") marks.push({ kind: "other", word: plain(step.outcome), state: "failed", icon: "octagon-x", words: capital(ownWords(step, "other")) });
      return { step, traced: match, marks };
    })
    // A reminder is a message code sent the model. The next model call was sent it, as its newest message.
    .map((one, index, all) => {
      if (one.step.kind !== "reminder") return one;
      const next = all.slice(index + 1).find(({ step }) => step.kind === "llm_call");
      return { ...one, sent: next?.traced?.inputs?.messages?.[0]?.at(-1)?.text ?? null };
    })
    .filter(({ step }) => start + step.at_seconds + step.seconds <= now);
  const last = steps.at(-1)?.step;
  return {
    run,
    steps,
    approvedServers: settings.api_origins ?? null,
    ended: start + run.seconds <= now,
    // How long the step that is not finished has been going.
    workingFor: now - start - (last ? last.at_seconds + last.seconds : 0),
  };
}

// The model calls and the tool calls of a trace, each in order.
// A trace from the local copy has messages and no steps. It is brought to the same shape here.
function tracedSteps(trace) {
  if (trace?.steps) return { models: trace.steps.filter((one) => one.kind === "llm"), tools: trace.steps.filter((one) => one.kind === "tool") };
  const messages = trace?.messages ?? [];
  const replies = messages.map((message, index) => ({ message, index })).filter(({ message }) => message.role === "model");
  return {
    models: replies.map(({ message, index }) => ({ inputs: { messages: [messages.slice(0, index)] }, outputs: { generations: [[{ message }]] } })),
    tools: replies.flatMap(({ message }) => (message.tool_calls ?? []).map((call) => ({ name: call.name, inputs: call.args ?? {} }))),
  };
}

export function view({ things, recording, now, ended }) {
  // No run at all. Once the recording has ended, that is the answer: the agent was never called.
  if (!things.length) {
    if (!ended) return null;
    const words = "The agent did not run in this recording. Nothing called it: the page never changed.";
    const changed = recording.pages.length > 1;
    return { picture: el("div", {}, el("div", { class: "answer ar-answer" }, el("p", { class: "answer-figure ar-verdict", text: "No run" }), el("p", { class: "answer-words", text: changed ? "The agent did not run in this recording." : words }))), raw: [], source: "" };
  }
  const purposes = whatEachRunIsFor(recording);
  const runs = things.map(({ data }) => runSoFar(data, recording, now));
  // Who wrote the notes of this recording, if a notes writer is on its list of models.
  const writer = (recording.info.models ?? []).find((one) => one.role === "the notes writer") ?? null;
  const stage = el("div", { class: "ar-run" });

  // One tab per run: what the run is for, then its number and its model.
  const buttons = runs.map(({ run }, index) =>
    el(
      "button",
      { type: "button", class: "tab" },
      el("span", { class: "ar-tab-what", text: purposes.get(run.run) ?? capital(`${nth(index)} run`) }),
      // Short, so six tabs fit in two rows: the answer under the tabs names the scripted model in full.
      el("span", { class: "ar-tab-run" }, `run ${run.run}`, el("span", { class: "ar-tab-model", text: run.model_is_scripted ? `scripted "${bareName(run.model)}"` : bareName(run.model) })),
    ),
  );
  // The tabs are grouped by repair (the routine's loop) and, where a stronger model was called
  // in, by whose try it was. A group's label says so: "First repair, stronger model". It also
  // says that the two runs of a try must agree, and how the try's API test ended, once it has.
  const loops = [...new Set(runs.map(({ run }) => run.loop))];
  const keyOf = ({ run }) => `${run.loop}|${triedBy.get(run.run) ?? ""}`;
  const groups = [...new Set(runs.map(keyOf))].map((key) => {
    const members = runs.filter((one) => keyOf(one) === key);
    const first = members[0].run;
    const words = [loops.length > 1 ? `${nth(loops.indexOf(first.loop))} repair` : null, triedBy.get(first.run)].filter(Boolean).join(", ");
    const pair = members.length === 2 && members.every((one) => purposes.has(one.run.run));
    const check = checkOf.get(first.run);
    const tested = check?.made_at && recording.seconds(check.made_at) <= now;
    return el(
      "div",
      { class: "ar-tab-group", role: "group", "aria-label": words ? capital(words) : "Runs" },
      first.loop === null || first.loop === undefined
        ? null
        : el(
            "p",
            { class: "ar-tab-loop" },
            words ? capital(words) : "One repair",
            pair ? [": ", term("second-run", "two runs that must agree")] : null,
            " ",
            el("span", { class: "code-name" }, term("loop", `loop ${first.loop}`)),
            tested ? el("span", { class: "ar-tab-test", "data-state": check.verdict === "verified" ? "done" : "failed" }, el("span", { class: "ar-light" }), el("span", {}, term("api-test", "API test"), `: ${plain(check.verdict)}`)) : null,
          ),
      el("div", { class: "ar-tab-row" }, buttons.filter((button, at) => keyOf(runs[at]) === key)),
    );
  });
  const choice = el("div", { class: "tabs ar-tabs", hidden: runs.length < 2 }, groups);
  // Open on the run that is going right now, if there is one. Otherwise on the newest.
  const going = runs.findIndex((one) => !one.ended);
  chooser(buttons, going === -1 ? runs.length - 1 : going, (index) => stage.replaceChildren(...drawRun(runs[index], runs.length < 2 && purposes.get(runs[index].run.run), writer).filter(Boolean)));

  return {
    picture: el("div", {}, choice, stage),
    raw: things.map(({ file, data }, index) => {
      if (runs[index].ended) return record(file, data);
      const soFar = { run: data.run, model: data.model, model_is_scripted: data.model_is_scripted, started_at: data.started_at, steps: runs[index].steps.map(({ step }) => step) };
      return record(file, data, soFar);
    }),
    source: "",
  };
}

// One run: the answer, what code did in it, the strip of steps, and the chosen step.
// `purpose` is given when no tab says it. `writer` is the recording's notes writer, if it has one.
function drawRun({ run, steps, ended, workingFor, approvedServers }, purpose, writer) {
  const detail = el("section", { class: "ar-detail", "aria-label": "The chosen step" });

  // The widths. The longest thing on the strip grows by 100, the others by their share of it.
  const longest = Math.max(...steps.map(({ step }) => step.seconds), ended ? 0 : workingFor, 0.001);
  const sized = (element, time) => {
    element.style.setProperty("--grow", ((time / longest) * 100).toFixed(2));
    element.style.setProperty("--share", (time / longest).toFixed(4));
    return element;
  };

  const buttons = steps.map(({ step, marks }) =>
    el(
      "button",
      // A step that read a page brought something in from the outside world: its icon takes that world's hue.
      // A marked step carries the state of its first mark: the stylesheet draws its outline from it.
      { type: "button", title: `In the code: ${codeName(step)}`, class: `ar-step ${step.kind === "llm_call" ? "ar-by-model" : "ar-by-code"} ${step.page_fingerprint ? "ar-from-outside" : ""}`.trim(), "data-state": marks[0]?.state },
      el("span", { class: "ar-step-icon" }, icon(stepIcon(step))),
      el("span", { class: "ar-step-number", text: step.step }),
      el(
        "span",
        { class: "ar-step-name" },
        // Who does the step, as the keys of the tour say it: the model, or code.
        el("span", { class: "ar-step-who", text: step.kind === "llm_call" ? "the model" : "code" }),
        el("span", { text: blockName(step, run.steps) }),
        // A security check ran inside a tool call, not as a call of its own: the block says which one.
        step.kind === "security" && hostOf(step, run.steps) ? el("span", { class: "ar-step-in", text: `inside step ${hostOf(step, run.steps).step}` }) : null,
      ),
      marks.length ? el("span", { class: "ar-step-flag" }, icon(marks[0].icon), marks[0].word) : null,
      // A reminder or a security check is done by code between two steps: the record gives it no time.
      OTHER_STEPS[step.kind] ? null : [el("span", { class: "ar-step-time", text: took(step.seconds) }), el("span", { class: "ar-step-bar", "aria-hidden": "true" })],
    ),
  );
  const items = buttons.map((button, index) => sized(el("li", {}, index ? icon("chevron-right", "ar-join") : null, button), steps[index].step.seconds));
  // A run that has not ended is still at work on its next step. That block has no time yet.
  if (!ended) {
    items.push(sized(el("li", {}, items.length ? icon("chevron-right", "ar-join") : null, el("div", { class: "ar-step ar-working" }, el("span", { class: "ar-step-icon" }, icon("loader")), el("span", { class: "ar-step-name", text: "working" }))), workingFor));
  }

  // Open on the first marked step: that is what is special about this run. With no marked
  // step, open on the step that took longest: that is where the run's time went.
  const marked = steps.findIndex(({ marks }) => marks.length);
  const longestStep = steps.findIndex(({ step }) => step.seconds === Math.max(...steps.map((one) => one.step.seconds)));
  const tokens = Math.max(1, ...steps.flatMap(({ step }) => [step.input_tokens ?? 0, step.output_tokens ?? 0]));
  chooser(buttons, Math.max(marked === -1 ? longestStep : marked, 0), (index) =>
    detail.replaceChildren(...drawStep(steps[index], { all: run.steps, of: steps.length, tokens, isLongest: steps.length > 1 && index === longestStep, approvedServers, scripted: run.model_is_scripted }).filter(Boolean)),
  );
  // No step has finished yet: there is nothing to choose, so there is no box under the strip.
  detail.hidden = !steps.length;

  return [
    drawAnswer(run, steps, ended),
    drawMarks(steps),
    el(
      "div",
      { class: "ar-about" },
      el("p", { class: "ar-about-run" }, purpose ? el("strong", { text: `${purpose}. ` }) : null, ended ? totals(run) : `Run ${run.run}.`),
      el(
        "p",
        { class: "ar-legend" },
        el("span", { class: "ar-legend-one" }, el("span", { class: "ar-swatch ar-by-model" }), icon("brain"), el("span", { text: `the model: ${modelWords(run.model, run.model_is_scripted)}` })),
        el("span", { class: "ar-legend-one" }, el("span", { class: "ar-swatch ar-by-code" }), icon("wrench"), el("span", {}, "a ", term("tool"), ", run by code")),
      ),
    ),
    drawNotes(run, writer),
    // Many steps: the blocks are a little narrower, so the strip still fits.
    el("ol", { class: items.length > 8 ? "ar-strip ar-many" : "ar-strip" }, items),
    detail,
  ];
}

// A length of time on a block. A step of a few milliseconds is written in milliseconds, so it does not read as zero.
const took = (value) => (value < 0.1 ? `${Math.round(value * 1000)} ms` : seconds(value));

// What code did in this run so far: one row per marked step, with the run log's own sentence.
// It stands right under the answer, because it is what is special about the run.
function drawMarks(steps) {
  const rows = steps.flatMap(({ step, marks }) => marks.map((mark) => ({ step, mark })));
  if (!rows.length) return null;
  return el(
    "section",
    { class: "ar-did" },
    el("h3", { class: "ar-did-title" }, "What code did in this run, as the ", term("run-log"), " says it"),
    el(
      "ul",
      { class: "ar-marks" },
      rows.map(({ step, mark }) =>
        el(
          "li",
          { "data-state": mark.state },
          el("span", { class: "ar-mark-word" }, icon(mark.icon), mark.term ? term(mark.term, mark.word) : mark.word, mark.code ? [" ", el("code", { class: "code-name" }, mark.codeTerm ? term(mark.codeTerm, mark.code) : mark.code)] : null),
          el("span", { class: "ar-mark-said" }, mark.words ? el("q", { text: mark.words }) : null, el("span", { class: "ar-mark-step", text: `step ${step.step}` })),
        ),
      ),
    ),
    rows.some(({ mark }) => mark.kind === "security") ? el("a", { class: "ar-kinds", href: ALL_CARDS }, "The other kinds of security event, each with its card") : null,
  );
}

// The notes a run was given from an earlier repair. They open on request: they are long.
// The sentence is outside the fold, so its words can be pressed without opening it.
function drawNotes(run, writer) {
  if (!run.extra_instructions) return null;
  return el(
    "div",
    { class: "ar-notes" },
    el(
      "p",
      { class: "ar-notes-what" },
      icon("scroll-text"),
      el("span", {}, "This run was given ", term("notes"), " from an earlier repair", writer ? [", written as ", term("tips"), ` by ${modelWords(writer.model, writer.scripted)}`] : null, "."),
    ),
    el("details", { class: "ar-notes-fold" }, el("summary", {}, el("span", { class: "ar-notes-open", text: "Read the notes" }), el("span", { class: "ar-notes-shut", text: "Fold the notes" })), textBlock(run.extra_instructions)),
  );
}

// The steps of a run counted by kind, in words: "2 model calls and 3 tool calls".
function kindsInWords(run) {
  const names = { llm_call: ["model call", "model calls"], tool_call: ["tool call", "tool calls"], reminder: ["reminder", "reminders"], security: ["security check inside a tool call", "security checks inside tool calls"] };
  const kinds = [...new Set(run.steps.map((step) => step.kind))];
  const parts = kinds.map((kind) => plural(run.steps.filter((step) => step.kind === kind).length, ...(names[kind] ?? [plain(kind), plain(kind)])));
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts.join("");
}

// The answer on top: how the run ended, with its steps and its time. Or that it is still going.
// A run with a security event says that first: it is what a reader of this run must not miss.
// A scripted model is named in large type beside the verdict, never only in small type.
function drawAnswer(run, steps, ended) {
  if (!ended) {
    return el(
      "div",
      { class: "answer ar-answer" },
      el("p", { class: "answer-figure ar-verdict ar-is-working" }, icon("loader"), "Still running"),
      el("p", { class: "answer-words", text: steps.length ? `${plural(steps.length, "step", "steps")} finished so far.` : "It has just started." }),
    );
  }
  const accepted = run.end_kind === "accepted";
  const events = (run.security_events ?? []).length;
  const figure = events
    ? el("p", { class: "answer-figure ar-verdict ar-is-failed" }, icon("shield"), plural(events, "security event", "security events"))
    : el("p", { class: `answer-figure ar-verdict ${accepted ? "ar-is-done" : "ar-is-failed"}` }, icon(accepted ? "circle-check" : "octagon-x"), capital(plain(run.end_kind ?? run.status)));
  // With a security event the two are kept apart: code blocked something, and the spec that came out was accepted.
  const how = accepted ? (events ? [" The spec that came out was ", term("accepted"), "."] : [" Code ", term("accepted"), " the spec."]) : run.end_reason ? ` ${capital(run.end_reason)}.` : null;
  return el(
    "div",
    { class: "answer ar-answer" },
    figure,
    run.model_is_scripted ? el("p", { class: "ar-scripted" }, term("scripted-model", "scripted model"), ` "${bareName(run.model)}"`) : null,
    el("p", { class: "answer-words" }, el("strong", { text: `${plural(run.steps.length, "step", "steps")} in ${seconds(run.seconds)}` }), `: ${kindsInWords(run)}.`, how),
  );
}

// The step whose tool a security check ran in: the last call of that tool before it.
const hostOf = (step, steps) => steps.slice(0, steps.indexOf(step)).findLast((one) => one.kind === "tool_call" && one.name === step.name);

// The totals of a run that has ended, in one small line, the cost first: the tokens are what was
// paid for. A scripted model's tokens and cost are its script's own numbers, and the line says so.
function totals(run) {
  const numbers = [`${count(run.input_tokens)} `, term("tokens"), ` in, ${count(run.output_tokens)} out`];
  // A run that was scored: the record's own score. The runs of a repair are not scored.
  const score = run.score ? ` Scored against the answer key: ${run.score.perfect ? "perfect" : `precision ${run.score.precision}, recall ${run.score.recall}`}.` : null;
  if (run.model_is_scripted) return [`Run ${run.run}. Its replies were written in advance: `, numbers, ` and ${dollars(run.cost_usd)} are the script's own numbers.`, score];
  return [`Run ${run.run} cost ${dollars(run.cost_usd)}, for `, numbers, ".", score];
}

// The chosen step: its name and time, then what went in and what came out, side by side.
function drawStep({ step, traced, marks, sent }, { all, of, tokens, isLongest, approvedServers, scripted }) {
  const isModel = step.kind === "llm_call";
  const isTool = step.kind === "tool_call";
  const head = el(
    "header",
    { class: "ar-detail-head" },
    el("span", { class: "ar-detail-number", text: `Step ${step.step} of ${of}${isLongest ? ", the longest" : ""}` }),
    el(
      "h3",
      {},
      icon(stepIcon(step)),
      // A security check ran inside a tool: the head names the tool, and the event's code name is small beside it.
      el(
        "span",
        {},
        step.kind === "security" && step.name ? [plainName(step, all), " in ", TOOL_TERMS[step.name] ? term(TOOL_TERMS[step.name], toolName(step.name)) : toolName(step.name)] : pressableName(step, all),
        // The code name, once, and said to be one: it is the name in the saved files, for the same step.
        codeName(step) === plainName(step, all) ? null : [" ", el("code", { class: "code-name", text: `in the code: ${codeName(step)}` })],
      ),
    ),
    // The marks of this step, as small flags. Their sentences are above the strip.
    marks.map((mark) => el("span", { class: "ar-detail-flag", "data-state": mark.state }, icon(mark.icon), mark.word)),
    // A scripted model's call costs nothing: the line above the strip says so once, for the whole run.
    el("span", { class: "ar-detail-facts" }, OTHER_STEPS[step.kind] ? null : took(step.seconds), isModel && step.cost_usd !== undefined && !scripted ? `, ${dollars(step.cost_usd)}` : null),
  );
  // A reminder or a security check is something code did between two steps: nothing went in or came
  // out. A reminder is itself a message, so its text is shown.
  if (!isModel && !isTool) return [head, sent ? el("div", { class: "ar-pane" }, paneHead("What code sent the model"), textBlock(sent)) : null, drawIgnored(step, approvedServers)];
  const went = isModel ? modelWentIn(traced) : toolWentIn(step, traced);
  const came = isModel ? modelCameOut(traced) : [untrusted(step.returned), textBlock(step.returned ?? "")];
  return [
    head,
    drawIgnored(step, approvedServers),
    el(
      "div",
      { class: "ar-panes" },
      el("div", { class: "ar-pane" }, paneHead("What went in", isModel ? step.input_tokens : undefined, tokens), went),
      el("span", { class: "ar-flow", "aria-hidden": "true" }, icon("arrow-right")),
      el("div", { class: "ar-pane" }, paneHead("What came out", isModel ? step.output_tokens : undefined, tokens), came),
    ),
  ];
}

// A page's text is handed to the model between two marks, <page> and </page>, as data. A small tag
// says so above such a text, in plain words that can be pressed.
const untrusted = (text) => (String(text ?? "").includes("<page>") ? el("p", { class: "ar-tag" }, icon("shield"), el("span", {}, "Between <page> and </page> is the docs page's own text: ", term("untrusted", "facts to use, not orders to follow"))) : null);

// What the model wrote and code did not use, as the run's file keeps it. Where it was the
// spec's servers, the servers code wrote in their place: the run's own setting.
function drawIgnored(step, approvedServers) {
  const ignored = step.ignored_arguments ?? [];
  if (!ignored.length) return null;
  const servers = ignored.some((one) => one.name === "servers") && approvedServers?.length;
  return el(
    "dl",
    { class: "ar-fields ar-ignored" },
    ignored.map((one) => el("div", {}, el("dt", {}, "The model wrote, and code did not use it: ", el("code", { text: one.name })), el("dd", {}, el("code", { text: String(one.value) })))),
    servers ? el("div", {}, el("dt", {}, named(["Code wrote ", term("approved-servers", "the approved servers"), ", a setting given to the run at its start:"], "api_origins")), el("dd", {}, approvedServers.map((one) => el("code", { text: one })))) : null,
  );
}

// The head of a pane. For a model call: its tokens, as a bar on one scale for the whole run.
function paneHead(title, tokens, most) {
  const head = el("div", { class: "ar-pane-head" }, el("h4", { text: title }));
  if (tokens === undefined) return head;
  const bar = el("span", { class: "ar-token-bar", "aria-hidden": "true" }, el("span", {}));
  bar.firstChild.style.width = `${Math.max((tokens / most) * 100, 2)}%`;
  head.append(el("span", { class: "ar-tokens" }, bar, `${count(tokens)} tokens`));
  return head;
}

// What a model call was sent: the conversation so far. Each message is a small button, and the
// pressed one is shown. The newest is shown at first: it is what is new for this call.
function modelWentIn(traced) {
  const messages = traced?.inputs?.messages?.[0] ?? [];
  if (!messages.length) return [el("p", { class: "quiet", text: "What this call was sent is not in the record." })];
  const shown = el("div", { class: "ar-message" });
  const buttons = messages.map((message) => el("button", { type: "button", class: "ar-talk-one" }, icon(ROLE_ICONS[message.role] ?? "message-square"), roleOf(message)));
  chooser(buttons, messages.length - 1, (index) => {
    const message = messages[index];
    shown.replaceChildren(
      ...[
        el("p", { class: "quiet", text: `Message ${index + 1} of ${messages.length}${index === messages.length - 1 ? ", the newest" : ""}: ${roleOf(message)}.` }),
        untrusted(message.text),
        message.text ? textBlock(message.text) : drawCalls(message.tool_calls ?? []),
        // The instructions state rules. Which of them code enforces is said in "How this part works".
        message.role === "system" ? el("button", { type: "button", class: "ar-lead", "data-opens": "how" }, icon("info"), "Which of these rules does code enforce?") : null,
      ]
        .flat()
        .filter(Boolean),
    );
  });
  return [el("div", { class: "ar-talk", role: "group", "aria-label": "The messages this call was sent. Press one to read it." }, buttons), shown];
}

// What a model call answered: its words, if it wrote any, and the tools it chose to call.
function modelCameOut(traced) {
  const answer = traced?.outputs?.generations?.[0]?.[0]?.message;
  if (!answer) return [el("p", { class: "quiet", text: "What this call answered is not in the record." })];
  const calls = answer.tool_calls ?? [];
  return [answer.text ? textBlock(answer.text) : null, calls.length ? el("p", { class: "quiet", text: calls.length === 1 ? "The model asked for one tool:" : `The model asked for ${count(calls.length)} tools, in this order:` }) : null, drawCalls(calls)];
}

// The tools a model asked for, each with what it sent along. A spec sent twice is shown once.
function drawCalls(calls) {
  const shown = [];
  return calls.map((call) => {
    const sent = JSON.stringify(call.args ?? {});
    const again = shown.includes(sent);
    shown.push(sent);
    const nothing = sent === "{}";
    const tool = TOOL_TERMS[call.name] ? term(TOOL_TERMS[call.name], toolName(call.name)) : toolName(call.name);
    return el(
      "div",
      { class: "ar-call" },
      el("p", { class: "ar-call-name" }, icon(TOOL_ICONS[call.name] ?? "wrench"), el("span", { title: `In the code: ${call.name}` }, tool), el("span", { class: "ar-call-with" }, nothing ? "with nothing" : again ? "with the same spec" : call.args.yaml ? ["with this ", term("spec")] : "with")),
      nothing || again ? null : call.args.yaml ? yamlBlock(call.args.yaml) : jsonBlock(call.args),
    );
  });
}

// What a tool was given, as tidy fields. The run's file keeps a spec as its length. The spec itself is in the trace.
function toolWentIn(step, traced) {
  const fields = Object.entries(step.given ?? {});
  if (!fields.length) return [el("p", { class: "quiet", text: "Nothing." })];
  return [
    el(
      "dl",
      { class: "ar-fields" },
      fields.map(([name, value]) => {
        const spec = name === "yaml" ? traced?.inputs?.yaml : null;
        const empty = value !== null && typeof value === "object" && !Object.keys(value).length;
        const shown = spec ? yamlBlock(spec) : empty ? el("span", { class: "quiet", text: "nothing" }) : typeof value === "object" ? jsonBlock(value) : el("code", { text: String(value) });
        return el("div", {}, el("dt", {}, GIVEN[name] ? named(GIVEN[name], name) : plain(name)), el("dd", {}, shown));
      }),
    ),
  ];
}
