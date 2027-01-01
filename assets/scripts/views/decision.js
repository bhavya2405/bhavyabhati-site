// The view "decision", for the part "reviewer".
// The question: "Why did it stop and ask a person?" Or, where it did not: "Why was nobody asked?"
//
// It is a case file, read top to bottom. The answer first: the rule that fired, as a short
// verdict. Then a chain of three stages joined by one line down the left side:
//   1. the evidence: what changed, what would break, and the rule (three small pictures in a row)
//   2. the answer: waiting for a person, what the person answered, or "nobody was asked"
//   3. what happened next: the version that was published, or that nothing was
//
// A recording can hold several cases. Tabs choose one, the latest first. There are three kinds:
//   asked            the routine stopped and sent a request to a person (the reviewer's own things)
//   not asked        the routine decided on its own: it published, or it published nothing
//   not asked again  a person had already answered the same page, so the routine made no decision
// So this part is never an empty "nothing here" in a scene where a decision was made: it says
// that nobody was asked, and gives the rule's own reason.
//
// Everything is read from the decision record (decisions/decision-<n>.json), the loop's record
// and the recording's events. The person's answer (`review`, `published_version`) is used only
// once its time has come (`reviewedAt <= now`), so opening this part never gives the ending away.
//
// What fresh readers asked here, and where the view answers it (task 007):
// - Who made each piece of evidence, a model or code? Each card says so in a few words under its title.
// - Who decides, a rule or the model? "The rule" can be pressed for its line, and "All the
//   rules" leads to the project's own description of them in "How this part works".
// - How does the question reach a person, and how long may it wait? The answer shows the
//   command that sent it, and "What if nobody answers?" leads to the same place.
// - Code values ("needs_review", "review") are not shown beside the plain words any more. They
//   are in the raw record.
//
// Front-end ideas used here, in plain words:
// - <ol> is a numbered list. The three stages are its items, so a screen reader says "1 of 3".
// - <del> and <ins> are the HTML tags for removed and added text. A screen reader can say so.
// - <figure> with <blockquote> and <figcaption> is a quote with a line under it that says whose
//   words they are.

import { el, seconds } from "../dom.js";
import { icon } from "../icons.js";
import { actionKind } from "../scene.js";
import { term, withTerms } from "../terms.js";
import { record, ruleInWords, tabs, timeOfDay } from "./shared.js";

// Plain names for code values from the decision record. The code values are in the raw record.
const WHAT_IT_DOES = { needs_review: "ask a person", auto_published: "publish, ask nobody", no_action: "publish nothing" };
const HOW_PUBLISHED = { review: "after the review", approved: "after the review", corrected: "the person's own spec", auto: "by the rule, nobody asked" };
// The verdict of a case where nobody was asked, by what the rule decided.
const NOT_ASKED = { auto_published: "Safe to publish", no_action: "Nothing to approve" };
// What code found, as the start of the sentence beside "Safe to publish".
const KIND_FOUND = { additive: "Something was added", cosmetic: "Only the wording changed" };
const plain = (code) => String(code).replaceAll("_", " ");
// A kind of change that has a line in terms.js: the word can be pressed for it.
const KIND_WORDS = { breaking: "breaking-change", additive: "safe-change" };
// The two test requests of each spec, by what they hold.
const REQUEST_WORDS = { full: "every field", minimal: "only the required fields" };

// A button that leads to "How this part works" in the pop-up's foot, at one part's
// description. The frame (inside.js) opens the block: it listens for data-opens.
const leadTo = (part, words) => el("button", { type: "button", class: "case-lead", "data-opens": "how", "data-at": part }, words, icon("arrow-down"));

// A button that goes to another part's view, in the same pop-up. inside.js listens for data-walk.
const walkTo = (part, words) => el("button", { type: "button", class: "case-lead", "data-walk": part }, words, icon("arrow-right"));

// The fields of the decision file that are written only when the person answers.
const WRITTEN_BY_THE_ANSWER = ["review", "published_version", "lessons_taught", "corrected_spec"];

// A state, as a small shape with its word: green round "done", red square "failed", amber round
// "waiting", grey square "stopped", grey ring "not-yet". A color is never the only mark.
const shape = (state) => el("span", { class: `state-shape is-${state}`, "aria-hidden": "true" });
const mark = (state, word) => el("span", { class: "state-mark" }, shape(state), el("span", { text: word }));

// One piece of evidence: a numbered card with a title, the icon of where it comes from, a few
// words that say who made it (code, the API, a rule: never left to guess), and a small picture.
function exhibit(number, title, madeBy, from, iconName, ...content) {
  return el(
    "li",
    { class: `exhibit from-${from}` },
    el("h4", { class: "exhibit-head" }, el("span", { class: "exhibit-number", text: number }), el("span", { class: "exhibit-title" }, title), icon(iconName, "exhibit-icon")),
    el("p", { class: "exhibit-by small-label" }, madeBy),
    content,
  );
}

// Evidence 1. The old name struck through and the new name, large, with the system's hint under
// them. A change that is not a removed or an added name (a new type, a new path) shows what it
// was and what it is. A page with no changed field shows the diagnosis in its own words.
function drawWhatChanged(diagnosis) {
  const row = (one) => {
    const isName = one.kind === "removed" || one.kind === "added";
    return el(
      "li",
      { class: "changed-row" },
      el("span", { class: "changed-kind", text: plain(one.kind) }),
      el(one.kind === "removed" ? "del" : one.kind === "added" ? "ins" : "span", { class: `changed-name line-${isName ? one.kind : "other"}`, text: one.name ?? one.new ?? one.old ?? "" }),
      el("span", { class: "changed-type", text: isName ? (one.old ?? one.new ?? "") : [one.name ? one.old : `was ${one.old}`, one.name ? one.new : null].filter(Boolean).join(" \u2192 ") }),
    );
  };
  // A lesson a person taught earlier, used for this diagnosis: said in the people's hue.
  const lesson = diagnosis.lesson_used;
  return exhibit(
    1,
    "What changed",
    ["the ", term("diagnosis"), ": code compared the agent's new spec with the old one"],
    "outside",
    "file-text",
    diagnosis.changes.length
      ? el("ul", { class: "changed-names" }, diagnosis.changes.map(row))
      : el("p", { class: "changed-nothing" }, el("span", { class: "small-label", text: "no field changed" }), el("strong", { text: diagnosis.in_plain_words })),
    lesson
      ? el("p", { class: "changed-hint is-lesson" }, icon("book-open"), el("span", {}, el("strong", { text: `Lesson ${lesson.lesson} used. ` }), diagnosis.hint ?? plain(lesson.kind)))
      : diagnosis.hint
        ? el("p", { class: "changed-hint" }, icon("search"), el("span", {}, el("span", { class: "small-label", text: "a hint from code: " }), diagnosis.hint, " ", leadTo("heal-diagnose", "How code tells")))
        : null,
    walkTo("versions-rollback", "Read the new spec"),
  );
}

// One row of the count: a shape for each test call, then "2 of 2 refused" or "2 of 2 accepted".
// The API's "rejected" is written "refused" here, so it is not mixed up with a person's rejection.
// Pointing at a shape says which request it is: the one with every field, or with only the required ones.
function tally(label, calls) {
  const refused = calls.filter((call) => call.outcome !== "accepted").length;
  const about = (call) => `${REQUEST_WORDS[call.request] ?? call.request}: ${call.outcome === "accepted" ? "accepted" : "refused"}, status ${call.status}`;
  return el(
    "li",
    { class: "tally-row" },
    el("span", { class: "tally-label", text: label }),
    el("span", { class: "tally-shapes" }, calls.map((call) => el("span", { title: about(call) }, shape(call.outcome === "accepted" ? "done" : "failed")))),
    el("span", { class: "tally-words", text: refused ? `${refused} of ${calls.length} refused` : `${calls.length} of ${calls.length} accepted` }),
  );
}

// Evidence 2. What the API said to the test requests. One request is shown with its answer: the
// status number and the reason. Which one depends on what went wrong:
// - the new spec's own requests were refused: the new spec fails, and that request is shown
// - else an old request is refused now: that is what would break
// - else nothing breaks, and the card says so
// The address of the request, the status number and the API's own words for its reason are in the
// API's view: a button leads there. Fresh readers stopped at all three on this card (task 007).
// Under it, how many old requests and how many new ones were refused or accepted.
function drawWhatBreaks(check, diagnosis) {
  const calls = check?.test_calls ?? [];
  const old = calls.filter((call) => call.spec === "old");
  const fresh = calls.filter((call) => call.spec === "new");
  const isRefused = (call) => call.outcome !== "accepted";
  const newFails = fresh.some(isRefused);
  // The shortest refused request is the easiest one to read.
  const sample = (newFails ? fresh : old).filter(isRefused).reduce((best, call) => (!best || Object.keys(call.body).length < Object.keys(best.body).length ? call : best), null);
  // The names to mark in the request: a removed name in an old request, an added one in a new request.
  const marked = new Set(diagnosis.changes.filter((one) => one.kind === (newFails ? "added" : "removed")).map((one) => one.name));

  return exhibit(
    2,
    newFails ? "The new spec fails" : "What would break",
    calls.length ? "code sent test requests, the API itself answered" : "no test request was sent",
    "outside",
    "plug",
    sample
      ? el(
          "div",
          { class: "break-picture" },
          // The request in words: which fields it holds.
          el("p", { class: "small-label", text: newFails ? "a request built from the new spec, with the fields" : "a request built from the old spec, with the fields" }),
          el("p", { class: "sent-request" }, Object.keys(sample.body).map((key, index) => [index ? ", " : "", el("span", { class: marked.has(key) ? "sent-key is-gone" : "sent-key", text: key })])),
          el("p", { class: "small-label" }, icon("arrow-down"), " the API answers now"),
          el("p", { class: "came-back" }, shape("failed"), el("strong", { class: "came-back-word", text: "refused" })),
          sample.error ? el("p", { class: "came-back-reason", title: `status ${sample.status}, ${sample.error}` }, reasonInWords(sample.error, newFails)) : null,
        )
      : calls.length
        ? el("div", { class: "break-picture is-nothing" }, el("p", { class: "came-back is-fine" }, shape("done"), el("strong", { class: "came-back-word", text: "Nothing" })), el("p", { class: "small-label", text: "The API still accepts a request built from the old spec." }))
        : el("p", { class: "small-label", text: "The API was not tested." }),
    el(
      "ul",
      { class: "tally" },
      calls.length ? el("li", { class: "small-label", text: `all ${calls.length} test requests` }) : null,
      old.length ? tally("from the old spec", old) : null,
      fresh.length ? tally("from the new spec", fresh) : null,
    ),
    calls.length ? walkTo("fake-api", "See every request, and what this API checks") : null,
  );
}

// The API's reason in plain words, where it is the one this API gives for a field it does not
// know ("unknown parameter: email"). Any other reason is shown as it came.
function reasonInWords(error, newFails) {
  const field = error.match(/^unknown parameter: (\w+)$/)?.[1];
  return field ? [newFails ? "It does not know the field " : "It no longer knows the field ", el("strong", { text: field }), "."] : error;
}

// Evidence 3. The rule: what the rule looked at on one side, what the system does about it on
// the other, and the system's own sentence under them. Most often the rule looks at the kind of
// change. Where a run of the loop had a security event, and the rule's sentence says so, the
// event is what is shown: its kind and its detail, from the run's record.
function drawTheRule(decision, security) {
  const does = WHAT_IT_DOES[decision.decision_made] ?? plain(decision.decision_made);
  const asks = decision.decision_made === "needs_review";
  const kind = decision.diagnosis.kind;
  return exhibit(
    3,
    // "The rule" can be pressed for its line: fixed rules in code decide, with no AI in them.
    term("rules", "The rule"),
    "fixed code decides, not the model",
    "system",
    "scale",
    el(
      "div",
      { class: "rule-picture" },
      security.length
        ? el("p", { class: "rule-if is-security" }, el("span", { class: "small-label", text: "a run of the agent had" }), el("strong", {}, term("security-event", "a security event")), security.map((one) => el("span", { class: "rule-event" }, el("code", { text: one.kind }), ` ${one.detail}`)))
        : el("p", { class: "rule-if" }, el("span", { class: "small-label", text: "the change is" }), el("strong", {}, KIND_WORDS[kind] ? term(KIND_WORDS[kind], kind) : kind)),
      icon("arrow-down", "rule-arrow"),
      el("p", { class: asks ? "rule-then" : "rule-then by-system" }, icon(asks ? "user-round" : decision.decision_made === "auto_published" ? "file-check" : "file-x", "rule-person"), el("strong", { text: does })),
    ),
    el("blockquote", { class: "rule-words" }, ruleInWords(decision.why)),
    el("p", { class: "rule-foot", title: `decision ${decision.decision}` }, `decided ${timeOfDay(decision.decided_at)} UTC, saved in the `, term("run-log")),
    leadTo("heal-decide", "The rules, in two sentences"),
  );
}

// The answer. While the request waits: an amber mark and what the routine waits for. Once
// answered: who answered and how, the time and how long the routine waited, the command that
// sent the answer, the note that was given when the recording was made, and the lesson the
// answer saved, where it saved one.
// `waited` is how long the routine waited for the answer, in seconds. `command` is the command
// that sent the answer, as the recording has it.
function drawAnswer(review, { waitingWords, lesson, waited, command }) {
  if (!review) {
    return el(
      "div",
      { class: "reply is-waiting" },
      el("span", { class: "reply-person" }, icon("user-round")),
      el("div", { class: "reply-main" }, el("p", { class: "reply-verdict" }, shape("waiting"), el("span", { text: "waiting for a person" })), el("p", { class: "reply-words" }, waitingWords, " ", leadTo("heal-review", "What if nobody answers?"))),
    );
  }
  // An approval and a correction both end with a published spec. A rejection is an answer too, not a failure.
  const went = review.outcome === "rejected" ? "stopped" : "approved";
  return el(
    "div",
    { class: `reply is-${went}` },
    el("span", { class: "reply-person" }, icon(review.outcome === "approved" ? "user-check" : review.outcome === "corrected" ? "pencil" : "user-round")),
    el(
      "div",
      { class: "reply-main" },
      el("p", { class: "reply-verdict" }, shape(went === "stopped" ? "stopped" : "done"), el("span", { text: `${review.outcome} by a ${review.by}` })),
      el("p", { class: "reply-time" }, icon("clock"), ` ${timeOfDay(review.at)} UTC${Number.isFinite(waited) ? `. The routine waited ${seconds(waited)} for this answer` : ""}`),
      // How the answer reached the system: the command, as the recording has it. It is one press
      // away: it is a line for an engineer. <details> is the browser's own fold.
      command ? el("details", { class: "reply-command" }, el("summary", { text: "How the answer was sent: a command, typed" }), el("code", { text: command })) : null,
    ),
    review.note ? el("figure", { class: "reply-note" }, el("blockquote", { text: review.note }), el("figcaption", { text: "My note, saved with the decision when I recorded it" })) : null,
    lesson ? el("p", { class: "reply-lesson" }, icon("book-open"), el("span", {}, el("strong", {}, withTerms("The answer saved a [[lesson]]. ")), lesson)) : null,
  );
}

// The answer's place in a case where nobody was asked: the person's seat, empty.
function drawNobody(words) {
  return el(
    "div",
    { class: "reply is-nobody" },
    el("span", { class: "reply-person" }, icon("user-round")),
    el("div", { class: "reply-main" }, el("p", { class: "reply-verdict" }, shape("stopped"), el("span", { text: "nobody was asked" })), el("p", { class: "reply-words", text: words })),
  );
}

// One version of the spec, as a small document: its icon, "version 128", and a line under it.
function spec(kind, iconName, number, ...under) {
  return el("div", { class: `spec-card is-${kind}` }, icon(iconName, "spec-icon"), el("p", { class: "spec-figure" }, el("span", { class: "spec-unit", text: "version" }), ` ${number}`), el("p", { class: "spec-under" }, under));
}

// An empty place where a version would be, with a state and a few words.
const slot = (state, word, words) => el("div", { class: "spec-card is-empty" }, el("p", { class: "spec-state" }, mark(state, word)), words ? el("p", { class: "spec-under", text: words }) : null);

// What happened next, as a step from the old version to the new one.
// - a version was published: the step is taken, from the old version to the new one
// - nothing was published (a rejection, or the rule published nothing): the step is not taken,
//   the old version stays, and the place of the new one is empty
// - no answer yet: one empty place
function drawNext({ open, version, liveVersion, openWords }) {
  if (version) {
    const how = HOW_PUBLISHED[version.how] ?? plain(version.how);
    return el(
      "div",
      { class: "spec-row is-published" },
      version.previous_version ? [spec("old", "file", version.previous_version, "the old spec"), el("span", { class: "spec-step", "aria-hidden": "true" })] : null,
      spec("new", "file-check", version.version, mark("done", "published"), el("span", { class: "spec-how", text: how })),
    );
  }
  if (!open) {
    return el(
      "div",
      { class: "spec-row is-nothing" },
      liveVersion ? [spec("kept", "file", liveVersion, "the old spec, still live"), el("span", { class: "spec-step is-not-taken", "aria-hidden": "true" })] : null,
      slot("stopped", "nothing published", liveVersion ? null : "The old spec stays live."),
    );
  }
  return el("div", { class: "spec-row is-not-yet" }, slot("not-yet", "not yet", openWords));
}

// One stage of the chain: a mark on the line down the left side, a name, and the stage's picture.
function stage(name, kind, reached, ...content) {
  return el("li", { class: "case-stage", "data-stage": kind, "data-reached": String(reached) }, el("span", { class: "case-node", "aria-hidden": "true" }), el("h3", { class: "case-name", text: name }), content);
}

// A case with a decision record: a person was asked (`request` is the reviewer's own thing), or
// the rule decided on its own (`request` is null).
function drawCase({ file, data: decision }, request, { recording, now, ended }) {
  const asked = Boolean(request);
  const answered = asked && Number.isFinite(request.reviewedAt) && request.reviewedAt <= now;
  const review = answered ? decision.review : null;
  // A request that no one answers in this recording: there is no review event for it at all.
  const neverAnswered = asked && !Number.isFinite(request.reviewedAt);
  const happened = (event) => event.t <= now;
  const loop = recording.loops.find((one) => one.data.loop === decision.loop)?.data;

  // Between the press of Approve or Reject and the moment the system records the answer, the
  // request still waits. The recording has an "action" event for the press. While the request
  // waits, the tour holds its clock exactly at that event's time, so the answer has been sent
  // only once the clock is past it.
  const sent = asked && !answered && recording.info.events.some((event) => actionKind(event) === "answer" && event.t > request.t && event.t < now);
  // How the answer was sent, and how long after the request: the recording's own "answer" action and review event.
  const answerAction = asked ? recording.info.events.find((event) => actionKind(event) === "answer" && event.t > request.t && event.t <= request.reviewedAt) : null;
  // How long the routine waited: its own timer, from the routine's history, so this is the same
  // number the repair routine's part shows ("Waited 5.92 s").
  const history = recording.temporal.find((one) => Number(one.data.loop) === Number(decision.loop))?.data.events ?? [];
  const timer = history.find((event) => event.kind === "timer_started");
  const signal = history.find((event) => event.kind === "workflow_execution_signaled");
  const waited = answered && timer && signal ? signal.seconds - timer.seconds : null;
  let waitingWords = "The routine does nothing until a person answers.";
  if (sent) waitingWords = "The answer is on its way to the system.";
  else if (neverAnswered && ended) waitingWords = "The recording ends here. Nobody answers this request in it.";
  // Where the visitor chooses the ending with the tour's two buttons, the recording is named after the choice.
  else if (["approve", "reject"].includes(recording.choice)) waitingWords = "You are that person. Answer with Approve or Reject, beside the line above the chain.";

  // The lesson the answer saved: the recording's own sentence about it.
  const lesson = answered && decision.lessons_taught?.length ? (recording.info.events.find((event) => event.kind === "lesson" && event.decision === decision.decision && happened(event))?.text ?? null) : null;

  // The version this decision published, once its time has come. Where nothing is published, the
  // version that was live when the routine checked the page stays live.
  const number = asked ? (answered ? decision.published_version : null) : decision.published_version;
  const version = number === null ? null : (recording.inside["versions-rollback"] ?? []).find((one) => one.t <= now && one.data.version === number)?.data;
  const open = asked && !answered;

  // A security event in one of the loop's runs, where the rule's own sentence names it as the reason.
  const security = /security event/.test(decision.why) ? recording.runs.filter((run) => run.data.loop === decision.loop).flatMap((run) => run.data.security_events ?? []) : [];
  const distinct = security.filter((one, index) => security.findIndex((other) => other.kind === one.kind && other.detail === one.detail) === index);

  // The verdict. The system's sentence is often "a breaking change: old requests stop working, so
  // a person decides": the part before the colon is the verdict, the rest are the words beside it.
  const [before, ...rest] = decision.why.split(": ");
  let verdict, verdictWords;
  // Where the rule published on its own, the words are the API test's own sentence: what "verified"
  // stands for in the rule's reason. The reason itself is on the third card.
  const found = decision.decision_made === "auto_published" ? KIND_FOUND[decision.diagnosis.kind] : null;
  if (!asked) [verdict, verdictWords] = [NOT_ASKED[decision.decision_made] ?? plain(decision.decision_made), found && decision.repair_check?.why ? `${found}. ${decision.repair_check.why.replace(/^\w/, (letter) => letter.toUpperCase())}${rest.length ? `, and ${rest.join(": ")}` : ""}.` : `The rule's reason: ${decision.why}.`];
  else if (rest.length) [verdict, verdictWords] = [before, rest.join(": ")];
  else if (distinct.length) [verdict, verdictWords] = ["A security event", decision.why];
  else [verdict, verdictWords] = [`a ${decision.diagnosis.kind} change`, decision.why];

  // What a recording could not show is said by the recording itself. A correction is one such thing:
  // nobody sits at the keyboard, so the "person's spec" was written by a scripted model.
  const aside = review?.outcome === "corrected" ? (recording.info.could_not_be_recorded ?? []).find((one) => one.includes("--correct")) : null;

  // The dashboard's own picture of this decision is not shown. In small print it names an earlier
  // rehearsal of the demo, the same sentence that is cut from the alert card. It stays in data/.

  const soFar = Object.fromEntries(Object.entries(decision).filter(([field]) => !WRITTEN_BY_THE_ANSWER.includes(field)));
  const whole = !asked || answered || (neverAnswered && ended);
  let state = "not asked";
  if (asked) state = review ? review.outcome : "waiting";

  return {
    asked,
    label: [`decision ${decision.decision}`, el("span", { class: "case-tab-word", text: state })],
    picture: el(
      "div",
      { class: "case-file" },
      el("div", { class: "answer case-verdict" }, el("p", { class: "answer-figure", text: verdict }), el("p", { class: "answer-words", text: verdictWords })),
      el(
        "ol",
        { class: "case-chain" },
        stage("The evidence", "evidence", true, el("ol", { class: "exhibits" }, drawWhatChanged(decision.diagnosis), drawWhatBreaks(decision.repair_check, decision.diagnosis), drawTheRule(decision, distinct))),
        asked ? stage("The answer", "answer", true, drawAnswer(review, { waitingWords, lesson, waited, command: answered ? answerAction?.command : null })) : stage("The answer", "answer", true, drawNobody("The routine did not stop. No request reached a person.")),
        stage(
          "What happened next",
          "next",
          !open,
          drawNext({ open, version, liveVersion: loop?.detect?.approved_version, openWords: neverAnswered && ended ? "The recording ends before an answer." : "Nothing happens until a person answers." }),
          aside ? el("p", { class: "case-aside" }, icon("info"), el("span", {}, el("strong", { text: "About this recording. " }), el("span", { class: "case-aside-words", text: `${aside}.` }))) : null,
        ),
      ),
    ),
    raw: [whole ? record(file, decision) : record(file, decision, soFar)],
  };
}

// A loop that asked nobody because a person had already answered the same page. There is no
// decision record for it: the routine stopped before any AI ran. The recording's own sentence
// says so, and the earlier answer is shown as it was.
function drawNotAskedAgain(event, { recording, ended }) {
  const loop = recording.loops.find((one) => one.data.loop === event.loop);
  const earlier = recording.decisions.find((one) => one.data.decision === loop?.data.matched_earlier_decision)?.data;
  return {
    asked: false,
    label: [`loop ${event.loop}`, el("span", { class: "case-tab-word", text: "not asked again" })],
    picture: el(
      "div",
      { class: "case-file" },
      el("div", { class: "answer case-verdict" }, el("p", { class: "answer-figure", text: "Already answered" }), el("p", { class: "answer-words", text: event.text })),
      el(
        "ol",
        { class: "case-chain" },
        earlier?.review ? stage(`The earlier answer, decision ${earlier.decision}`, "answer", true, drawAnswer(earlier.review, {})) : null,
        stage("This time", "next", true, drawNobody("The routine found the earlier answer for this same page and stopped. No AI ran.")),
      ),
    ),
    raw: loop ? [ended ? record(loop.file, loop.data) : record(loop.file, loop.data, { loop: loop.data.loop, matched_earlier_decision: loop.data.matched_earlier_decision })] : [],
  };
}

export function view({ things, recording, now, ended }) {
  const events = recording.info.events;
  // A decision reaches the reviewer only when the routine waited for a person (see scene.js).
  // The other decisions were made by the rule alone. They are cases here too.
  const waitedFor = new Set(events.filter((event) => event.kind === "waiting").map((event) => event.decision));
  const alone = recording.decisions.filter((one) => !waitedFor.has(one.data.decision));
  const notAgain = events.filter((event) => event.kind === "not_asked_again");

  const cases = [
    ...things.map((request) => ({ t: request.t, draw: () => drawCase(request, request, { recording, now, ended }) })),
    ...alone.map((one) => ({ t: recording.seconds(one.data.decided_at), draw: () => drawCase(one, null, { recording, now, ended }) })),
    ...notAgain.map((event) => ({ t: event.t, draw: () => drawNotAskedAgain(event, { recording, ended }) })),
  ]
    .filter((one) => one.t <= now)
    .sort((a, b) => a.t - b.t)
    .map((one) => one.draw());

  if (!cases.length) {
    // No request will ever come, and a decision without one will: the frame's "the request will
    // show here" would not be true, so this view says what will.
    const requestComes = recording.inside.reviewer.length > 0;
    if (!requestComes && (alone.length || notAgain.length)) return { empty: { title: "Nothing here yet", words: "The routine has not decided yet. When it has, this part says whether a person was asked, and why." } };
    return null;
  }

  const place = el("div", {});
  const chooser = tabs(cases.map((one) => one.label), (index) => place.replaceChildren(cases[index].picture), cases.length - 1);

  // The head of the pop-up must be true for every case in it.
  const all = cases.every((one) => one.asked);
  const none = cases.every((one) => !one.asked);
  return {
    question: all ? undefined : none ? "Why was nobody asked?" : "Was a person asked, and why?",
    // A word in [[double brackets]] can be pressed for its one line (the frame draws it).
    line: all ? undefined : none ? "The reviewer's place is empty here: the [[rules|rule]] decided on this evidence, and no request reached a person." : "Each time the routine decided: the evidence, the [[rules|rule]], and the answer where a person was asked.",
    picture: el("div", {}, chooser, place),
    raw: cases.flatMap((one) => one.raw),
    source: "",
  };
}
