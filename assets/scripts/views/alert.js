// The view "alert", for the part "alert-catcher". The question: "What did the team see?"
//
// The answer is the newest card's title. The picture is a chat channel: a date line, then one
// message per card, oldest first. Each message has a round sender mark, the time the card
// arrived, and the card itself: a colored bar, the author, a bold title, the text, the fields
// and a small footer. Every word and the bar's color are read from the card's record file.
//
// A recording can send one, two or three cards (green, yellow, red). With more than one, a short
// list beside the channel names them in order, each with its own color. Pressing an entry goes
// to that card.
//
// The channel is not a real team's chat. In every recording the cards go to the "alert catcher",
// a small program on my laptop that stands in for one. The channel's head says so, and the
// source line too: fresh readers asked whether a real channel ever got these cards (task 007).
// Where a worker died in the recording and no card is about it, the answer says that as well.
//
// One sentence of a card can be left out: "A person rejected this same change before: decision
// 80, ...". The demo runs again and again on one target, so that sentence most often names a
// rehearsal. Where it names a decision of this very recording it is part of the story (the
// second card of the scene "learning"), and it stays.
//
// Front-end ideas used here, in plain words:
// - A "custom property" is a name that holds a value for CSS. `style="--bar: #D4A72C"` on a card
//   hands the card's own color to the stylesheet, which draws the bar with `var(--bar)`.
// - <time datetime="..."> marks a piece of text as a moment. It looks like plain text.
// - <dl>, <dt>, <dd> is a list of names with their values: here a card's fields.
// - `element.scrollIntoView()` scrolls the nearest scrolling box (here the pop-up) until the
//   element shows. `tabindex="-1"` lets the script put the keyboard on an element that is not
//   a control, so a screen reader starts reading at the card that was chosen.

import { count, el, getJson } from "../dom.js";
import { icon } from "../icons.js";
import { term } from "../terms.js";
import { cutCardText, record, timeOfDay } from "./shared.js";

// The day of a full date, in UTC: "31 December 2026".
const dayOf = (date, month = "long") => new Date(date).toLocaleDateString("en-GB", { day: "numeric", month, year: "numeric", timeZone: "UTC" });

// A time of day with its zone said, as a <time> element.
const clock = (date, className) => el("time", { class: className, datetime: date, text: `${timeOfDay(date)} UTC` });

// The card's own color for its bar. Anything that is not a plain hex color is left out.
const barOf = (card) => (/^#[0-9a-f]{3,8}$/i.test(card.color_hex ?? "") ? `--bar: ${card.color_hex}` : null);

// The page with every kind of card the system can send, with an example of each. This file is
// in assets/scripts/views/, so the site's top is three folders up.
const ALL_CARDS = new URL("../../../projects/agent-ops-harness/failures/#cards", import.meta.url).href;

// What a card's color stands for. The four colors are the ones of data/harness/alerts.json, and
// each meaning holds for every kind of card in that file. "blue" is on no card of a recording.
const COLOR_WORDS = { green: "it worked", yellow: "a person should look", red: "something went wrong", blue: "for information" };

// The footer of a card starts with the name of the system that sent it ("agent-ops-harness · loop 314").
const senderOf = (card) => (card.footer ?? "").split(" · ")[0] || card.author;

// A command inside a field's value: the line a person types ("uv run ... --show 100") and its
// options ("--approve 100"). These pieces are set in mono, the words between them stay plain.
const COMMAND = /\buv run\b[^,]*|--[\w-]+(?: \d+)?/g;
function withCommands(text) {
  const pieces = [];
  let from = 0;
  for (const found of text.matchAll(COMMAND)) {
    // Each option stays whole on its line ("--show 100" never breaks after its dashes).
    const whole = found[0].split(/ (?=--)/).flatMap((piece) => [" ", el("span", { class: "unbroken", text: piece })]).slice(1);
    pieces.push(text.slice(from, found.index), el("code", { class: "card-command" }, whole));
    from = found.index + found[0].length;
  }
  pieces.push(text.slice(from));
  return pieces;
}

// A card's text as it is shown: whole, or without the sentence about an earlier rehearsal.
function shownText(card, recording) {
  const cut = cutCardText(card);
  if (cut === card.description) return { text: cut, wasCut: false };
  // The sentence names a decision by its number. One of this recording's own decisions stays.
  const named = card.description.slice(cut.length).match(/decision (\d+)/);
  const isOfThisRecording = named && recording.decisions.some((one) => one.data.decision === Number(named[1]));
  return isOfThisRecording ? { text: card.description, wasCut: false } : { text: cut, wasCut: true };
}

// One card, drawn the way a chat channel draws one.
function drawCard(card, { text, wasCut }) {
  return el(
    "article",
    { class: "card", style: barOf(card) },
    el(
      "p",
      { class: "card-top" },
      // The card's first line names the docs page and spec it is about (the project calls that a
      // target). The plain words come first, the project's own name for it is small after them.
      el("span", { class: "card-author" }, icon("globe"), el("span", { class: "card-author-what" }, term("target", "The docs page and its spec")), el("code", { class: "code-name", text: card.author })),
      // What the bar's color stands for is said in words, so the color is never the only sign.
      card.color ? el("span", { class: "card-color" }, el("span", { class: "card-swatch", "aria-hidden": "true" }), `${card.color}: ${COLOR_WORDS[card.color] ?? "no meaning recorded"}`) : null,
    ),
    el("h3", { class: "card-title", text: card.title }),
    el("p", { class: "card-text" }, text, wasCut ? el("span", { class: "cut-mark" }, "\u00a0", icon("ellipsis")) : null),
    el(
      "dl",
      { class: "card-fields" },
      (card.fields ?? []).map((field) => el("div", { class: "card-field" }, el("dt", { text: field.name }), el("dd", {}, withCommands(field.value), /\buv run\b/.test(field.value) ? [" ", el("button", { type: "button", "data-opens": "how", "data-at": "heal-review" }, "Where is this typed?", icon("arrow-down"))] : null))),
    ),
    el(
      "p",
      { class: "card-foot" },
      // The card's own footer, word for word. "loop 337" in it can be pressed for what a loop is.
      el("span", {}, String(card.footer).split(/(\bloop \d+)/).map((piece) => (/^loop \d+$/.test(piece) ? term("loop", piece) : piece))),
      card.timestamp_on_the_card ? el("time", { datetime: card.timestamp_on_the_card, text: `${dayOf(card.timestamp_on_the_card, "short")}, ${timeOfDay(card.timestamp_on_the_card)} UTC` }) : null,
    ),
  );
}

// One message of the channel: who sent it, when it arrived, and its card.
function drawMessage(card, shown, isNewest) {
  return el(
    "li",
    { class: isNewest ? "message is-newest" : "message is-older", tabindex: "-1" },
    el("span", { class: "sender-mark", "aria-hidden": "true" }, icon("bell")),
    el("p", { class: "message-head" }, el("strong", { class: "sender", text: senderOf(card) }), el("span", { class: "arrived" }, "arrived ", clock(card.received_at))),
    drawCard(card, shown),
  );
}

// The cards in order, as a short list: the card's color, when it arrived, its title, and what
// it is about. Pressing an entry scrolls to its card and puts the keyboard there.
function drawIndex(cards, messages) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return el(
    "nav",
    { class: "card-index", "aria-label": "The cards, in order" },
    el("h3", { text: "The cards, in order" }),
    el(
      "ol",
      {},
      cards.map(({ data }, index) => {
        const button = el(
          "button",
          { type: "button", class: "card-jump", style: barOf(data) },
          el("span", { class: "card-swatch", "aria-hidden": "true" }),
          el("span", { class: "card-jump-title", text: data.title }),
          el("span", { class: "card-jump-facts" }, clock(data.received_at), data.color ? ` \u00b7 ${data.color}` : "", data.about ? ` \u00b7 ${data.about}` : ""),
        );
        button.addEventListener("click", () => {
          messages[index].scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
          messages[index].focus({ preventScroll: true });
        });
        return el("li", {}, button);
      }),
    ),
  );
}

// The view waits for one more file, the list of every kind of card, for its count. Without the
// file the link is there all the same, with no number.
export async function view({ things, recording, now }) {
  const cards = things.filter((thing) => thing.file && thing.data);
  if (!cards.length) return null;
  const kinds = await getJson("harness/alerts.json").then((all) => all.cards.length, () => null);
  const newest = cards.at(-1).data;
  const shown = cards.map(({ data }) => shownText(data, recording));
  const cut = shown.filter((one) => one.wasCut).length;
  const howMany = cards.length === 1 ? "1 card arrived, at" : `${count(cards.length)} cards arrived. The newest at`;
  // A worker died in this recording, and no card names it: say so. A reader of the channel
  // alone would never learn of the crash.
  const workerDied = recording.info.events.some((event) => event.kind === "worker_died" && event.t <= now);
  const namesIt = cards.some(({ data }) => /crash|worker/i.test(`${data.title} ${data.description}`));

  const answer = el(
    "div",
    { class: "answer" },
    el("p", { class: "answer-figure verdict", style: barOf(newest), text: newest.title }),
    el("p", { class: "answer-words" }, `${howMany} `, clock(newest.received_at), ".", workerDied && !namesIt ? " No card was sent about the worker that died." : null),
  );

  const messages = cards.map(({ data }, index) => drawMessage(data, shown[index], index === cards.length - 1));
  const channel = el(
    "section",
    { class: "channel", "aria-label": "The alert catcher, a stand-in for a team's chat channel" },
    el(
      "header",
      { class: "channel-head" },
      icon("hash"),
      // The name can be pressed for its line: a program on my laptop, and no card went to a real channel.
      el("span", { class: "channel-name" }, term("alert-catcher", "Alert catcher"), el("span", { class: "channel-what", text: "a stand-in on my laptop for a team's chat channel" })),
      el("span", { class: "channel-count" }, icon("bell"), `${count(cards.length)} ${cards.length === 1 ? "card" : "cards"}`),
    ),
    el("ol", { class: "feed" }, el("li", { class: "day" }, el("time", { datetime: cards[0].data.received_at.slice(0, 10), text: dayOf(cards[0].data.received_at) })), messages),
  );

  const index = cards.length > 1 ? drawIndex(cards, messages) : null;
  // The note in the margin points at the first card's text. It can do so only when that card is
  // the one that was cut and nothing else stands in the margin.
  const pointsAtFirst = cut === 1 && shown[0].wasCut && !index;
  const cutNote = cut
    ? el(
        "p",
        { class: pointsAtFirst ? "cut-note" : "cut-note is-loose" },
        icon("ellipsis"),
        el("span", { text: `${cut === 1 ? "One sentence" : `In ${count(cut)} cards, one sentence`} about an earlier rehearsal of this demo is left out here. The record file has every word.` }),
      )
    : null;

  return {
    picture: el(
      "div",
      { class: "alert" },
      answer,
      // With a list, the list and the note share the margin: one block that stays in view.
      index ? el("div", { class: "alert-room has-index" }, channel, el("div", { class: "alert-rail" }, index, cutNote)) : el("div", { class: "alert-room" }, channel, cutNote),
      // The way to every kind of card the system can send: the cards of a failure are there too.
      el("p", { class: "alert-more" }, el("a", { href: ALL_CARDS }, kinds ? `All ${count(kinds)} kinds of card the system can send` : "Every kind of card the system can send", icon("arrow-right"))),
    ),
    raw: cards.map(({ file, data }) => record(file, data)),
    source: "Recorded by the local alert catcher, a stand-in for Discord.",
  };
}
