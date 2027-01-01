// The view "versions", for the part "versions-rollback". The question: "What is published now?"
//
// The answer first: the number of the live version, large. Then the picture: the versions as a
// short line of points, left to right in time, like the commits of a branch. A published version
// is a filled round point. A spec that is written but not published is a hollow point at the end
// of a dashed line. Under the line, one point is opened:
// - a published version: what the system learned from it (the change note and the tips), and
//   the change between it and the version before as a diff, a minus or a plus sign in front of
//   every changed line
// - a spec that was not published: its text
// With more than one point to open, tabs choose. The live version comes first when this
// recording published it.
//
// A recording can run the repair routine several times (several "loops"). Each loop checks the
// docs page first, and its record says which version was live at that check. So the view knows:
// - before any check: nothing (the frame says "Nothing here yet")
// - after a check: which version is live, and whether the page had changed
// - after an agent's first run has ended: a new spec exists (the run's record holds it)
// - after a decision or an answer: published (a version record is there), rejected, or failed
// A recording where nothing is published still has a true answer: what is live, and why it
// did not change.
//
// The version numbers are high, and differ from stop to stop. The recording says why itself
// (`starts_after`: every recording starts from a demo reset, and the reset publishes a new
// version). That sentence is one press away under the line of points: "Where version N comes from".
//
// Front-end ideas used here, in plain words:
// - A CSS variable can be set on one element: `style="--indent: 4"`. The stylesheet reads it with
//   var(--indent). Each line of the diff gets its own indent this way, so a long line that wraps
//   keeps its indent, and a phone can draw the indent narrower.
// - `data-show="changed"` on the diff's box is a plain attribute. The stylesheet hides or shows
//   lines by it, so the switch only changes one attribute and nothing is drawn again.
// - <details> with <summary> is the browser's own "show more": a line that opens the text under
//   it when it is pressed, also with the keyboard. No script is needed for it.

import { count, dollars, el, seconds as secondsWords } from "../dom.js";
import { icon } from "../icons.js";
import { term } from "../terms.js";
import { record, tabs, textBlock, timeOfDay } from "./shared.js";

// How a version came to be published (`how` in a version file): plain words, an icon, and who did it.
// Who did it decides the hue of the small sign on the line: orchid for a person, blue for the system.
const HOW = {
  auto: { words: "by the system, nobody was asked", sign: "the system published", icon: "workflow", by: "system" },
  review: { words: "after a person approved", sign: "a person approved", icon: "user-check", by: "person" },
  approved: { words: "after a person approved", sign: "a person approved", icon: "user-check", by: "person" },
  corrected: { words: "with a person's correction", sign: "a person corrected", icon: "pencil", by: "person" },
  rollback: { words: "put back by a rollback", sign: "rolled back", icon: "undo-2", by: "system" },
};
const howWords = (version) => HOW[version.how]?.words ?? version.how;

// The states of a point of the line: the word beside its mark.
const STATE_WORDS = { earlier: "was live", live: "live now", checking: "being checked", waiting: "waits for a person", stopped: "not published", failed: "failed the API test" };
// The same for a spec that is not published, as the end of the answer's sentence.
const DRAFT_WORDS = { checking: "A new spec is being checked.", waiting: "A new spec waits for a person.", stopped: "A person rejected the new spec.", failed: "The new spec failed the API test, so it was not published." };

// Whose spec was published (`approved_from` in a change note), and who let it through (`approved_by`).
const APPROVED_FROM = { local: "the loop's own model", escalation: "the stronger model", person: "a person" };
const APPROVED_BY = { rules: "the rules, nobody was asked", person: "a person" };

const utc = (date) => `${timeOfDay(date)} UTC`;
const plain = (code) => String(code).replaceAll("_", " ");

export function view({ things, recording, now, ended }) {
  const at = (date) => recording.seconds(date);
  // "fake:good" is shown with the words that say it is a scripted stand-in, where the recording says so.
  const modelWords = (name) => `${name}${recording.info.models?.find((one) => one.model === name)?.scripted ? " (a scripted model)" : ""}`;
  // The loops that have checked the docs page by now, in the order of their checks.
  const loops = recording.loops.filter((loop) => loop.data.detect?.checked_at && at(loop.data.detect.checked_at) <= now).sort((a, b) => at(a.data.detect.checked_at) - at(b.data.detect.checked_at));
  if (!loops.length && !things.length) {
    // The routine will check the page later: say so. With no routine at all, the frame says why nothing comes.
    return recording.loops.length ? { empty: { title: "Nothing here yet", words: "The repair routine has not checked the docs page yet. Once it has, the live version shows here." } } : null;
  }

  // ---- The points of the line, in time order.
  const versionOf = (loop) => things.find((thing) => thing.data.version === loop.data.published_version);
  const first = loops[0]?.data.detect.approved_version ?? things[0]?.data.previous_version;
  const points = [{ kind: "base", name: String(first), facts: [], live: true }];
  const raw = [];
  let livePoint = points[0];
  let lastDraft = null; // the newest spec that is written and not published, if nothing was published after it
  let lastCheck = null;
  for (const loop of loops) {
    const detect = loop.data.detect;
    lastCheck = loop;
    livePoint.facts.push(`checked ${utc(detect.checked_at)}: page ${detect.outcome === "unchanged" ? "unchanged" : "changed"}`);
    const published = versionOf(loop);
    const draft = published ? null : findDraft(recording, loop.data, now);
    lastDraft = draft; // a later loop has looked at the page since any earlier spec
    if (published) {
      const version = published.data;
      const next = { kind: "version", version, name: String(version.version), how: HOW[version.how], facts: versionFacts(version, modelWords), live: true };
      livePoint.live = false;
      livePoint.facts.push(`replaced ${utc(version.published_at)}`);
      points.push((livePoint = next));
      raw.push(record(published.file, version));
    } else if (draft) {
      points.push({ kind: "draft", draft, name: "New spec", facts: draftFacts(draft, modelWords) });
    }
    raw.push(ended ? record(loop.file, loop.data) : record(loop.file, loop.data, loopSoFar(loop.data, draft)));
    if (draft) raw.push(record(draft.run.file, draft.run.data));
  }
  // A version with no loop of its own in the recording (none today) is still shown.
  for (const thing of things.filter((one) => !points.some((point) => point.version === one.data))) {
    livePoint.live = false;
    points.push((livePoint = { kind: "version", version: thing.data, name: String(thing.data.version), how: HOW[thing.data.how], facts: versionFacts(thing.data, modelWords), live: true }));
    raw.push(record(thing.file, thing.data));
  }
  for (const point of points) if (point.kind !== "draft") point.state = point.live ? "live" : "earlier";
  for (const point of points) if (point.kind === "draft") point.state = point.draft.state;
  if (livePoint.kind === "base" && !livePoint.facts.some((fact) => String(fact).startsWith("replaced"))) livePoint.facts.push("live when the routine checked the page");

  // ---- What can be opened under the line: a published version, or a spec that was not published.
  const context = { recording, now, modelWords };
  const details = points
    .filter((point) => point.kind !== "base")
    .map((point) => ({
      point,
      label: [point.kind === "version" ? `version ${point.name}` : `new spec, run ${point.draft.run.data.run}`, el("span", { class: "detail-word", text: STATE_WORDS[point.state] })],
      draw: () => (point.kind === "version" ? drawVersion(point.version, context) : drawDraft(point.draft)),
    }));
  const place = el("div", { class: "detail" });
  // The live version first, when this recording published it. Else the newest spec.
  const liveDetail = details.findIndex((one) => one.point === livePoint);
  const chooser = details.length ? tabs(details.map((one) => one.label), (index) => place.replaceChildren(details[index].draw()), liveDetail >= 0 ? liveDetail : details.length - 1) : null;

  // Why the first version of the line has the number it has: the recording's own sentence about
  // what it starts after. The command in brackets is left out here. It is in the raw recording file.
  const startsAfter = recording.info.starts_after?.replace(/\s*\([^)]*\)/, "");
  const picture = el(
    "div",
    { class: "versions" },
    drawAnswer(livePoint, whyUnchanged({ livePoint, lastDraft, lastCheck, recording, now })),
    drawLine(points),
    startsAfter ? more(`Where version ${first} comes from`, el("p", { class: "starts-after", text: `This recording starts after ${startsAfter}` })) : null,
    // The way to what a rollback does, in the project's own words ("How this part works").
    el("p", { class: "rollback-lead" }, el("button", { type: "button", "data-opens": "how", "data-at": "versions-rollback" }, "How an old version is put back", icon("arrow-down"))),
    chooser,
    details.length ? place : null,
  );
  return { picture, raw, source: "" };
}

// The few words after the live version's number: how it was published, and what stands beside it.
function whyUnchanged({ livePoint, lastDraft, lastCheck, recording, now }) {
  const words = [];
  if (livePoint.kind === "version") words.push(`Published ${howWords(livePoint.version)}.`);
  else words.push("Unchanged.");
  if (lastDraft) words.push(DRAFT_WORDS[lastDraft.state]);
  else if (livePoint.kind === "base" && lastCheck) {
    const loop = lastCheck.data;
    // The recording's own sentence for a loop that asked nobody, because a person had already answered.
    const notAgain = recording.info.events.find((event) => event.kind === "not_asked_again" && event.loop === loop.loop && event.t <= now);
    if (loop.detect.outcome === "unchanged") words.push("The docs page is the same, so there is nothing new to publish.");
    else if (notAgain) words.push("A person had already answered this same page, so no new spec was written.");
    else words.push("The docs page changed. No new spec is written yet.");
  }
  return words.join(" ");
}

// The facts under a published version's point.
function versionFacts(version, modelWords) {
  return [
    `published ${utc(version.published_at)}`,
    // Why it was published, in the record's own words: the check or the review that let it through.
    el("span", {}, "because of ", el("code", { text: version.why })),
    // A corrected version holds a person's own spec. `model` says so with the word "person".
    version.model === "person" ? "a person's own spec" : `written by run ${version.from_run}${version.model ? `, ${modelWords(version.model)}` : ""}`,
    version.api_tested ? "tested on the API" : "not tested on the API",
  ];
}

// The facts under the point of a spec that is not published.
function draftFacts(draft, modelWords) {
  const run = draft.run.data;
  return [
    `written ${utc(run.ended_at)}`,
    `by run ${run.run}${draft.by ? `, the ${draft.by}` : ""}`,
    draft.state === "stopped" ? `rejected ${utc(draft.answer.at)}` : null,
    draft.state === "failed" ? draft.check.why : null,
  ];
}

// The newest spec a loop's agent wrote, once that run has ended, and what has happened to it by now.
// A loop has one try per model: the loop's own model, then the stronger model where it was called in.
function findDraft(recording, loop, now) {
  const tries = (loop.attempts ?? [])
    .map((attempt) => ({ attempt, run: recording.runs.find((one) => one.data.run === attempt.diagnosis?.run) }))
    .filter(({ run }) => run?.data.spec && recording.seconds(run.data.started_at) + run.data.seconds <= now);
  if (!tries.length) return null;
  const { attempt, run } = tries.at(-1);
  const happened = (date) => Boolean(date) && recording.seconds(date) <= now;

  const request = recording.inside.reviewer?.find((one) => one.data.loop === loop.loop);
  const asked = Boolean(request) && request.t <= now;
  const answer = request && request.reviewedAt <= now ? request.data.review : null;
  // The API test of this try, once it was made, and only when it failed.
  const check = attempt.repair_check?.verdict === "failed" && happened(attempt.repair_check.made_at) ? attempt.repair_check : null;
  let state = "checking";
  if (answer?.outcome === "rejected") state = "stopped";
  else if (check) state = "failed";
  else if (asked) state = "waiting";
  return {
    run,
    answer,
    check,
    state,
    by: (loop.attempts ?? []).length > 1 ? attempt.by : null,
    // The names the system found changed. They are known from the moment the diagnosis was made.
    diagnosis: happened(attempt.diagnosis.made_at) ? attempt.diagnosis : null,
  };
}

// The part of the loop's record this view has used so far. The whole record would give the ending away.
function loopSoFar(loop, draft) {
  const soFar = { loop: loop.loop, detect: loop.detect };
  if (draft?.diagnosis) soFar.attempts = [{ diagnosis: draft.diagnosis }];
  return soFar;
}

// A small mark with a word: the state of a version. The mark has a shape, so the color is never alone.
const stateWord = (state) => el("span", { class: "state", "data-state": state }, el("span", { class: "state-mark", "aria-hidden": "true" }), STATE_WORDS[state]);

// The answer: the live version's number, large, with a few words.
function drawAnswer(livePoint, words) {
  return el(
    "div",
    { class: "answer" },
    el("p", { class: "answer-figure" }, el("span", { class: "figure-word", text: "Version " }), livePoint.name),
    el("p", { class: "answer-words" }, stateWord("live"), el("span", { text: words })),
  );
}

// The versions as a short line of points, left to right in time.
function drawLine(points) {
  return el(
    "ol",
    { class: "points", "aria-label": "The versions, in time", "data-many": points.length > 2 ? "true" : null },
    points.map((point, index) =>
      el(
        "li",
        // "data-next" says how the line to the next point is drawn: dashed toward a spec that is not published.
        { class: "point", "data-state": point.state, "data-next": points[index + 1] ? (points[index + 1].kind === "draft" ? "open" : "published") : null },
        el("span", { class: "mark", "aria-hidden": "true" }),
        // What moved the line on to this version, as a small sign on the line before it.
        point.how ? el("span", { class: "via", "data-by": point.how.by }, icon(point.how.icon), el("span", { class: "via-words", text: point.how.sign })) : null,
        el("p", { class: "point-name" }, point.kind === "draft" ? null : el("span", { class: "point-word", text: "version " }), point.name),
        el("p", { class: "point-state" }, stateWord(point.state)),
        el("ul", { class: "facts" }, point.facts.filter(Boolean).map((fact) => el("li", {}, fact))),
      ),
    ),
  );
}

// A published version, opened: what the system learned from it, and what changed.
// The change note comes first when it has something to read (a difference or tips). A note
// with nothing in it is one quiet line under the diff.
function drawVersion(version, context) {
  const note = drawNote(version, context);
  return el("div", { class: "opened" }, note?.full ? note.element : null, drawChanges(version), note && !note.full ? note.element : null);
}

// The tips, as the notes writer wrote them: a line that ends with a colon is a small heading,
// a line that starts with "- " is an item, anything else is a plain line.
function drawTips(text) {
  const blocks = [];
  for (const line of String(text).split("\n").map((one) => one.trim()).filter(Boolean)) {
    if (line.startsWith("- ")) {
      if (blocks.at(-1)?.tagName !== "UL") blocks.push(el("ul", {}));
      blocks.at(-1).append(el("li", { text: line.slice(2) }));
    } else blocks.push(el(line.endsWith(":") ? "h4" : "p", { text: line.endsWith(":") ? line.slice(0, -1) : line }));
  }
  return el("div", { class: "tips-text" }, blocks);
}

// A long text behind one line that opens it.
const more = (summary, ...content) => el("details", { class: "more" }, el("summary", {}, icon("chevron-right", "more-arrow"), el("span", { text: summary })), content);

// The change note of a version: the first model's draft against the spec that was published,
// and the tips a notes writer made of the difference. `full` says whether there is anything to read.
function drawNote(version, { recording, now, modelWords }) {
  const note = version.change_note;
  if (!note) return null;
  const compared = note.draft_compared_with_approved ?? [];
  const happened = (date) => recording.seconds(date) <= now;
  // The tips are written a little after the version: by a call of the notes writer, with its own time.
  const calls = (note.tips_calls ?? []).filter((call) => happened(call.started_at));
  const tips = note.tips && (calls.length || !(note.tips_calls ?? []).length) ? note.tips : null;
  const whole = tips || !(note.tips_calls ?? []).length ? note.notes_for_the_next_loop : null;
  // The run of a later loop that was given the notes, once it has started.
  const later = recording.loops.find((loop) => loop.data.notes_given_to_run && loop.data.detect?.approved_version === version.version);
  const givenTo = later && recording.runs.find((run) => run.data.run === later.data.notes_given_to_run && happened(run.data.started_at));

  const from = APPROVED_FROM[note.approved_from] ?? note.approved_from;
  const by = APPROVED_BY[note.approved_by] ?? note.approved_by;
  // The note's number can be pressed: it shows what the notes are.
  const id = el("span", { class: "note-id" }, term("notes", `change note ${note.change_note}`));

  if (!compared.length && !tips) {
    return {
      full: false,
      element: el(
        "div",
        { class: "learned-line" },
        el("p", {}, icon("scroll-text"), el("span", {}, el("strong", { text: "Nothing to learn this time. " }), `The first draft (run ${note.draft_run}) and the published spec agree. No tips were written. `, id)),
        whole ? more("Read the note the next run gets", textBlock(whole)) : null,
      ),
    };
  }

  // What a recording could not show is said by the recording itself: a "person's own spec" here was written by a scripted model.
  const aside = note.approved_from === "person" ? (recording.info.could_not_be_recorded ?? []).find((one) => one.includes("--correct")) : null;
  const call = calls.at(-1);
  return {
    full: true,
    element: el(
      "section",
      { class: "learned", "aria-label": "What the system learned from this change" },
      el("header", { class: "learned-head" }, icon("scroll-text"), el("h3", { text: "What the system learned from this change" }), id),
      el(
        "div",
        { class: "learned-body" },
        el(
          "div",
          { class: "compared" },
          el("h4", { text: "The first draft, against the published spec" }),
          el(
            "ul",
            { class: "compare" },
            compared.map((one) =>
              el(
                "li",
                {},
                el("code", { class: "compare-where", text: one.where }),
                el("span", { class: "compare-draft" }, el("span", { class: "small-word", text: "draft" }), el("del", { text: one.draft ?? "left out" })),
                icon("arrow-right", "compare-arrow"),
                el("span", { class: "compare-approved" }, el("span", { class: "small-word", text: "published" }), el("ins", { text: one.approved ?? "left out" })),
              ),
            ),
          ),
          compared.length ? null : el("p", { class: "quiet-line", text: "The first draft and the published spec agree." }),
          el(
            "dl",
            { class: "who" },
            el("div", {}, el("dt", { text: "The first draft" }), el("dd", { text: `run ${note.draft_run}, ${modelWords(note.draft_model)}` })),
            el("div", {}, el("dt", { text: "The published spec is from" }), el("dd", { text: from })),
            el("div", {}, el("dt", { text: "Let through by" }), el("dd", { text: by })),
          ),
          aside ? el("p", { class: "aside" }, icon("info"), el("span", {}, el("strong", { text: "About this recording. " }), el("span", { class: "aside-words", text: `${aside}.` }))) : null,
        ),
        el(
          "div",
          { class: "tips" },
          el("h4", {}, term("tips", "Tips"), " for the next run"),
          tips
            ? [
                drawTips(tips),
                call
                  ? el(
                      "p",
                      { class: "tips-by" },
                      `Written by the notes writer, ${call.model}${call.model_is_scripted ? " (a scripted model)" : ""}, at ${utc(call.started_at)}. `,
                      el("span", { class: "tips-cost", text: `${secondsWords(call.seconds)} \u00b7 ${count(call.input_tokens)} tokens in, ${count(call.output_tokens)} out \u00b7 ${dollars(call.cost_usd)}` }),
                    )
                  : null,
                givenTo
                  ? el("p", { class: "tips-given", "data-given": "true" }, el("span", { class: "state-mark", "aria-hidden": "true" }), el("span", {}, el("strong", { text: `Run ${givenTo.data.run} got these notes. ` }), `It is ${later.data.runs?.[0] === givenTo.data.run ? "the first agent run" : "an agent run"} of loop ${later.data.loop}, with ${modelWords(givenTo.data.model)}.`))
                  : el("p", { class: "tips-given" }, el("span", { class: "state-mark", "aria-hidden": "true" }), el("span", { text: "No run has been given these notes yet." })),
              ]
            : el("p", { class: "quiet-line", text: note.tips ? "The notes writer has not been asked yet." : "No tips were written for this version." }),
          whole ? more("Read the whole note, as the next run gets it", textBlock(whole)) : null,
          tips && note.what_the_notes_writer_was_sent ? more("Read what the notes writer was sent", note.what_the_notes_writer_was_sent.map((message) => [el("p", { class: "more-role", text: message.role }), textBlock(message.text)])) : null,
        ),
      ),
    ),
  };
}

// A published version: what changed for someone who calls the API, and the diff of the spec's text.
function drawChanges(version) {
  const textChanges = version.spec_text_changes ?? [];
  // Without the text of the version before there is nothing to compare line by line. Say so.
  if (!textChanges.length) {
    return el(
      "section",
      { class: "changes alone", "aria-label": `Version ${version.version}` },
      el("p", { class: "quiet-line", text: `The text of version ${version.previous_version ?? "before"} is not in this recording, so there is no line by line comparison.` }),
      version.spec_after ? el("div", { class: "diff-frame" }, el("div", { class: "diff spec", tabindex: "0", role: "group", "aria-label": "The spec's text, line by line" }, String(version.spec_after).replace(/\n$/, "").split("\n").map((line, index) => drawRow({ change: "same", ...readLine(line), numbers: [index + 1], strong: false })))) : null,
    );
  }
  const lines = readLines(version);
  const counts = { added: 0, removed: 0, same: 0 };
  for (const line of lines) counts[line.change] += 1;
  const sameText = counts.added + counts.removed === 0;

  const diff = drawDiff(lines);
  const choose = tabs(["Only the changed lines", "The whole spec"], (index) => {
    diff.dataset.show = index === 0 ? "changed" : "whole";
    diff.scrollTop = 0;
  });

  return el(
    "section",
    { class: "changes", "aria-label": `What changed from version ${version.previous_version} to version ${version.version}` },
    el(
      "div",
      { class: "caller" },
      el("h3", { text: "For someone who calls the API" }),
      version.differences.length
        ? [
            el("ul", { class: "differences" }, sortedDifferences(version.differences).map(drawDifference)),
            // The way to what code compares when it sorts a change as safe or breaking: the project's
            // own description, in "How this part works" (the frame, inside.js, opens it).
            el("p", { class: "caller-lead" }, el("button", { type: "button", "data-opens": "how", "data-at": "heal-diagnose" }, "How code sorts a change", icon("arrow-down"))),
          ]
        : el("p", { class: "quiet-line", text: "Nothing changes. The same requests work, and the answers are the same." }),
      el("h3", { text: "In the spec's text" }),
      sameText ? el("p", { class: "quiet-line", text: `The same ${count(counts.same)} lines as version ${version.previous_version}. Not one line changed.` }) : drawCounts(counts),
    ),
    el(
      "div",
      { class: "diff-frame" },
      el(
        "div",
        { class: "diff-head" },
        el("p", { class: "diff-title" }, icon("file-diff"), `version ${version.previous_version}`, icon("arrow-right"), `version ${version.version}`),
        choose,
      ),
      diff,
    ),
  );
}

// Removed first, then added: a renamed field then reads as "minus the old name, plus the new name".
const sortedDifferences = (differences) => [...differences].sort((a, b) => (b.kind === "removed") - (a.kind === "removed"));

const SIGNS = { added: "+", removed: "−", same: "" };
// "request body > email" is the place "request body" and the name "email".
const placeAndName = (where) => {
  const parts = String(where).split(" > ");
  return { name: parts.at(-1), place: parts.slice(0, -1).join(" > ") };
};

// One difference, for a person: the sign, the name, and under it where it is and what it is.
function drawDifference(one) {
  const { name, place } = placeAndName(one.where);
  let words;
  if (one.kind === "added") words = [place ? `added to ${place}` : "added", one.after];
  else if (one.kind === "removed") words = [place ? `removed from ${place}` : "removed", one.before ? `was ${one.before}` : null];
  else words = [plain(one.kind) === name ? null : plain(one.kind), place, [one.before, one.after].filter(Boolean).join(" \u2192 ")];
  return el(
    "li",
    { class: "difference", "data-kind": one.kind },
    el("span", { class: "sign", "aria-hidden": "true", text: SIGNS[one.kind] ?? "~" }),
    el("p", {}, el("code", { class: "difference-name", text: name }), el("span", { class: "difference-words", text: words.filter(Boolean).join(" · ") })),
  );
}

// How many lines were added, removed and left alone: one bar cut by their shares, with the numbers.
function drawCounts(counts) {
  const part = (kind, word) => {
    const piece = el("span", { class: "share", "data-kind": kind });
    piece.style.flexGrow = counts[kind];
    return { piece, label: el("li", { "data-kind": kind }, el("b", { text: `${SIGNS[kind]}${counts[kind]}` }), ` ${word}`) };
  };
  const parts = [part("removed", "removed"), part("added", "added"), part("same", "unchanged")];
  return el("div", { class: "counts" }, el("div", { class: "shares", "aria-hidden": "true" }, parts.map((one) => one.piece)), el("ul", { class: "count-words" }, parts.map((one) => one.label)));
}

// Every line of the spec's text, with what the diff needs: its indent, its line number in the old and
// in the new text, whether it carries a name from the list of differences, and whether it is near a change.
function readLines(version) {
  // The names a caller cares about, by kind: { added: ["email_address"], removed: ["email"] }.
  const names = { added: [], removed: [] };
  for (const one of version.differences) {
    const { name, place } = placeAndName(one.where);
    if (place && names[one.kind]) names[one.kind].push(name);
  }
  let before = 0;
  let after = 0;
  const lines = version.spec_text_changes.map(({ change, line }) => {
    const { text, indent, word } = readLine(line);
    return {
      change,
      text,
      indent,
      // An item of a list ("- name") is written at the indent of the list's own name. It sits one step deeper.
      depth: indent + (text.startsWith("- ") ? 2 : 0),
      numbers: [change === "added" ? null : (before += 1), change === "removed" ? null : (after += 1)],
      strong: (names[change] ?? []).includes(word),
      near: change !== "same",
    };
  });
  // A little context: for each changed line, the line it sits under (the nearest line above with a smaller indent).
  lines.forEach((line, index) => {
    if (line.change === "same") return;
    const otherSide = line.change === "added" ? "removed" : "added";
    for (let above = index - 1; above >= 0; above -= 1) {
      if (lines[above].change !== otherSide && lines[above].depth < line.depth) {
        lines[above].near = true;
        break;
      }
    }
  });
  return lines;
}

// The diff: one row per line. A run of lines far from any change also gets one row that stands for
// all of them ("3 unchanged lines"). The stylesheet shows the one or the other.
function drawDiff(lines) {
  const rows = [];
  let far = [];
  const closeGap = () => {
    // A single far line is shown as it is: a row that stands for one line would save nothing.
    if (far.length === 1) far[0].near = true;
    if (far.length > 1) rows.push(el("p", { class: "gap", text: `${far.length} unchanged lines` }));
    rows.push(...far.map(drawRow));
    far = [];
  };
  for (const line of lines) {
    if (!line.near) {
      far.push(line);
      continue;
    }
    closeGap();
    rows.push(drawRow(line));
  }
  closeGap();
  return el("div", { class: "diff", "data-show": "changed", tabindex: "0", role: "group", "aria-label": "The spec's text, line by line" }, rows);
}

// One line of a spec as a row: its line numbers, its sign, and its text. The name on the line
// ("type:") is set apart from its value, so the stylesheet can make it quieter.
function drawRow({ change, text, indent, numbers, strong, near = true }) {
  const [, name, value] = text.match(/^((?:- )?[^\s:#'"-][^:]*:)(\s.*|)$/) ?? [null, "", text];
  return el(
    "div",
    { class: `row ${change}${strong ? " strong" : ""}`, "data-far": near ? null : "true" },
    numbers.map((number) => el("span", { class: "no", "aria-hidden": "true", text: number ?? "" })),
    el("span", { class: "sign", text: SIGNS[change] }),
    el("span", { class: "text", style: `--indent: ${indent}` }, name ? el("span", { class: "name", text: name }) : null, value),
  );
}

// The spec that is written and not published: on the left what the system found changed (once its
// diagnosis is made), on the right the spec's text, line by line, with the new names marked.
function drawDraft(draft) {
  const changes = draft.diagnosis?.changes ?? [];
  const added = changes.filter((one) => one.kind === "added").map((one) => one.name);
  const lines = String(draft.run.data.spec).replace(/\n$/, "").split("\n");
  // A change of the diagnosis, in the shape of a difference of a version file.
  // A change with no name of its own (a changed path) is named by its kind: "path changed".
  const asDifference = (one) => ({ where: one.name ?? plain(one.kind), kind: one.kind, before: one.old, after: one.new });
  return el(
    "section",
    { class: changes.length ? "changes" : "changes alone", "aria-label": "The new spec" },
    changes.length
      ? el("div", { class: "caller" }, el("h3", { text: "What it would change" }), el("ul", { class: "differences" }, sortedDifferences(changes.map(asDifference)).map(drawDifference)))
      : null,
    el(
      "div",
      { class: "diff-frame" },
      el(
        "div",
        { class: "diff-head" },
        // The same mark as the point on the line above: this is what is inside that point.
        el("p", { class: "draft-title", "data-state": draft.state }, el("span", { class: "state-mark", "aria-hidden": "true" }), `The new spec, by run ${draft.run.data.run}`),
        el("p", { class: "draft-label", text: draft.state === "failed" ? "written, failed the API test" : draft.state === "stopped" ? "written, rejected" : "written, not published" }),
      ),
      el(
        "div",
        { class: "diff spec", tabindex: "0", role: "group", "aria-label": "The new spec's text, line by line" },
        lines.map((line, index) => {
          const { text, indent, word } = readLine(line);
          return drawRow({ change: "same", text, indent, numbers: [index + 1], strong: added.includes(word) });
        }),
      ),
    ),
  );
}

// A line of YAML: its text without the indent, the indent, and the one word it names ("- email" and "email:" name "email").
function readLine(line) {
  const text = line.trimStart();
  return { text, indent: line.length - text.length, word: text.replace(/^- /, "").replace(/:$/, "") };
}
