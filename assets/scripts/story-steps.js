// The steps of a situation's story, kept without a picture of their own (task 010).
//
// Each situation tells its story in a few steps: "the page changes", "the routine notices",
// "the agent rewrites". Until task 010 each step was a numbered key in a strip. The chain
// replaced the strip, so this file only keeps the steps and their states. They still matter:
//   - while a recording plays, the step that has just started gives the line above the chain
//     its one sentence (harness.js)
//   - a fast step is held on the screen long enough to read that sentence (`holdOf`)
//   - an opened box shows the longer words of its steps, with the words that can be pressed
//
// A situation gives its steps as a list. Each step is:
//   word     one word that names it: "asks"
//   who      who does it, in a word or two
//   plain    one plain sentence, for the line above the chain
//   line     the longer words, with the step's real values. They show in the opened box
//   box      the box of the chain the step belongs to. Left out, `boxOfStep` works it out
//   parts    the parts of the whole system the step is about: ["agent", "docs"]
//   when     (moment) => true at the moment of the recording where the step starts
//   endsAs   how the step ends: "done" (the usual), "failed" or "waiting" (for a person)
//   hold     how long the screen stays on the step at least, in milliseconds
//   record   where the step's record opens: { part, pick }, or { open(opener) }
//
// This file does not know the recording's clock. The player shows it every moment it plays
// (`see`) and asks whether the next moment would start a new step (`wouldReach`).

import { plainTerms } from "./terms.js";

// The first sentence of some words: the line's sentence where a step has no plain one.
const firstSentence = (words) => plainTerms(words ?? "").match(/^.*?[.!?](?=\s|$)/)?.[0] ?? plainTerms(words ?? "");
export const plainLine = (plain, longer) => plain ?? firstSentence(longer);

// How long a running step stays on the screen, by the words of its sentence: the time for
// each word, and the most a sentence may ask for, in milliseconds.
const READ_MS = 130;
const READ_AT_MOST_MS = 4200;
const readingTime = (line) => Math.min(plainTerms(line ?? "").split(/\s+/).length * READ_MS, READ_AT_MOST_MS);

// Which box of the chain a step belongs to. A step may say so itself (`box`). Otherwise its
// one word says it, or else the part its record opens in.
const BOX_OF_WORD = { changes: "page", rewords: "page", plants: "page", notices: "detect", rewrites: "agent", tries: "agent", obeys: "agent", calls: "agent", tests: "api", fails: "api", passes: "api", decide: "decide", asks: "review", answer: "review", reject: "review", learns: "review", publishes: "published", keeps: "noaction", stops: "noaction", alerts: "alert" };
const BOX_OF_RECORD = { "fake-docs-site": "page", "fake-api": "api", agent: "agent", langsmith: "agent", browser: "agent", reviewer: "review", "versions-rollback": "published", "alert-catcher": "alert", "temporal-server": "detect" };
// `box: null` says it outright: the step belongs to no box (the worker dies).
export const boxOfStep = (step) => (step.box !== undefined ? step.box : (BOX_OF_WORD[step.word] ?? BOX_OF_RECORD[step.record?.part] ?? null));

// `onChange()` is called whenever a step's state or the list itself changes.
// `onReach(step)` is called when a step starts while the recording plays.
export function makeStory({ onChange, onReach }) {
  let steps = [];
  let current = -1; // the newest step that has been reached
  let pressed = null; // the step that is on now, for a situation's own script

  const make = (definition, index) => ({ endsAs: "done", parts: [], ...definition, index, state: "none" });
  const settle = (step) => {
    if (step.state === "none" || step.state === "working") step.state = step.endsAs;
  };

  const api = {
    get steps() {
      return steps;
    },
    get current() {
      return current;
    },
    get pressed() {
      return pressed;
    },
    get shown() {
      return steps[pressed ?? -1] ?? null;
    },

    // Replace all the steps. Every step starts as "not reached".
    set(definitions) {
      steps = definitions.map(make);
      current = -1;
      pressed = null;
      onChange();
    },
    // More steps, after the ones that are there (the visitor has answered).
    add(definitions) {
      steps.push(...definitions.map((definition, index) => make(definition, steps.length + index)));
      onChange();
    },

    // Would this moment of the recording start the next step? It gives the step's index, or -1.
    // The steps come in their order: only the one after the newest can start.
    wouldReach(moment) {
      const next = steps[current + 1];
      return next?.state === "none" && next.when?.(moment) ? current + 1 : -1;
    },
    // How long the screen should stay on the running step at least, in milliseconds.
    holdOf(least) {
      return Math.max(least, steps[current]?.hold ?? 0, readingTime(steps[current]?.plain ?? steps[current]?.line));
    },
    // Show one moment of the recording: it may start a step.
    see(moment) {
      const index = api.wouldReach(moment);
      if (index >= 0) api.reach(index);
    },
    // A step starts. Every step before it has ended.
    reach(index) {
      steps.slice(0, index).forEach((step) => {
        if (step.state === "waiting") step.state = "done";
        settle(step);
      });
      current = index;
      pressed = index;
      steps[index].state = "working";
      onReach?.(steps[index]);
      onChange();
    },
    // The player has stopped (the situation waits for the visitor): the running step has ended.
    settle() {
      if (steps[current]) settle(steps[current]);
      onChange();
    },
    // Show the first `count` steps as ended, without playing them.
    upTo(count) {
      steps.forEach((step, index) => {
        step.state = "none";
        if (index < count) settle(step);
        // Only the newest step can still wait for the visitor. An earlier wait was answered.
        if (step.state === "waiting" && index < count - 1) step.state = "done";
      });
      current = count - 1;
      pressed = count ? count - 1 : null;
      onChange();
    },
    // The story is over: every step has ended.
    finish() {
      steps.forEach((step) => {
        if (step.state === "waiting") step.state = "done";
        settle(step);
      });
      current = steps.length - 1;
      onChange();
    },
    rest() {
      api.upTo(0);
    },
  };
  return api;
}
