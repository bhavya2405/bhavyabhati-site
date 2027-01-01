// The view "api-test", for the part "fake-api". The question: does the API accept the new spec?
// The API is the made-up one of my test site. It stands in for a vendor's API.
//
// After the agent wrote the new spec twice, plain code built requests from the spec and really
// sent them to that API. The records keep every one of those test calls: what was sent and what
// came back. This view draws them like an API console:
//   the answer on top: "Yes" when every request built from the new spec was accepted
//   then one row per test call: what was sent, an arrow, what came back
//   first the requests built from the new spec, then the ones built from the old spec.
//   The old ones are what a client that has not changed still sends. When the API refuses
//   them, the change is a breaking one, so that group is framed in red.
//
// A recording can hold more than one test: one per repair, and inside one repair a second one
// when the first model's spec failed and a stronger model wrote another. Each test is a tab,
// and the tab says how the test ended, so a failed test and the one that passed after it are
// seen side by side. The newest test shows first.
//
// Where the tests are read from:
// - The repair routine's record (loops/loop-<id>.json, `attempts`): every model's try, each
//   with its `repair_check`. A try that failed is only here.
// - The decision record (decisions/decision-<id>.json, `repair_check`): the test the decision
//   was made on. It is used when no loop record holds that test.
//
// Front-end ideas used here, in plain words:
// - `hidden` on an element takes it off the page. The long request bodies start with only the
//   changed field in view. A small button sets `hidden` on the other fields or takes it away.
// - `aria-expanded` on that button tells a screen reader whether the fields are folded or open.
// - A button with the attribute `data-opens="how"` is a way to the foot of the pop-up: the
//   frame (../inside.js) opens "How this part works" when it is pressed.
//
// Three words here can be pressed for their one line (../terms.js): the repair routine, the
// two runs that must agree, and the first "HTTP status" of a test.

import { count, el } from "../dom.js";
import { icon } from "../icons.js";
import { term } from "../terms.js";
import { drawChange, nth, record, tabs, timeOfDay } from "./shared.js";

// Plain words for the code words in the record.
const SPECS = {
  new: { name: "the new spec", what: "What a client that follows the new spec sends." },
  old: { name: "the old spec", what: "What a client that has not changed still sends." },
};
// How much of the spec a request carries, with the number of fields it sent.
const HOW_MUCH = {
  full: (fields) => `all ${count(fields)} ${fields === 1 ? "field" : "fields"}`,
  minimal: (fields) => `only the ${count(fields)} required ${fields === 1 ? "field" : "fields"}`,
};
// A changed field, as the diagnosis names it.
const CHANGE = { added: "new in the spec", removed: "not in the new spec", type_changed: "new type in the spec" };

const isAccepted = (call) => call.outcome === "accepted";
// The API's answer in plain words. "rejected" is said as "refused": a rejection is what a person gives.
const outcomeWord = (call) => (isAccepted(call) ? "accepted" : call.outcome === "rejected" ? "refused" : call.outcome);
const requests = (number) => `${count(number)} ${number === 1 ? "request" : "requests"}`;
const capital = (words) => words.charAt(0).toUpperCase() + words.slice(1);

// "anthropic:claude-haiku-5-5" is shown as "claude-haiku-5-5". A scripted model is always named
// as one, with the name of its script in quotes: scripted model "needs_notes".
const modelWords = (model, scripted) => (scripted ? `scripted model "${model.split(":").at(-1)}"` : model.split(":").at(-1));

// The mark of a state: round for accepted, square for refused. The color is set in the stylesheet.
const mark = (call) => el("span", { class: `mark ${isAccepted(call) ? "ok" : "refused"}`, "aria-hidden": "true" });

// Every test made by `now`, in time order. Each is { check, diagnosis, by, model, scripted, loop, decision }.
function testsSoFar(recording, now) {
  const tests = [];
  for (const loop of recording.loops) {
    for (const attempt of loop.data.attempts ?? []) {
      if (!attempt.repair_check?.test_calls) continue;
      const run = recording.runs.find((one) => one.data.run === attempt.repair_check.first_run)?.data;
      tests.push({ check: attempt.repair_check, diagnosis: attempt.diagnosis, by: loop.data.attempts.length > 1 ? attempt.by : null, model: attempt.model, scripted: run?.model_is_scripted ?? false, loop });
    }
  }
  for (const decision of recording.decisions) {
    const check = decision.data.repair_check;
    if (!check?.test_calls) continue;
    const known = tests.find((test) => test.check.repair_check === check.repair_check);
    if (known) known.decision = decision;
    else tests.push({ check, diagnosis: decision.data.diagnosis, by: null, model: null, scripted: false, decision });
  }
  return tests.filter((test) => recording.seconds(test.check.made_at) <= now).sort((a, b) => recording.seconds(a.check.made_at) - recording.seconds(b.check.made_at));
}

// Did every request built from the new spec pass?
function passed(test) {
  const fresh = test.check.test_calls.filter((call) => call.spec === "new");
  return fresh.length > 0 && fresh.every(isAccepted);
}

export function view({ recording, now, ended }) {
  const tests = testsSoFar(recording, now);
  const madeUp = "The API is the made-up one of my test site.";
  const source = `${madeUp} The requests were really sent to it.`;
  if (!tests.length) {
    // No test by the end of the recording: that is the answer. Before the end, there is nothing here yet.
    if (!ended) return null;
    const words = "Code sent the API no test request in this recording. A test runs only after the agent wrote a new spec in a repair.";
    return { picture: el("div", { class: "api-test" }, el("div", { class: "answer" }, el("p", { class: "answer-figure", text: "No test" }), el("p", { class: "answer-words none", text: words }))), raw: [], source: madeUp };
  }

  // One tab per test. A tab says which test it is, how it ended, and whose spec was tested.
  const stage = el("div", { class: "test" });
  const labels = tests.map((test, index) => {
    const ok = passed(test);
    const refusal = test.check.test_calls.find((call) => call.spec === "new" && !isAccepted(call));
    const model = test.model ? modelWords(test.model, test.scripted) : null;
    return [
      el("span", { class: "test-tab-name" }, el("span", { class: `mark ${ok ? "ok" : "refused"}`, "aria-hidden": "true" }), `${capital(nth(index))} test: ${ok ? "accepted" : `refused${refusal?.error ? ` (${refusal.error})` : ""}`}`),
      model ? el("span", { class: "test-tab-about", text: [test.by, model].filter(Boolean).join(": ") }) : null,
    ];
  });
  const choice = tabs(labels, (index) => stage.replaceChildren(...drawTest(tests[index])), tests.length - 1);

  return {
    picture: el("div", { class: "api-test" }, choice, stage),
    raw: rawRecords(tests, recording, now, ended),
    source,
  };
}

// One test: the answer, the console of pairs, and the line under them.
function drawTest(test) {
  const { check } = test;
  const calls = check.test_calls;
  const changes = test.diagnosis?.changes ?? [];

  // The answer: yes when every request built from the new spec was accepted.
  const fresh = calls.filter((call) => call.spec === "new");
  const accepted = fresh.filter(isAccepted).length;
  const yes = passed(test);
  const answer = el(
    "div",
    { class: "answer" },
    el("p", { class: `answer-figure verdict ${yes ? "ok" : "refused"}` }, el("span", { class: "verdict-mark", "aria-hidden": "true" }), yes ? "Yes" : "No"),
    el(
      "div",
      { class: "answer-words" },
      el("p", { class: "tally-line", text: `The test API accepted ${count(accepted)} of ${requests(fresh.length)} built from the new spec.` }),
      // The repair routine's own sentence for its verdict, after the verdict's own word.
      el("p", { class: "why" }, "The ", term("repair-routine"), " calls this ", term(check.verdict, `"${check.verdict}"`), ": ", whyInPieces(check), "."),
    ),
  );

  // The pairs, in groups: the new spec first, then the old one, then any other the record names.
  const specs = ["new", "old", ...new Set(calls.map((call) => call.spec).filter((spec) => !SPECS[spec]))];
  const groups = specs.map((spec) => group(spec, calls.filter((call) => call.spec === spec), changes));

  const board = el(
    "div",
    { class: "console" },
    // The names of the two sides, once, above the rows. On a phone each pane carries its own label.
    el(
      "div",
      { class: "sides", "aria-hidden": "true" },
      el("p", { class: "side side-sent" }, icon("send"), "What was sent"),
      el("span", {}),
      el("p", { class: "side side-back" }, icon("server"), "What came back from the test API"),
    ),
    groups,
  );
  // The first "HTTP status" of a test can be pressed for what the number means (../terms.js).
  board.querySelector(".status-label")?.replaceChildren(term("status-code", "HTTP status"));
  return [answer, board, confirmation(test)].filter(Boolean);
}

// The routine's sentence for its verdict. Where it says "the two runs", those words can be
// pressed, and the numbers of the two runs stand right after them, from the same record.
function whyInPieces(check) {
  const words = "the two runs";
  const at = String(check.why ?? "").indexOf(words);
  if (at === -1 || !check.first_run || !check.second_run) return check.why;
  return [check.why.slice(0, at), term("second-run", words), ` (${check.first_run} and ${check.second_run})`, check.why.slice(at + words.length)];
}

// The files behind the view. A decision file also holds the person's answer, and a loop file how
// the repair ended. Until that has happened in the recording, only the tests so far are shown.
function rawRecords(tests, recording, now, ended) {
  const files = new Map();
  for (const test of tests) {
    if (test.decision) {
      const { file, data } = test.decision;
      const request = recording.inside.reviewer.find((one) => one.file === file);
      // A decision no person reviewed is whole once it was made. One that waits for a person is whole after the answer.
      const whole = ended || (request ? request.reviewedAt <= now : recording.seconds(data.decided_at) <= now);
      files.set(file, whole ? record(file, data) : record(file, data, { decision: data.decision, repair_check: data.repair_check }));
    } else if (test.loop) {
      const { file, data } = test.loop;
      const soFar = { loop: data.loop, attempts: data.attempts.filter((attempt) => tests.some((one) => one.check === attempt.repair_check)) };
      files.set(file, ended ? record(file, data) : record(file, data, soFar));
    }
  }
  return [...files.values()];
}

// One group of pairs: every test call built from one spec.
function group(spec, calls, changes) {
  if (!calls.length) return null;
  const words = SPECS[spec] ?? { name: `the ${spec} spec`, what: "" };
  const accepted = calls.filter(isAccepted).length;
  const refused = calls.length - accepted;
  const tally = [accepted ? `${count(accepted)} of ${count(calls.length)} accepted` : null, refused ? `${count(refused)} of ${count(calls.length)} refused` : null].filter(Boolean).join(", ");
  return el(
    "section",
    { class: `group ${refused ? "breaks" : "holds"}` },
    el(
      "header",
      { class: "group-head" },
      el("h3", {}, icon(refused ? "octagon-x" : "circle-check"), `Built from ${words.name}`),
      // A refused request from the old spec breaks existing clients. When every one is accepted, they still work.
      el("p", { class: "group-what" }, words.what, refused ? el("strong", { class: "now-breaks", text: spec === "old" ? " It now breaks." : " The API refused it." }) : spec === "old" ? el("strong", { class: "still-works", text: " It still works." }) : null),
      el("p", { class: "group-tally" }, el("span", { class: "marks" }, calls.map(mark)), tally),
    ),
    el("ol", { class: "pairs" }, calls.map((call) => pair(call, changes))),
  );
}

// One test call: what was sent, an arrow, what came back.
function pair(call, changes) {
  return el(
    "li",
    { class: `pair ${isAccepted(call) ? "ok" : "refused"}` },
    sent(call, changes),
    el("span", { class: "wire", "aria-hidden": "true" }, icon("arrow-right", "wire-across"), icon("arrow-down", "wire-down")),
    cameBack(call, changes),
  );
}

// What was sent: the request line, like "POST /v1/customers", and the body.
function sent(call, changes) {
  const fields = Object.keys(call.body ?? {}).length;
  return el(
    "div",
    { class: "sent" },
    el(
      "p",
      { class: "request-line" },
      el("span", { class: "pane-label", text: "Sent" }),
      el("span", { class: "method", text: call.method.toUpperCase() }),
      el("span", { class: "path", text: call.path }),
      // The spec under test moved the endpoint: the diagnosis names the new path, and this request went to it.
      changes.some((change) => change.kind === "path_changed" && change.new === call.path) ? el("span", { class: "path-tag", text: "the path changed in this spec" }) : null,
      el("span", { class: "how-much", text: HOW_MUCH[call.request]?.(fields) ?? `${call.request}: ${count(fields)} ${fields === 1 ? "field" : "fields"}` }),
    ),
    body(call.body ?? {}, changes),
  );
}

// The body as formatted JSON, one field per line. A field the docs page changed is marked.
// A long body shows only its marked fields at first, with a small button for the rest.
function body(value, changes) {
  const fields = Object.entries(value);
  const lines = fields.map(([name, fieldValue], index) => {
    const kind = changes.find((change) => change.name === name)?.kind;
    return el(
      "span",
      { class: kind ? `field marked ${kind}` : "field other" },
      el("span", { class: "field-text" }, el("span", { class: "field-name", text: JSON.stringify(name) }), `: ${JSON.stringify(fieldValue)}${index < fields.length - 1 ? "," : ""}`),
      kind ? el("span", { class: "field-tag", text: CHANGE[kind] ?? kind }) : null,
    );
  });
  const others = lines.filter((line) => line.classList.contains("other"));
  const box = el("div", { class: "body" }, el("span", { class: "brace", text: "{" }), lines);

  if (others.length > 2 && others.length < lines.length) {
    const more = el("button", { type: "button", class: "more" });
    const fold = (open) => {
      for (const line of others) line.hidden = !open;
      more.setAttribute("aria-expanded", String(open));
      more.replaceChildren(icon(open ? "chevron-up" : "chevron-down"), open ? "show only the changed field" : `show all ${count(fields.length)} fields`);
    };
    more.addEventListener("click", () => fold(more.getAttribute("aria-expanded") !== "true"));
    fold(false);
    box.append(more);
  }
  box.append(el("span", { class: "brace", text: "}" }));
  return box;
}

// What came back: the status number, the state with its mark, and the API's reason when it gave one.
function cameBack(call, changes) {
  return el(
    "div",
    { class: "came-back" },
    el("p", { class: "pane-label", text: "Came back" }),
    // The number is the API's HTTP status. The word beside it says what it means here.
    el("p", { class: "status" }, el("span", { class: "status-label", text: "HTTP status " }), call.status),
    el("p", { class: "outcome" }, mark(call), outcomeWord(call)),
    call.error ? el("p", { class: "error" }, withNamesMarked(call.error, changes)) : null,
  );
}

// The API's reason, with the name of a changed field set apart, so the eye ties it to the field that was sent.
function withNamesMarked(text, changes) {
  const name = changes.map((change) => change.name).find((one) => one && new RegExp(`\\b${one}\\b`).test(text));
  if (!name) return text;
  const at = text.search(new RegExp(`\\b${name}\\b`));
  return [text.slice(0, at), el("strong", { class: "error-name", text: name }), text.slice(at + name.length)];
}

// One small row under the pairs: the old spec's requests also confirm what changed, when the
// test was made, and a way to what the test API checks.
function confirmation({ check, diagnosis }) {
  const confirmed = check.diagnosis_confirmed_by_the_old_spec;
  return el(
    "div",
    { class: "confirms" },
    !confirmed
      ? null
      : confirmed === "yes"
      ? [el("p", {}, icon("check-check"), "What code found changed between the old spec and the new one. The old spec's requests confirm it:"), drawChange({ diagnosis })]
      : el("p", { text: `Did the old spec's requests confirm what changed? The record says: ${confirmed}.` }),
    check.made_at ? el("p", { class: "tested-at", text: `tested at ${timeOfDay(check.made_at)} UTC` }) : null,
    // A way to "How this part works", where the project says what the test API checks.
    el("button", { type: "button", class: "lead", "data-opens": "how" }, icon("info"), "What does the test API check?"),
  );
}
