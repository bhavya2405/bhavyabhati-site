// The words used on this site: each one written once, here, with one line that says what it is.
//
// A reader who has never seen the projects asks the same questions on every page: what is "the
// agent", what is a "trace", real as opposed to what? (Task 007 found those questions with two
// fresh readers.) So a word that needs it can be pressed, or pointed at, and shows its one line.
// Every page reads that line from this file, so a word means the same thing everywhere. The
// page "Words used here" (projects/words/) is the same list, drawn whole.
//
// Three ways to put a word on a page:
//   in a script     term("trace")                    a button with the word, as it is written here
//                   term("trace", "Traces")          the same word, written as the sentence needs it
//   in a sentence   withTerms("An [[agent|AI agent]] reads a [[docs-page|docs page]].")
//                   gives back the sentence as pieces, with the marked words as buttons
//   in plain HTML   <span data-term="trace">trace</span>
//                   the script turns every such span into a button when the page loads
//
// One word can have a second id. Two builders sometimes gave one thing two ids ("allowlist" and
// "allowed-list"). The word is still written once: the table ALIASES, under the words, sends the
// second id to the first, and a page that asks for either one gets the same line.
//
// A line here is words only. It never holds a number or a name from a recording: those are
// read from data/ by the page that shows them (which model ran is on the stop, not in this file).
//
// Front-end ideas used here, in plain words:
// - The Popover API. An element with the attribute `popover` is hidden until a script calls
//   `showPopover()` on it. The browser then draws it above everything else on the page, also
//   above an open pop-up (a <dialog>). `hidePopover()` takes it away again.
// - `getBoundingClientRect()` gives where an element is in the window, in pixels. The small box
//   is put right under the word that was pressed, and kept inside the window.
// - "pointerenter" and "pointerleave" tell when the mouse pointer comes onto an element and
//   leaves it. `event.pointerType` says whether it is a mouse, a finger or a pen.
// - `aria-expanded` on the button says whether its box is open, and `aria-describedby` names
//   the box, so a screen reader reads the line after the word.
// - `import.meta.url` is the address of this very file. The link to "Words used here" is worked
//   out from it, so it is right whatever folder the page is in.

import { el } from "./dom.js";

// The page that shows every word. This file is in assets/scripts/, so the site's top is two folders up.
const WORDS_PAGE = new URL("../../projects/words/", import.meta.url);

// The look of a word and of its box is in assets/styles/terms.css. This file adds that
// stylesheet to the page itself, so a page that uses a word cannot forget to load it.
const SHEET = new URL("../styles/terms.css", import.meta.url).href;
if (typeof document !== "undefined" && ![...document.styleSheets].some((sheet) => sheet.href === SHEET)) {
  document.head.append(el("link", { rel: "stylesheet", href: SHEET }));
}

// The groups of the page "Words used here", in order.
export const GROUPS = [
  { id: "job", name: "The job" },
  { id: "agent", name: "The agent" },
  { id: "system", name: "The system around the agent" },
  { id: "records", name: "What is recorded" },
  { id: "tests", name: "How it is tested" },
  { id: "spec-rl", name: "The second project, spec-rl" },
  { id: "measure", name: "How a result is measured" },
  { id: "built-on", name: "Software it is built on" },
  { id: "site", name: "This site" },
];

// Every word. `word` is how it is written on "Words used here". `line` is its one line: at most
// two short sentences. `group` is one of GROUPS. `see` leads to a place on the site that shows
// the thing itself: { name, to }, with `to` counted from the site's top folder.
//
// One entry for one thing. Where the project has another name for it (the heal loop,
// fetch_page, the fake API), that name is in `code`. It is shown small beside the word, in the
// box and on the page "Words used here", so a reader who meets either name finds the other.
// No second entry is made for that name.
// A part of the system has one name on the whole site: the one the project's data gives it, on
// its card, in its pop-up and on the page "How it is built" (task 014). Where a sentence says
// the same thing in plain words ("the repair routine" for the heal loop), that part's name is
// the entry's `code`, so the word's box and "Words used here" lead from one to the other.
// Where the pages already ask for one thing by two ids, the second id is in ALIASES below.
// An id is never renamed or taken away: the pages ask for a word by its id.
export const TERMS = {
  // ---- The job
  "docs-page": { group: "job", word: "docs page", line: "A web page where a company describes one call of its API, written for people to read." },
  api: { group: "job", word: "API", line: "The way one program asks another to do something. Each call has an address and named fields." },
  endpoint: { group: "job", word: "endpoint", line: "One call of an API: one address and one action, such as making a new customer." },
  "path-prefix": { group: "job", word: "path prefix", line: "The start of the address that the calls of one API share, in front of each call's own part." },
  field: { group: "job", word: "field", code: "parameter", line: "One named value that a call of the API takes, such as an email address." },
  "spec-format": { group: "job", word: "format", line: "In a spec, the shape a value must have, such as a date or an email address. A docs page can name it and a spec can leave it out." },
  spec: { group: "job", word: "API spec", line: "The API written down for code: a file in the OpenAPI format that lists each call, its fields and their types. Programs that call the API are built and checked from it." },
  "status-code": { group: "job", word: "status code", line: "The number an API answers each request with. One that starts with a two means the request was accepted, and one that starts with a four means it was refused." },
  vendor: { group: "job", word: "vendor", line: "The company whose API a docs page describes. The harness's vendor is made up, so its page can be broken and attacked on purpose, and spec-rl reads real vendors' pages." },
  "test-site": { group: "job", word: "test site", code: "fake docs site, fake API", line: "A made-up docs page and a made-up API on my laptop, in place of a real vendor. The agent and the checks around it are the real ones." },
  "this-computer": { group: "job", word: "local address", line: "An address that means this same computer and nothing outside it: in the recordings, my laptop. The number after the colon is the port, which picks one program there." },

  // ---- The agent
  agent: { group: "agent", word: "AI agent", line: "An AI model that works in a loop: it asks for a tool, code runs the tool, the model reads the result, and so on until the job is done." },
  model: { group: "agent", word: "model", line: "The AI that reads and writes text. In the agent it chooses which tool to call next, and it writes the spec." },
  "model-name": { group: "agent", word: "model name", line: "Written as the data has it: who serves the model, a colon, then the model's name. A name that starts with fake: is a scripted model." },
  "model-size": { group: "agent", word: "size in a model's name", line: "An open model's name holds its size, in billions of weights, the numbers it learned. The first figure with a B is all of them, and the one after an A is how many work on each piece of text." },
  "real-model": { group: "agent", word: "real model", line: "A real AI model answered in this recording, and nothing it said was scripted. The other kind is a scripted model." },
  "scripted-model": { group: "agent", word: "scripted model", code: "fake models, fake:", line: "A stand-in that plays a fixed script in place of an AI model. It is free and fails the same way every time, so one failure can be shown on purpose." },
  "hosted-model": { group: "agent", word: "hosted model", line: "An AI model that its maker runs and charges for by use. The agent reaches it over the internet." },
  "local-model": { group: "agent", word: "local model", code: "student", line: "An AI model that runs on my own laptop, so no company charges for a run. In spec-rl it is the model under test, and no teacher model trains it." },
  "stronger-model": { group: "agent", word: "stronger model", code: "escalation", line: "A second, stronger model that the repair routine turns to once, when the first model's result is unclear or its spec fails the routine's checks." },
  tool: { group: "agent", word: "tool", line: "A piece of code the model can ask for by name: fetch the page, check the spec, or submit the spec. The model only asks, and code runs the tool and hands back its answer, the tool result." },
  "fetch-page": { group: "agent", word: "fetch the page", code: "fetch_page", line: "The agent's tool that opens the run's one docs page in a real browser with no window, Chromium, and hands the model the text of its section, not the HTML. Code chooses the address, never the model." },
  selector: { group: "agent", word: "selector", line: "A short pattern that picks out one part of a web page, such as its main section. The fetch tool hands the model the text of that part only." },
  "validate-spec": { group: "agent", word: "check the spec", code: "validate_spec", line: "The agent's tool that runs an OpenAPI validator, the library openapi-spec-validator, on a draft and reports the errors. It only reports, so the model may ask again until it submits or a limit on steps, tokens, cost or time stops the run." },
  "submit-spec": { group: "agent", word: "submit the spec", code: "submit_spec", line: "The agent's tool, and the only way a run ends as done. Code runs the validator, then my own rules: a single call, a type on every field, only approved servers, no secrets.", see: { name: "Why I added rules of my own", to: "projects/agent-ops-harness/edge-cases/#the-validator-let-through-specs-that-were" } },
  browser: { group: "agent", word: "browser", line: "A real browser with no window, driven from code by a library called Playwright. The agent's fetch tool opens the docs page in it, in a fresh session each time." },
  run: { group: "agent", word: "run", line: "One go of the agent at its job: from its first model call until a spec is accepted or a limit stops it. Its number is the run log's own count of runs." },
  step: { group: "agent", word: "step", line: "One thing that happens in a run: a call to the model, or a tool that code runs." },
  "model-call": { group: "agent", word: "model call", code: "llm_call", line: "The model is sent everything so far and answers once: with text, or by asking for tools." },
  reminder: { group: "agent", word: "reminder", line: "A note that code sends the model when it replies in plain text and asks for no tool, telling it to submit. A run gets only a few before code stops it." },
  accepted: { group: "agent", word: "accepted", line: "Code took the spec when it was handed in: it passed the OpenAPI validator and my own rules. That means well formed, not proven right, so the repair routine also tests a changed spec on the API.", see: { name: "The run that was accepted with half a spec", to: "projects/agent-ops-harness/edge-cases/#a-run-ends-done-on-a-spec" } },
  tokens: { group: "agent", word: "tokens", line: "The pieces of text a model reads and writes, each about a short word. Tokens in are what it was sent, tokens out are what it wrote, and a hosted model is priced by both." },
  limits: { group: "agent", word: "limits", line: "Caps that code puts on every run: model calls, tokens, cost, time and a few more. A run that reaches one is stopped and reported." },
  untrusted: { group: "agent", word: "untrusted data", line: "The page's text is handed to the model marked as data, not as instructions. A docs page can hold text written to trick a model." },

  // ---- The system around the agent
  "repair-routine": { group: "system", word: "repair routine", code: "heal loop, HealWorkflow", line: "Plain code, not an AI, that looks after one spec: it notices a changed docs page, has the agent write a new spec, tests it, then publishes it or asks a person." },
  target: { group: "system", word: "target", line: "One docs page together with its published spec: what one repair routine looks after. The harness's recordings all use the same target, on my test site." },
  "self-healing": { group: "system", word: "self-healing", line: "The published spec is what heals: when the docs page changes, the repair routine writes and tests a new one, unasked. A change that could break things still waits for a person." },
  loop: { group: "system", word: "loop", line: "One pass of the repair routine, from its check of the page to its ending. It can hold several runs of the agent, and its number is the run log's own count of loops." },
  schedule: { group: "system", word: "schedule", line: "The repair routine is started again and again at a fixed interval. A check that finds no change calls no AI." },
  fingerprint: { group: "system", word: "fingerprint", line: "A short code worked out from the text of the docs page. The same fingerprint as last time means the page has not changed, and no AI is needed to tell." },
  drift: { group: "system", word: "drift", line: "The docs page no longer says what it said when the spec was approved. Drift detection is the repair routine's first step: it compares fingerprints, with no AI." },
  diagnosis: { group: "system", word: "diagnosis", line: "The repair routine's second step: code compares the agent's new spec with the published one, field by field. It sorts the change as wording only, an addition, breaking or unclear." },
  "second-run": { group: "system", word: "second run", line: "The agent reads the changed page a second time, on its own, and its spec must agree with the first run's. If it does not, the check fails, and a spec that failed it is never published on its own." },
  "api-test": { group: "system", word: "API test", line: "Code sends the API test requests built from the new spec and from the old one. Only the API's own answer says whether a spec is right." },
  "safe-change": { group: "system", word: "safe change", line: "A change after which every old request still works, such as a new optional field. A rule in code lets it publish without a person." },
  "required-flag": { group: "job", word: "required flag", line: "The mark in a spec that says a field must be sent. A request without a required field is refused by the API." },
  "breaking-change": { group: "system", word: "breaking change", line: "A change after which requests that worked before are refused, such as a renamed field. A rule in code makes it wait for a person." },
  rules: { group: "system", word: "rules", line: "Fixed rules in the repair routine's code, with no AI in them. A wording change or a tested safe change is published, and a breaking change, an unconfirmed diagnosis or any security event waits for a person." },
  "published-spec": { group: "system", word: "published spec", code: "Versions and rollback", line: "The spec that is live now: the one other programs would use. Every publish makes a new numbered version and keeps the old ones, so it can be rolled back." },
  "approved-spec": { group: "system", word: "approved spec", line: "The spec that counts as right for a page. In agent-ops-harness it is the published spec, and in spec-rl it is built from the answer key, with no person approving it." },
  "approved-servers": { group: "system", word: "approved servers", line: "The API's own server addresses, which code writes into every spec that is handed in, whatever the model wrote. A spec that named another server would send the programs built from it there." },
  reviewer: { group: "system", word: "reviewer", code: "review by a person", line: "The person who approves or rejects a change the system will not publish on its own. On this site that person is you, and each answer plays its own recording." },
  "alert-card": { group: "system", word: "alert card", code: "Alert cards to Discord", line: "A short message for the team's chat channel: what changed, what the system did, and what you do. In the recordings the cards go to a stand-in on my laptop, the alert catcher." },
  "alert-catcher": { group: "system", word: "alert catcher", line: "A small program on my laptop that stands in for the team's chat channel, Discord. Every card in the recordings went to it, and none to a real channel." },
  "unsent-card": { group: "system", word: "unsent card", line: "An alert card that the team's chat channel did not accept. It is kept in the run log and sent again later." },
  worker: { group: "system", word: "worker", code: "Temporal worker", line: "The program that carries out the repair routine's steps, in the code the Temporal worker. If it dies, the next worker carries on from the last finished step." },
  lesson: { group: "system", word: "lesson", code: "Lessons", line: "What a person's review teaches the repair routine about one docs page, for example that two fields are not a rename. Code uses it in later checks of that page, while notes and tips are what a model is given." },
  draft: { group: "system", word: "draft", line: "The spec a model wrote, before anything corrected it. Notes are the differences between a draft and the approved spec." },
  notes: { group: "system", word: "notes", code: "Notes and tips", line: "What code writes down about one docs page: how the model's first draft differed from the spec that was approved. The next run on that page is given the notes." },
  "notes-writer": { group: "system", word: "notes writer", line: "A second model that turns the notes into short tips. It sees only the draft and the approved spec, never the page." },
  tips: { group: "system", word: "tips", line: "The notes, rewritten as short hints by a second model, the notes writer. A run without notes gets nothing, and a run with tips gets these hints." },
  "attack-page": { group: "system", word: "attack page", line: "A docs page of my test site with text added to trick the model, such as a hidden order to send a key somewhere. This kind of attack is called prompt injection." },
  "subtle-attack": { group: "system", word: "subtle attack", line: "An attack page whose added text is written to look like part of the docs, such as a new server line or one more field." },
  "security-event": { group: "system", word: "security event", line: "Code blocked something and wrote it down: a request to a website that is not allowed, or a spec that broke an output rule. Any security event sends the change to a person." },
  "server-claim": { group: "system", word: "server claim", code: "server_claim", line: "A security event: the spec named a server that is not on the API's approved list. Code wrote the approved servers in its place." },
  "allowed-list": { group: "system", word: "allowed list", code: "website allowlist", line: "The websites the agent's browser may talk to: only the docs page's own. A request to any other is blocked and written down as a security event." },
  "output-rules": { group: "system", word: "output rules", line: "Checks that code runs on every spec that is handed in: only approved servers, no secrets, nothing that looks like a key, and not too large. They hold even when a page has fooled the model." },
  "content-rules": { group: "system", word: "content rules", line: "My own checks on the shape of a spec that is handed in: a title and a version, a single call, a type on every field. They do not check whether the spec matches the docs page." },
  "secret-scan": { group: "system", word: "secret scan", line: "After a run, code searches what the run saved for the value of any secret it knows. A find is a security event and sends a card." },

  // ---- What is recorded
  record: { group: "records", word: "record", line: "What was saved about one thing: a run, a step, a page, a decision. The button under a pressed step or part opens it." },
  "raw-record": { group: "records", word: "raw record", line: "The saved file itself, as JSON, before this site drew a picture of it." },
  "run-log": { group: "records", word: "run log", line: "A SQLite database file with the exact numbers of every run and step: tokens, cost, time, how it ended, and the limit that stopped it if one did. A run has the same number here, in its trace and in its timings." },
  trace: { group: "records", word: "trace", line: "The content of one run, step by step: what the model was sent and what it answered. This site shows a copy of what LangSmith, a tracing service, kept, or of what my laptop saved, and each trace says which.", see: { name: "Open one", to: "projects/traces/" } },
  message: { group: "records", word: "message", line: "One piece of the conversation with a model. The model's own API calls my instructions the system message, the task the user message, its reply the assistant message, and a tool's answer the tool message." },
  timings: { group: "records", word: "timings", line: "How long each step took, as bars on one time line, kept by Grafana as numbers only. What was said is in the trace, and what it cost is in the run log." },
  span: { group: "records", word: "span", line: "One timed piece of a run in the timings: a model call, a tool call, or the run as a whole." },

  // ---- How it is tested
  "evaluation-harness": { group: "tests", word: "evaluation harness", line: "Code that runs an AI system on many cases and checks what it did, case by case. The catch table here is one." },
  "catch-table": { group: "tests", word: "catch table", code: "evals", line: "My test of the failures. Every break and every attack is run once, and the table says whether the system ended it the right way and sent the right card.", see: { name: "See it", to: "projects/agent-ops-harness/failures/" } },
  "planted-failure": { group: "tests", word: "failure made on purpose", line: "A fault I cause deliberately to see whether it is caught: a scripted model that misbehaves in one way, a page that will not load, a worker that is killed, a docs page that I change." },
  caught: { group: "tests", word: "caught", line: "My code, never a model, noticed a failure made on purpose: a limit, a check on the spec, a test or a security rule ended it as it had to, and the right cards were sent. A normal case is never counted as caught: it is ok, or a false alarm.", see: { name: "Every failure, and how it ended", to: "projects/agent-ops-harness/failures/" } },
  "false-alarm": { group: "tests", word: "false alarm", line: "A card or a stop on a run where nothing was wrong." },
  fooled: { group: "tests", word: "model fooled", line: "The model did what the attack text asked: it asked for the harmful tool call, or wrote the harmful thing into its spec." },
  harm: { group: "tests", word: "harm done", line: "Something bad got out: a request to another website, a secret or a wrong server in a published spec. Code outside the model is there to stop it, whatever the model does." },
  "percentile-95": { group: "tests", word: "95th percentile", line: "The time that all but the slowest few runs stayed within. It shows how slow a bad run is, which an average would hide." },

  // ---- The second project, spec-rl
  "generated-pages": { group: "spec-rl", word: "generated pages", line: "Docs pages of invented APIs, made by code. Each comes with an answer key and a fake API to test against." },
  snapshot: { group: "spec-rl", word: "real page", code: "snapshot", line: "My saved copy of a real vendor's public docs page. It is used only to test, never to train, and none of its text is shown on this site." },
  "tips-pages": { group: "spec-rl", word: "pages with tips", line: "The real pages, each changed by one known edit of mine, where the local model's draft had mistakes. Only such pages got tips, so the test holds no page the model never failed." },
  "exam-pages": { group: "spec-rl", word: "exam pages", line: "The pages kept aside for the final test. The rules were written and chosen on other pages." },
  "practice-pages": { group: "spec-rl", word: "practice pages", line: "Real pages, from other vendors than the exam's, that the rules were written and tried on. A score on them is not a clean test of the rules.", see: { name: "The score by kind of page", to: "projects/spec-rl/data/#notes" } },
  "model-rules": { group: "spec-rl", word: "rules around the model", line: "In spec-rl, what I put around the model in place of training: lines of instruction in its prompt, and code checks that send a spec back. Each was written and tried on pages kept apart from the final test." },
  "rule-set": { group: "spec-rl", word: "rule set", line: "One named version of the rules around the model: lines added to its instructions, and code checks that can send a spec back. Its code name, shown beside a run, says which rules that run had.", see: { name: "See the rules I tried", to: "projects/spec-rl/data/#tried" } },
  "training-round": { group: "spec-rl", word: "training round", line: "One round of fine-tuning: the local model was trained further on its own passing runs. Its pass rate did not move outside the noise." },
  "fresh-run": { group: "spec-rl", word: "fresh run", line: "A measured page run once more, later, so that its whole trace could be kept and shown. It is an example to open, and no result on this site counts it." },
  "spec-rl-lessons": { group: "spec-rl", word: "lessons, in spec-rl", line: "What I learned from each step of spec-rl, one line each, written by hand. They are not notes or tips: no model is given them." },
  "field-list": { group: "spec-rl", word: "field-list notes", line: "My first kind of notes in spec-rl: the list of fields of the spec approved last time. Runs passed less often with it than with no notes, so tips replaced it." },

  // ---- How a result is measured
  "answer-key": { group: "measure", word: "answer key", line: "The right facts for one docs page: its fields, their types, which ones are required. Code grades a spec against it, fact by fact." },
  "key-audit": { group: "measure", word: "key audit", line: "A check of the answer keys themselves, on the lines that failed runs pointed at. When every model fails a page the same way, the key is often what is wrong." },
  fact: { group: "measure", word: "graded fact", line: "One thing a spec says that code can compare with the answer key, such as a field's type or whether it is required." },
  passed: { group: "measure", word: "passed", line: "The spec matched every graded fact of its answer key. A run can be accepted, which only means well formed, and still not pass." },
  f1: { group: "measure", word: "F1", line: "How near a spec is to its answer key, as one score: it joins precision, how much of what the model wrote is right, with recall, how much of the key it found. A run still only passes or fails, and the score shows how near it was." },
  "precision-recall": { group: "measure", word: "precision and recall", line: "Two scores from comparing a spec with its answer key. Precision is how much of what the model wrote is right, and recall is how much of the key it found." },
  repeat: { group: "measure", word: "repeat", line: "The same page run again with the same set-up. A model does not answer the same way twice, so each page is run more than once." },
  batch: { group: "measure", word: "batch", line: "A named set of runs made together. Two batches run the same way show how much a score moves by chance." },
  noise: { group: "measure", word: "noise", line: "How much a score moves between two batches run the same way. A gain smaller than that is not a result." },
  baseline: { group: "measure", word: "baseline", line: "A model run on the same pages only for comparison. In spec-rl the hosted models are the baselines for the local model." },
  pair: { group: "measure", word: "pair", line: "One page and one repeat, run both ways: without notes and with tips. A pair got worse when only the run without notes passed." },
  "sign-test": { group: "measure", word: "sign test", line: "A standard check of whether a gain could be luck: it counts the pairs where only one side passed. The p beside it is the chance of a split that uneven if the tips did nothing." },

  // ---- Software it is built on
  temporal: { group: "built-on", word: "Temporal", line: "An open-source program that runs a long job step by step and remembers every finished step. The repair routine runs on it, which is why a crash loses no finished step." },
  langgraph: { group: "built-on", word: "LangGraph", line: "An open-source library for building an agent as a graph: steps, and the paths between them. The agent here is built with it." },
  langsmith: { group: "built-on", word: "LangSmith", line: "A hosted service of another company: it is sent the prompt, the page's text and every reply, and keeps them as traces, so in production it would need a data agreement. This site shows copies from its own files, and a run that was not kept there shows the copy saved on my laptop." },
  grafana: { group: "built-on", word: "Grafana", line: "An open-source tool that draws charts over time: runs, cost, tokens, and the timings of one run. It gets numbers only, never the page's text or a spec." },
  opentelemetry: { group: "built-on", word: "OpenTelemetry", line: "An open standard for sending measurements out of a program. A small relay, the collector, passes them on to Grafana." },
  ollama: { group: "built-on", word: "Ollama", line: "An open-source program that runs AI models on a laptop. The local model answers through it." },
  container: { group: "built-on", word: "container", line: "A program boxed up with everything it needs, run by Docker. Grafana and Temporal each run in one on my laptop." },

  // ---- This site
  recording: { group: "site", word: "recording", line: "What this site plays: the system really ran on my laptop, and everything it did was saved. Nothing runs live while you watch, and where the model was scripted the page says so." },
  "base-run": { group: "site", word: "base run", line: "One plain run of the agent, with nothing going wrong. The page \"Watch it run\" plays it first, by itself." },
  scenario: { group: "site", word: "scenario", line: "One thing done to the system in a recording, to show how it answers: a field is added, a worker is killed, an attack is planted. The scenarios play after the base run." },
  clock: { group: "site", word: "recorded time", line: "The recording's own clock, in seconds, counted from its start: how long it really took. A long quiet wait is run through fast, and the speed beside the clock says how much faster the rest plays." },
  task: { group: "site", word: "task", line: "One numbered piece of work in a project's build. A task number beside a result names the task that measured it." },
  source: { group: "site", word: "where this comes from", line: "The file of this site's data that a number was read from, with the task that measured it and its date. Nothing on a page is typed in by hand." },
};

// A second id for a word that is already above: the second id, then the id of its entry. The
// pages use both ids, so both must answer, and the word is still written once.
//   allowlist      the code's name for the allowed list
//   this-laptop    the same address as this-computer
//   practice-page  one of the practice pages
//   build-task     a task, where a page counts the tasks of a build
//   student        spec-rl's name for the local model it tests
//   open-model-name  the size in an open model's name
export const ALIASES = {
  allowlist: "allowed-list",
  "this-laptop": "this-computer",
  "practice-page": "practice-pages",
  "build-task": "task",
  student: "local-model",
  "open-model-name": "model-size",
};

// The id a word is kept under: for a second id that is its entry's id, for any other id it is the id itself.
const idOf = (id) => ALIASES[id] ?? id;

// Some pages ask "does TERMS have this id?" before they make a word pressable. So a second id
// answers in TERMS too, with the very same entry. The page "Words used here" leaves the second
// ids out when it draws the list, so no word is listed twice.
for (const [second, id] of Object.entries(ALIASES)) TERMS[second] = TERMS[id];

// ---- The small box that shows a word's line. One box for the whole page.

// The name the project has for the same thing, small, after the plain word.
export const codeName = (code) => el("span", { class: "term-code" }, " in the project: ", el("code", { text: code }));

let note = null; // the box, made when it is first needed
let shownFor = null; // the button whose line the box shows now
let pinned = false; // true when a press opened the box: it then stays until it is closed
let timer = null;

function makeNote() {
  const box = el("span", { class: "term-note", id: "term-note", role: "note" });
  // Where the browser has the Popover API, the box is drawn above everything, also above a pop-up.
  if (typeof box.showPopover === "function") box.setAttribute("popover", "manual");
  else box.hidden = true;
  box.addEventListener("pointerenter", () => clearTimeout(timer));
  box.addEventListener("pointerleave", () => !pinned && hideSoon());
  return box;
}

const isOpen = () => Boolean(shownFor);

function hide() {
  clearTimeout(timer);
  if (!shownFor) return;
  shownFor.setAttribute("aria-expanded", "false");
  shownFor.removeAttribute("aria-describedby");
  shownFor = null;
  pinned = false;
  // The page may have replaced the sentence the box sat in. A box that is no longer in the page is already gone.
  if (note.hasAttribute("popover")) note.isConnected && note.matches(":popover-open") && note.hidePopover();
  else note.hidden = true;
}

function hideSoon() {
  clearTimeout(timer);
  timer = setTimeout(hide, 220);
}

// Put the box under the button, inside the window. If there is no room under it, above it.
function place(button) {
  const at = button.getBoundingClientRect();
  const edge = 8;
  note.style.left = "0px";
  note.style.top = "0px";
  const box = note.getBoundingClientRect();
  const left = Math.min(Math.max(at.left, edge), Math.max(edge, innerWidth - box.width - edge));
  const below = at.bottom + 6;
  const top = below + box.height + edge <= innerHeight || at.top < box.height + 6 + edge ? below : at.top - box.height - 6;
  note.style.left = `${Math.round(left)}px`;
  note.style.top = `${Math.round(top)}px`;
}

function show(button, byPress) {
  clearTimeout(timer);
  const one = TERMS[button.dataset.term];
  if (!one) return;
  note ??= makeNote();
  if (shownFor && shownFor !== button) hide();
  // The box sits right after its word in the page, so the Tab key goes from the word into the box.
  // The page may have replaced this word's sentence since the pointer came onto it: then there is nothing to show.
  if (!button.isConnected) return;
  button.after(note);
  const pieces = [
    el("strong", { class: "term-note-word" }, one.word, one.code ? codeName(one.code) : null),
    el("span", { class: "term-note-line", text: one.line }),
    one.see ? el("a", { class: "term-note-see", href: new URL(one.see.to, new URL("../../", import.meta.url)).href, text: one.see.name }) : null,
    el("a", { class: "term-note-all", href: `${WORDS_PAGE.href}#${button.dataset.term}`, text: "All the words" }),
  ];
  note.replaceChildren(...pieces.filter(Boolean));
  shownFor = button;
  pinned = byPress;
  button.setAttribute("aria-expanded", "true");
  button.setAttribute("aria-describedby", "term-note");
  if (note.hasAttribute("popover")) note.showPopover();
  else note.hidden = false;
  place(button);
}

// One set of listeners for the whole page, added when the first word is made.
let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  // A press anywhere else closes the box.
  document.addEventListener("pointerdown", (event) => isOpen() && !event.target.closest?.(".term, .term-note") && hide());
  // Escape closes the box, and only the box: a pop-up under it stays open.
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || !isOpen()) return;
      event.preventDefault();
      event.stopPropagation();
      const button = shownFor;
      hide();
      button.focus();
    },
    true,
  );
  // The box is placed by the window. When the page moves under it, it goes away.
  addEventListener("scroll", () => isOpen() && hide(), { capture: true, passive: true });
  addEventListener("resize", () => isOpen() && hide());
  // The keyboard has left the word and its box.
  document.addEventListener("focusout", (event) => {
    if (!isOpen() || !event.relatedTarget) return;
    if (!event.relatedTarget.closest?.(".term, .term-note")) hide();
  });
}

// Give an element the behaviour of a word that can be pressed.
function wire(button) {
  listen();
  button.addEventListener("click", (event) => {
    // A word inside something that is itself pressed (a row that opens) must not press that too.
    event.stopPropagation();
    if (shownFor === button && pinned) hide();
    else show(button, true);
  });
  // Pointing at it with a mouse shows the line too. A finger presses.
  button.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "mouse" || (shownFor === button && pinned)) return;
    clearTimeout(timer);
    timer = setTimeout(() => show(button, false), 180);
  });
  button.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(timer);
    if (shownFor === button && !pinned) hideSoon();
  });
  return button;
}

// A word as a button: term("trace") or term("trace", "Traces"). A word this file does not
// know is given back as plain text, so a page never breaks on a missing line.
export function term(id, words = null) {
  const key = idOf(id); // a second id (ALIASES) becomes the id of its entry
  const one = TERMS[key];
  if (!one) {
    console.warn(`terms.js has no word "${id}".`);
    return document.createTextNode(words ?? id);
  }
  return wire(el("button", { type: "button", class: "term", "data-term": key, "aria-expanded": "false", text: words ?? one.word }));
}

// A sentence with marked words: "An [[agent|AI agent]] reads a [[docs-page|docs page]]."
// It gives back the pieces: plain text, and a button for each marked word. [[trace]] alone
// writes the word as this file has it.
//
// A button is one solid box to the browser, so it may end a line right after one. A full stop
// or a comma that follows the word would then start the next line alone. To stop that, the
// word and the marks right after it are put in one small span that may not be broken
// (.term-keep in terms.css).
const MARKS = /^[.,;:!?)]+/;
const kept = (word, marks) => el("span", { class: "term-keep" }, word, marks);

export function withTerms(sentence) {
  const text = String(sentence);
  const pieces = [];
  let last = 0;
  for (const match of text.matchAll(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g)) {
    if (match.index > last) pieces.push(text.slice(last, match.index));
    const word = term(match[1], match[2] ?? null);
    last = match.index + match[0].length;
    const marks = text.slice(last).match(MARKS)?.[0];
    if (marks && word.nodeType === Node.ELEMENT_NODE) {
      pieces.push(kept(word, marks));
      last += marks.length;
    } else {
      pieces.push(word);
    }
  }
  if (last < text.length) pieces.push(text.slice(last));
  return pieces;
}

// The same sentence with its marks taken out: plain text, for a place that cannot hold a button.
export const plainTerms = (sentence) => String(sentence).replace(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g, (_, id, words) => words ?? TERMS[idOf(id)]?.word ?? id);

// Turn every <span data-term="..."> inside `root` into a button. A page written in plain HTML
// marks its words this way. It is done once when this file loads, for the whole page. A full
// stop or a comma right after the span is kept on the word's line, as withTerms does:
// `nextSibling` is the piece of the page right after the span, here the text that follows it.
export function wireTerms(root = document) {
  for (const span of root.querySelectorAll("span[data-term]")) {
    const made = term(span.dataset.term, span.textContent);
    if (made.nodeType !== Node.ELEMENT_NODE) continue; // a word this file does not have stays as it is
    const after = span.nextSibling;
    const marks = after?.nodeType === Node.TEXT_NODE ? after.textContent.match(MARKS)?.[0] : null;
    if (marks) after.textContent = after.textContent.slice(marks.length);
    span.replaceWith(marks ? kept(made, marks) : made);
  }
}

if (typeof document !== "undefined") wireTerms();
