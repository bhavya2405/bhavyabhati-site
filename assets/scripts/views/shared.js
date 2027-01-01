// Small pieces the views share: plain names for code names, formatted data, and the raw record.
//
// Every view is a function. It gets the real things inside its part up to this moment and
// gives back { picture, raw, source }:
// - picture  the view itself, an element
// - raw      the record files behind it, for "Show the saved files"
// - source   one small line that says where the data came from, where the part is a known tool
// A view gives back null when there is nothing in its part yet.

import { dataUrl, el } from "../dom.js";
import { icon } from "../icons.js";
import { openPicture } from "../sheet.js";
import { term } from "../terms.js";

// Plain names for the agent's three tools. The code name is shown small beside the plain one.
const TOOL_NAMES = { fetch_page: "fetch the page", validate_spec: "check the spec", submit_spec: "submit the spec" };
export const toolName = (name) => TOOL_NAMES[name] ?? name.replaceAll("_", " ");

// What a model call did, in plain words: "ask for the page", "write the spec", "hand in the spec".
// The run's own steps say it: a model call ends by asking for tools, so the tool steps right after
// it are what it asked for. `steps` are all the steps of the run, `call` is one of its model calls.
// These are the words of the tour's step keys, so a call has one name on the strip and here. The
// one word "think" stood for every call before, and fresh readers met three verbs for two steps.
export function modelDid(steps, call) {
  const at = steps.indexOf(call);
  const next = steps.findIndex((step, index) => index > at && step.kind !== "tool_call");
  const asked = steps.slice(at + 1, next === -1 ? undefined : next).map((step) => step.name);
  const earlier = steps.slice(0, at).filter((step) => step.kind === "tool_call");
  const wrote = earlier.some((step) => step.name === "validate_spec" || step.name === "submit_spec");
  const refused = earlier.findLast((step) => step.name === "submit_spec")?.outcome === "rejected";
  if (asked.includes("fetch_page")) return earlier.some((step) => step.name === "fetch_page") ? "ask for the page again" : "ask for the page";
  if (asked.includes("validate_spec")) return wrote ? "write the spec again" : "write the spec";
  if (asked.includes("submit_spec")) return wrote && !refused ? "hand in the spec" : "write the spec";
  return asked.length ? "ask for another tool" : "reply in text";
}

// The words of a rule's reason that can be pressed for their line: "additive, verified and
// confirmed: old requests still work" is the record's own sentence, and it stays word for word.
const RULE_WORDS = { additive: "safe-change", breaking: "breaking-change", verified: "verified", confirmed: "confirmed", "security event": "security-event" };
export const ruleInWords = (why) =>
  String(why)
    .split(/\b(additive|breaking|verified|confirmed|security event)\b/)
    .map((piece) => (RULE_WORDS[piece] ? term(RULE_WORDS[piece], piece) : piece));

// "anthropic:claude-haiku-5-5" is shown as "claude-haiku-5-5". A scripted model is always named as one.
export const modelName = (run) => run.model.split(":").at(-1) + (run.model_is_scripted ? " (a scripted model)" : "");

// "first", "second": which run of the repair this is, by its place in the list.
const ORDER = ["first", "second", "third", "fourth", "fifth", "sixth"];
export const nth = (index) => ORDER[index] ?? `number ${index + 1}`;

// The time of day of a full date, in UTC, as the records write it: "04:21:24".
export const timeOfDay = (date) => new Date(date).toISOString().slice(11, 19);

// A share of a whole, as a CSS width. Never thinner than `least` percent, so a short thing can still be seen.
export const share = (part, whole, least = 0) => `${Math.max((part / (whole || 1)) * 100, least)}%`;

// A plain name with its code name small beside it.
// The space between them is real text, so the two do not run together when read aloud or copied.
export const named = (plain, code) => (code && code !== plain ? [plain, " ", el("code", { class: "code-name", text: code })] : [plain]);

// A row of buttons where one is chosen. Left and right, or up and down, move between them.
// `onChoose(index)` is called for the chosen one, also once at the start.
export function chooser(buttons, chosen, onChoose) {
  const choose = (index) => {
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    onChoose(index);
  };
  buttons.forEach((button, index) => {
    button.addEventListener("click", () => choose(index));
    button.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      // Alt with an arrow belongs to the pop-up: it walks to the next part.
      if (!step || event.altKey) return;
      event.preventDefault();
      const next = buttons[(index + step + buttons.length) % buttons.length];
      next.focus();
      next.click();
    });
  });
  if (buttons.length) choose(Math.min(chosen, buttons.length - 1));
}

// Tabs for a part that holds more than one of a thing (two runs). One tab is left out: there is nothing to choose.
export function tabs(labels, onChoose, chosen = 0) {
  const buttons = labels.map((label) => el("button", { type: "button", class: "tab" }, label));
  chooser(buttons, chosen, onChoose);
  return el("div", { class: "tabs", hidden: labels.length < 2 }, buttons);
}

// YAML, line by line, with the name on each line set apart from its value.
export function yamlBlock(text, { marked = [] } = {}) {
  const lines = String(text).replace(/\n$/, "").split("\n");
  return el(
    "pre",
    { class: "code yaml", tabindex: "0" },
    lines.map((line) => {
      const [, indent, name, value] = line.match(/^(\s*(?:- )?)([^\s:#'"][^:]*:)(\s.*|)$/) ?? [null, "", "", line];
      const isMarked = marked.some((word) => new RegExp(`(^|[\\s-])${word}:?$`).test(line.trimEnd()));
      return el("span", { class: isMarked ? "yaml-line marked" : "yaml-line" }, indent, name ? el("span", { class: "yaml-name", text: name }) : null, value, "\n");
    }),
  );
}

// Any value as formatted JSON.
export const jsonBlock = (value) => el("pre", { class: "code json", tabindex: "0", text: JSON.stringify(value, null, 2) });

// A long text, kept as it is, in a box that scrolls.
export const textBlock = (text) => el("pre", { class: "code text", tabindex: "0", text });

// A picture from the data, with its caption. Pressing it opens the picture large, in place, in a
// sheet over the page (sheet.js), so the tour keeps its state. It is still a link to the picture's
// file: a press with Ctrl or Shift, or a middle click, opens the file in a new tab as any link does.
export function picture(file, caption) {
  const link = el(
    "a",
    { href: dataUrl(file), class: "picture-open", "aria-haspopup": "dialog", title: "Open this picture larger" },
    el("img", { src: dataUrl(file), alt: caption, loading: "lazy" }),
    el("span", { class: "picture-mark", "aria-hidden": "true" }, icon("maximize-2")),
  );
  link.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    openPicture({ src: link.href, caption, opener: link });
  });
  return el("figure", { class: "recorded-picture" }, link, el("figcaption", { text: caption }));
}

// One record file for "Show the saved files". A record that is still being written shows only
// what is in it so far: pass that as `soFar`. Opening a part must never give the ending away.
export const record = (file, data, soFar) => ({ file, value: soFar === undefined ? data : soFar, whole: soFar === undefined });

// The marks of a time axis: about five round steps from 0 to `total` seconds.
export function ticks(total) {
  const step = [0.5, 1, 2, 5, 10, 20, 30, 60].find((size) => total / size <= 6) ?? 120;
  const marks = [];
  for (let at = 0; at <= total; at += step) marks.push(at);
  return marks;
}

// A time axis as an element: its marks sit at their share of `total`.
export function axis(total) {
  return el(
    "div",
    { class: "axis", "aria-hidden": "true" },
    ticks(total).map((at) => {
      const mark = el("span", { class: "axis-mark", text: `${at} s` });
      mark.style.left = share(at, total);
      return mark;
    }),
  );
}

// A card's text without the sentence about an earlier review of the same change. The demo runs
// again and again on one target, so that sentence names a rehearsal, not something this visitor did.
export function cutCardText(card) {
  return card.description.replace(/\s*A person \w+ this same change before.*$/s, "");
}

// The changed names of a decision, as small marked pieces: "- email" and "+ email_address".
export function drawChange(decision) {
  const changes = decision?.diagnosis?.changes ?? [];
  if (!changes.length) return null;
  return el("p", { class: "change" }, changes.map((one) => el("span", { class: `line-${one.kind}`, text: one.name })));
}
